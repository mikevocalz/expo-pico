//
//  VROSplatRenderPass.cpp
//  @viro-external/splat-pass
//

#include <chrono>
#include "VROSplatRenderPass.h"
#include "SplatBuffers.h"
#include "GLStateScope.h"
#include "VRORenderContext.h"
#include "VRODriver.h"
#include "VROLog.h"
#include "VROMatrix4f.h"

#include "ShaderSources.h"   // SPLAT_VERT_GLSL, SPLAT_FRAG_GLSL, SPLAT_SORT_COMP_GLSL, SPLAT_DECODE_COMP_GLSL

#include <algorithm>
#include <cstring>
#include <sys/resource.h>  // setpriority — lower worker thread nice level
#include <sys/syscall.h>   // SYS_gettid — Linux/Android thread id
#include <unistd.h>        // syscall()

namespace viroexternal {
namespace splat {

namespace {

// Sentinel for "no compile error" in compileShader return.
constexpr GLuint kInvalidProgram = 0;

GLuint compileShader(GLenum type, const char *source) {
    GLuint shader = glCreateShader(type);
    glShaderSource(shader, 1, &source, nullptr);
    glCompileShader(shader);

    GLint ok = 0;
    glGetShaderiv(shader, GL_COMPILE_STATUS, &ok);
    if (!ok) {
        GLint logLen = 0;
        glGetShaderiv(shader, GL_INFO_LOG_LENGTH, &logLen);
        std::string log(static_cast<size_t>(logLen), '\0');
        glGetShaderInfoLog(shader, logLen, nullptr, log.data());
        pinfo("SplatPass: shader compile failed (type=%u): %s", type, log.c_str());
        glDeleteShader(shader);
        return 0;
    }
    return shader;
}

GLuint linkProgram(GLuint vs, GLuint fs) {
    GLuint program = glCreateProgram();
    if (vs) glAttachShader(program, vs);
    if (fs) glAttachShader(program, fs);
    glLinkProgram(program);

    GLint ok = 0;
    glGetProgramiv(program, GL_LINK_STATUS, &ok);
    if (!ok) {
        GLint logLen = 0;
        glGetProgramiv(program, GL_INFO_LOG_LENGTH, &logLen);
        std::string log(static_cast<size_t>(logLen), '\0');
        glGetProgramInfoLog(program, logLen, nullptr, log.data());
        pinfo("SplatPass: program link failed: %s", log.c_str());
        glDeleteProgram(program);
        return 0;
    }
    if (vs) glDeleteShader(vs);
    if (fs) glDeleteShader(fs);
    return program;
}

GLuint linkComputeProgram(const char *source) {
    GLuint cs = compileShader(GL_COMPUTE_SHADER, source);
    if (!cs) return 0;
    return linkProgram(cs, 0);
}

}  // namespace

VROSplatRenderPass::VROSplatRenderPass(const SplatPassConfig &config)
    : _config(config),
      _buffers(std::make_unique<SplatBuffers>()) {}

VROSplatRenderPass::~VROSplatRenderPass() {
    stopFeedWorker();
    stopSortWorker();
    if (_programDecode) glDeleteProgram(_programDecode);
    if (_programSort)   glDeleteProgram(_programSort);
    if (_programRaster) glDeleteProgram(_programRaster);
    if (_emptyVAO)      glDeleteVertexArrays(1, &_emptyVAO);
    if (_placeholderTexture) glDeleteTextures(1, &_placeholderTexture);
    if (_exprSSBO)       glDeleteBuffers(1, &_exprSSBO);
    if (_basisRowSSBO)   glDeleteBuffers(1, &_basisRowSSBO);
    if (_basisEntrySSBO) glDeleteBuffers(1, &_basisEntrySSBO);
}

void VROSplatRenderPass::compilePrograms() {
    // Raster pipeline
    GLuint vs = compileShader(GL_VERTEX_SHADER,   SPLAT_VERT_GLSL);
    GLuint fs = compileShader(GL_FRAGMENT_SHADER, SPLAT_FRAG_GLSL);
    _programRaster = (vs && fs) ? linkProgram(vs, fs) : kInvalidProgram;

    // Compute sort
    _programSort = linkComputeProgram(SPLAT_SORT_COMP_GLSL);

    // Compute decode (4D temporal evaluation). Even on static 3D
    // sources we use this program — the shader degenerates into a
    // memcpy when timestamp == base-block timestamp.
    _programDecode = linkComputeProgram(SPLAT_DECODE_COMP_GLSL);
}

void VROSplatRenderPass::create1x1PlaceholderTexture() {
    glGenTextures(1, &_placeholderTexture);
    glBindTexture(GL_TEXTURE_2D, _placeholderTexture);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, GL_NEAREST);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MAG_FILTER, GL_NEAREST);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_S, GL_CLAMP_TO_EDGE);
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_T, GL_CLAMP_TO_EDGE);
    const uint8_t white[] = { 0xFF, 0xFF, 0xFF, 0xFF };
    glTexImage2D(GL_TEXTURE_2D, 0, GL_RGBA, 1, 1, 0, GL_RGBA, GL_UNSIGNED_BYTE, white);
    glBindTexture(GL_TEXTURE_2D, 0);
}

void VROSplatRenderPass::lazyInit() {
    if (_initialized) return;
    compilePrograms();
    glGenVertexArrays(1, &_emptyVAO);
    create1x1PlaceholderTexture();
    _buffers->ensureAllocated(_config.maxSplats);

    // Expression-deform buffers: 256-float coefficient SSBO plus
    // 1-element dummy basis buffers so bindings 3/4 are always valid
    // even before a basis is bound (u_hasBasis gates the reads).
    glGenBuffers(1, &_exprSSBO);
    glBindBuffer(GL_SHADER_STORAGE_BUFFER, _exprSSBO);
    glBufferData(GL_SHADER_STORAGE_BUFFER,
                 static_cast<GLsizeiptr>(kMaxExpressionChannels * sizeof(float)),
                 nullptr, GL_DYNAMIC_DRAW);
    const uint32_t zero = 0;
    glGenBuffers(1, &_basisRowSSBO);
    glBindBuffer(GL_SHADER_STORAGE_BUFFER, _basisRowSSBO);
    glBufferData(GL_SHADER_STORAGE_BUFFER, sizeof(zero), &zero, GL_STATIC_DRAW);
    glGenBuffers(1, &_basisEntrySSBO);
    glBindBuffer(GL_SHADER_STORAGE_BUFFER, _basisEntrySSBO);
    glBufferData(GL_SHADER_STORAGE_BUFFER, sizeof(zero) * 2, &zero, GL_STATIC_DRAW);
    glBindBuffer(GL_SHADER_STORAGE_BUFFER, 0);

    detectAndPublishDeviceProfile();
    _initialized = true;
}

void VROSplatRenderPass::setBasis(
    std::shared_ptr<const std::vector<uint8_t>> bytes)
{
    std::lock_guard<std::mutex> lk(_basisMutex);
    _pendingBasis = std::move(bytes);
    _basisBound = false;
}

void VROSplatRenderPass::setExpression(const float *coeffs, size_t count) {
    if (!coeffs || count == 0) return;
    std::lock_guard<std::mutex> lk(_exprMutex);
    _exprPendingCount =
        static_cast<uint32_t>(std::min(count, kMaxExpressionChannels));
    std::memcpy(_exprPending.data(), coeffs, _exprPendingCount * sizeof(float));
    _exprDirty = true;
}

// Parse an SPD1 blob and upload the two basis SSBOs. Deferred while the
// staged splat source hasn't landed (a basis bound to the wrong splat
// order would deform random triangles of the head). Rejected loudly when
// the counts disagree after the source is live.
void VROSplatRenderPass::drainPendingBasis() {
    std::shared_ptr<const std::vector<uint8_t>> bytes;
    {
        std::lock_guard<std::mutex> lk(_basisMutex);
        if (!_pendingBasis) return;
        if (_splatCount.load() <= 0) return;
        bytes = std::move(_pendingBasis);
        _pendingBasis.reset();
    }
    const uint8_t *d = bytes->data();
    const size_t len = bytes->size();
    auto u32 = [&](size_t off) {
        uint32_t v;
        std::memcpy(&v, d + off, sizeof(v));
        return v;
    };
    const uint32_t n = len >= 20 ? u32(8) : 0;
    const uint32_t ch = len >= 20 ? u32(12) : 0;
    if (len < 20 || u32(0) != 0x31445053u /* 'SPD1' */ || u32(4) != 1 ||
        ch == 0 || ch > kMaxExpressionChannels) {
        pinfo("SplatPass: setBasis rejected — bad SPD1 header (len=%zu)", len);
        return;
    }
    if (n != static_cast<uint32_t>(_splatCount.load())) {
        pinfo("SplatPass: setBasis rejected — basis N=%u vs staged %d",
              n, static_cast<int>(_splatCount.load()));
        return;
    }
    const size_t rowsBytes = static_cast<size_t>(n + 1) * 4;
    if (len < 20 + rowsBytes) {
        pinfo("SplatPass: setBasis rejected — truncated rowStart");
        return;
    }
    const uint32_t entryCount = u32(20 + n * 4);  // rowStart[n]
    if (len < 20 + rowsBytes + static_cast<size_t>(entryCount) * 8) {
        pinfo("SplatPass: setBasis rejected — truncated entries (%u)", entryCount);
        return;
    }
    glBindBuffer(GL_SHADER_STORAGE_BUFFER, _basisRowSSBO);
    glBufferData(GL_SHADER_STORAGE_BUFFER, static_cast<GLsizeiptr>(rowsBytes),
                 d + 16 + 4, GL_STATIC_DRAW);
    glBindBuffer(GL_SHADER_STORAGE_BUFFER, _basisEntrySSBO);
    glBufferData(GL_SHADER_STORAGE_BUFFER,
                 static_cast<GLsizeiptr>(entryCount) * 8,
                 d + 20 + rowsBytes, GL_STATIC_DRAW);
    glBindBuffer(GL_SHADER_STORAGE_BUFFER, 0);
    _basisBound = true;
    pinfo("SplatPass: basis bound — splats=%u channels=%u entries=%u", n, ch, entryCount);
}

namespace {
// Set once on the first lazyInit() — readable from any thread for the
// JNI deviceProfile() call without holding a render-thread lock.
std::atomic<const char*> g_deviceProfileId{ "unknown" };

bool containsCI(const char *haystack, const char *needle) {
    if (!haystack || !needle) return false;
    for (const char *h = haystack; *h; ++h) {
        const char *n = needle;
        const char *t = h;
        while (*n && *t) {
            char a = *t, b = *n;
            if (a >= 'A' && a <= 'Z') a = static_cast<char>(a - 'A' + 'a');
            if (b >= 'A' && b <= 'Z') b = static_cast<char>(b - 'A' + 'a');
            if (a != b) break;
            ++t; ++n;
        }
        if (!*n) return true;
    }
    return false;
}
}  // namespace

void VROSplatRenderPass::detectAndPublishDeviceProfile() {
    const char *renderer = reinterpret_cast<const char *>(glGetString(GL_RENDERER));
    if (!renderer) return;
    // Adreno 740 → Quest 3 / PICO 4 Ultra; older Adreno = Quest 2 class.
    if (containsCI(renderer, "Adreno") && containsCI(renderer, "740")) {
        g_deviceProfileId.store("quest3");
    } else if (containsCI(renderer, "Adreno") && containsCI(renderer, "750")) {
        g_deviceProfileId.store("quest3");
    } else if (containsCI(renderer, "Adreno")) {
        g_deviceProfileId.store("quest2");
    } else if (containsCI(renderer, "Mali")) {
        g_deviceProfileId.store("mali");
    } else if (containsCI(renderer, "PowerVR")) {
        g_deviceProfileId.store("powervr");
    } else {
        g_deviceProfileId.store("unknown");
    }
}

const char *VROSplatRenderPass::detectedDeviceProfileId() {
    return g_deviceProfileId.load();
}

void VROSplatRenderPass::stagePendingSource(
    std::shared_ptr<const std::vector<uint8_t>> bytes,
    GLsizei splatCount)
{
    std::lock_guard<std::mutex> lk(_pendingMutex);
    _pendingSource = std::move(bytes);
    _pendingSplatCount = splatCount;
    // ponytail: cache positions cpu-side so the sort thread doesn't
    // round-trip the SSBO. 16 floats / splat in the staged buffer;
    // pos.xyz lives in the first 3.
    if (_pendingSource && splatCount > 0) {
        publishPositions(reinterpret_cast<const float *>(_pendingSource->data()), splatCount);
        // Seed identity order so the first few frames have a valid
        // sortedIndex before the worker publishes its first sort.
        _sortedIndexUpload.resize(static_cast<size_t>(splatCount));
        for (int i = 0; i < splatCount; ++i) {
            _sortedIndexUpload[i] = static_cast<uint32_t>(i);
        }
        {
            std::lock_guard<std::mutex> pubLk(_publishMutex);
            _sortedIndexPublish = _sortedIndexUpload;
            _publishReady = true;
        }
        // A new source means a new unsorted window — re-arm the raster
        // gate so nothing draws until the worker publishes fresh order.
        _sortPublished.store(false);
        _sortedDrawn.store(false);
        startSortWorker();
    }
    pinfo("SplatPass: stagePendingSource  bytes=%zu  splatCount=%d",
          _pendingSource ? _pendingSource->size() : 0,
          static_cast<int>(splatCount));
}

void VROSplatRenderPass::publishPositions(const float *decoded, GLsizei splatCount) {
    std::lock_guard<std::mutex> lk(_positionsMutex);
    _positionsXYZ.resize(static_cast<size_t>(splatCount) * 3);
    for (GLsizei i = 0; i < splatCount; ++i) {
        _positionsXYZ[i * 3 + 0] = decoded[i * 16 + 0];
        _positionsXYZ[i * 3 + 1] = decoded[i * 16 + 1];
        _positionsXYZ[i * 3 + 2] = decoded[i * 16 + 2];
    }
    ++_positionsVersion;
}

void VROSplatRenderPass::setFeed(std::shared_ptr<GaussianExpoFeed> feed, FeedMode mode) {
    std::lock_guard<std::mutex> lk(_feedMutex);
    _feed = std::move(feed);
    _feedMode = mode;
}

std::shared_ptr<GaussianExpoFeed> VROSplatRenderPass::feed() const {
    std::lock_guard<std::mutex> lk(_feedMutex);
    return _feed;
}

bool VROSplatRenderPass::setHands(std::shared_ptr<SkinnedHands> hands) {
    std::lock_guard<std::mutex> lk(_feedMutex);
    if (!_feed || _feedMode != FeedMode::Splats) return false;
    if (hands && _feed->splatCount() + hands->splatCount() > static_cast<uint32_t>(_config.maxSplats)) return false;
    _hands = std::move(hands);
    return true;
}

std::shared_ptr<SkinnedHands> VROSplatRenderPass::hands() const {
    std::lock_guard<std::mutex> lk(_feedMutex);
    return _hands;
}

void VROSplatRenderPass::pollFeed(int frame) {
    std::shared_ptr<GaussianExpoFeed> feed;
    FeedMode mode;
    {
        std::lock_guard<std::mutex> lk(_feedMutex);
        feed = _feed;
        mode = _feedMode;
    }
    if (!feed || frame == _lastFedFrame) return;
    _lastFedFrame = frame;
    std::string error;
    // A refusal repeats every frame until its cause changes; log the first
    // and then one per second at headset rates.
    auto report = [&](const char *what) {
        if (_feedFailures++ % 90 == 0) pinfo("SplatPass: feed %s failed: %s", what, error.c_str());
    };

    if (mode == FeedMode::Expression) {
        std::array<float, kMaxExpressionChannels> weights{};
        const uint32_t count = feed->expression(weights.data(), kMaxExpressionChannels, error);
        if (count == 0) {
            report("expression");
            return;
        }
        glBindBuffer(GL_SHADER_STORAGE_BUFFER, _exprSSBO);
        glBufferSubData(GL_SHADER_STORAGE_BUFFER, 0, static_cast<GLsizeiptr>(count * sizeof(float)), weights.data());
        glBindBuffer(GL_SHADER_STORAGE_BUFFER, 0);
        return;
    }

    startFeedWorker();
    // A pair uploads one persona per frame, so both never land in the same one.
    // The others keep their fresh frame and take the next. Three or four at 45
    // poses a second ask for more uploads than there are frames, so a group
    // gets two; each is the smaller for its splat budget. Render thread only.
    static int sFrame = -1, sUploads = 0, sFeeds = 0, sFeedsLast = 0;
    if (sFrame != frame) {
        sFrame = frame;
        sUploads = 0;
        sFeedsLast = sFeeds;
        sFeeds = 0;
    }
    ++sFeeds;
    std::chrono::steady_clock::time_point poseAt;
    if (sUploads >= (sFeedsLast > 2 ? 2 : 1)) return;
    {
        std::lock_guard<std::mutex> lk(_feedFrameMutex);
        if (!_feedFrameFresh || _feedFrameSource != feed) return;
        // Let the blend reach the pose on screen before starting the next.
        if (_revealed && _splatCount.load() > 0 && playbackTime() < _poseAt) return;
        poseAt = _feedFrameAt;
        _feedDecoded.swap(_feedFrame);
        _feedPositions.swap(_feedFramePositions);
        _feedFrameFresh = false;
    }
    ++sUploads;
    const auto uploadStart = std::chrono::steady_clock::now();
    const GLsizei count = static_cast<GLsizei>(_feedDecoded.size() / 16);
    // Write the next ring slot: the GPU may still be drawing from this one,
    // and overwriting it makes the driver wait or copy.
    _buffers->advanceDecode();
    glBindBuffer(GL_SHADER_STORAGE_BUFFER, _buffers->currentDecodedSplats());
    glBufferSubData(GL_SHADER_STORAGE_BUFFER, 0, static_cast<GLsizeiptr>(_feedDecoded.size() * sizeof(float)),
                    _feedDecoded.data());
    glBindBuffer(GL_SHADER_STORAGE_BUFFER, 0);
    {
        // The feed worker already gathered these; only the buffers change hands.
        std::lock_guard<std::mutex> lk(_positionsMutex);
        _positionsXYZ.swap(_feedPositions);
        ++_positionsVersion;
    }
    bool jumped = _splatCount.load() != count;
    if (!_revealed && feed->placed()) {
        // The first placed write moves the persona off its default pose; the
        // reveal waits for a sort of these positions, not the old ones.
        std::lock_guard<std::mutex> lk(_positionsMutex);
        _revealVersion = _positionsVersion;
        _revealed = true;
        jumped = true;
    }
    if (_splatCount.load() != count) {
        // First frame of this feed: seed identity order and keep the raster
        // gate shut until the worker publishes a real sort.
        _sortedIndexUpload.resize(static_cast<size_t>(count));
        for (GLsizei i = 0; i < count; ++i) _sortedIndexUpload[i] = static_cast<uint32_t>(i);
        _sortPublished.store(false);
        _sortedDrawn.store(false);
        _splatCount.store(count);
        startSortWorker();
    }
    _sortAfterMove = true;
    // A first pose, a placement or a pose after a stall shows at once
    // instead of sliding in.
    const float stepMs = std::chrono::duration<float, std::milli>(poseAt - _poseAt).count();
    const bool slides = !jumped && stepMs > 0.0f && stepMs < 150.0f;
    _poseFrom = slides ? _poseAt : poseAt;
    _poseAt = poseAt;
    if (slides) _poseStepMs += (stepMs - _poseStepMs) * 0.05f;
    reportFeedTiming(count, std::chrono::duration<float, std::milli>(
                                std::chrono::steady_clock::now() - uploadStart).count());
}

// One gap between poses plus a headset frame behind now: the next pose has
// then arrived by the time the current one is reached.
std::chrono::steady_clock::time_point VROSplatRenderPass::playbackTime() const {
    const float behindMs = std::min(_poseStepMs + 16.0f, 120.0f);
    return std::chrono::steady_clock::now() - std::chrono::microseconds(static_cast<int64_t>(behindMs * 1000.0f));
}

// Says which stage is slow: `upload` is time taken from the headset's frame,
// `pose` is the worker posing every splat, and `gap` is the longest wait for a
// new pose. A long gap with a short pose means the app's JS thread stalled.
void VROSplatRenderPass::reportFeedTiming(GLsizei count, float uploadMs) {
    _worstUploadMs = std::max(_worstUploadMs, uploadMs);
    const auto now = std::chrono::steady_clock::now();
    if (now - _reportedAt < std::chrono::seconds(5)) return;
    _reportedAt = now;
    pinfo("SplatPass: persona timing  splats=%d  worst ms: upload=%.1f pose=%.1f gap=%.0f",
          static_cast<int>(count), _worstUploadMs, _worstFeedMs.exchange(0.0f), _worstPoseGapMs.exchange(0.0f));
    _worstUploadMs = 0.0f;
}

void VROSplatRenderPass::startFeedWorker() {
    if (_feedRunning.load()) return;
    _feedRunning.store(true);
    _feedThread = std::thread([this]() { feedWorkerLoop(); });
}

void VROSplatRenderPass::stopFeedWorker() {
    if (!_feedRunning.load()) return;
    _feedRunning.store(false);
    if (_feedThread.joinable()) _feedThread.join();
}

void VROSplatRenderPass::feedWorkerLoop() {
    // 45 poses a second, blended on the GPU to every headset frame. A mouth
    // follows its voice within about 50 ms, and posing costs a quarter less
    // than at 60.
    constexpr auto kInterval = std::chrono::microseconds(22222);
    std::vector<float> work;
    // Filled without a lock, then swapped with the frame the render thread
    // takes, so the headset's frame never waits for a copy of the persona.
    std::vector<float> out;
    std::vector<float> outPositions;
    auto lastPose = std::chrono::steady_clock::now();
    std::shared_ptr<GaussianExpoFeed> workFeed;
    bool headWritten = false;
    auto next = std::chrono::steady_clock::now();
    while (_feedRunning.load()) {
        next += kInterval;
        std::shared_ptr<GaussianExpoFeed> feed;
        std::shared_ptr<SkinnedHands> hands;
        FeedMode mode;
        {
            std::lock_guard<std::mutex> lk(_feedMutex);
            feed = _feed;
            hands = _hands;
            mode = _feedMode;
        }
        if (feed && mode == FeedMode::Splats) {
            if (feed != workFeed) {
                workFeed = feed;
                headWritten = false;
            }
            const uint32_t headCount = feed->splatCount();
            const size_t count = headCount + (hands ? hands->splatCount() : 0);
            if (count <= static_cast<size_t>(_config.maxSplats)) {
                if (work.size() != count * 16) {
                    work.assign(count * 16, 0.0f);
                    headWritten = false;
                }
                std::string error;
                const auto poseStart = std::chrono::steady_clock::now();
                bool wrote = feed->fill(work.data(), headCount, error);
                const auto poseEnd = std::chrono::steady_clock::now();
                if (wrote) {
                    const float poseMs = std::chrono::duration<float, std::milli>(poseEnd - poseStart).count();
                    const float gapMs = std::chrono::duration<float, std::milli>(poseEnd - lastPose).count();
                    if (poseMs > _worstFeedMs.load()) _worstFeedMs.store(poseMs);
                    if (headWritten && gapMs > _worstPoseGapMs.load()) _worstPoseGapMs.store(gapMs);
                    lastPose = poseEnd;
                }
                if (!wrote && !error.empty() && _feedFailures++ % 30 == 0) {
                    pinfo("SplatPass: feed write failed: %s", error.c_str());
                }
                if (wrote) headWritten = true;
                if (hands && hands->take(work.data() + static_cast<size_t>(headCount) * 16)) wrote = true;
                if (wrote && headWritten) {
                    out = work;
                    outPositions.resize(count * 3);
                    for (size_t i = 0; i < count; ++i) {
                        outPositions[i * 3 + 0] = work[i * 16 + 0];
                        outPositions[i * 3 + 1] = work[i * 16 + 1];
                        outPositions[i * 3 + 2] = work[i * 16 + 2];
                    }
                    std::lock_guard<std::mutex> lk(_feedFrameMutex);
                    _feedFrame.swap(out);
                    _feedFramePositions.swap(outPositions);
                    _feedFrameSource = feed;
                    _feedFrameAt = poseStart;
                    _feedFrameFresh = true;
                }
            } else if (_feedFailures++ % 30 == 0) {
                pinfo("SplatPass: feed has %zu splats, more than the pass holds (%d)", count, _config.maxSplats);
            }
        }
        const auto now = std::chrono::steady_clock::now();
        if (now > next) next = now;
        std::this_thread::sleep_until(next);
    }
}

void VROSplatRenderPass::startSortWorker() {
    if (_sortRunning.load()) return;
    _sortRunning.store(true);
    _sortThread = std::thread([this]() { sortWorkerLoop(); });
}

void VROSplatRenderPass::stopSortWorker() {
    if (!_sortRunning.load()) return;
    _sortRunning.store(false);
    _viewCv.notify_all();
    if (_sortThread.joinable()) _sortThread.join();
}

void VROSplatRenderPass::sortWorkerLoop() {
    // mkkellogg/SparkJS-style 16-bit two-pass LSD radix sort. 65 536-bucket
    // resolution gives ~50 µm depth precision in a 3 m scene — orders of
    // magnitude finer than an 8-bit bucket sort, which is the difference
    // between "smooth Gaussian volume" and "muddy z-fighting layers" on a
    // ~500k-splat capture.
    //
    // Layout per iteration:
    //   keys[i]      = uint16 depth-bucket index for splat i
    //   tempIndex[i] = splat index after low-byte (LSB) pass
    //   outIndex[i]  = final sorted order published to the render thread
    //
    // Allocations are reused across iterations; only the first
    // iteration heap-allocates.

    // Lower THIS THREAD's nice level so the render thread never starves
    // even when the sort is pegging a core. Linux extends POSIX so that
    // setpriority(PRIO_PROCESS, tid, ...) targets a single thread when
    // tid comes from gettid() — passing 0 would lower the whole process
    // including the render thread. Failures are non-fatal.
    pid_t tid = static_cast<pid_t>(syscall(SYS_gettid));
    setpriority(PRIO_PROCESS, tid, 5);

    std::vector<uint16_t> keys;
    std::vector<uint32_t> tempIndex;
    std::vector<uint32_t> outIndex;
    constexpr int RADIX = 256;
    uint32_t hist0[RADIX];
    uint32_t hist1[RADIX];
    uint32_t prefix0[RADIX];
    uint32_t prefix1[RADIX];

    std::vector<float> positions;
    uint64_t positionsSeen = 0;
    while (_sortRunning.load()) {
        // Wait for a view-matrix push (or shutdown).
        std::array<float, 16> view;
        {
            std::unique_lock<std::mutex> lk(_viewMutex);
            _viewCv.wait(lk, [this]() {
                return _hasPendingView || !_sortRunning.load();
            });
            if (!_sortRunning.load()) return;
            view = _pendingView;
            _hasPendingView = false;
        }

        {
            std::lock_guard<std::mutex> lk(_positionsMutex);
            if (_positionsVersion != positionsSeen) {
                positions.swap(_positionsXYZ);
                positionsSeen = _positionsVersion;
            }
        }
        const int n = static_cast<int>(_splatCount.load());
        if (n <= 0 || positions.size() < static_cast<size_t>(n) * 3) {
            continue;
        }

        // Pass A — depth range across all splats. OpenGL convention:
        // negative view-Z is in front; the most-negative depth is the
        // farthest splat. We want farthest first (premultiplied
        // back-to-front), so bucket 0 == minD == farthest.
        const float *pos = positions.data();
        float minD = view[2] * pos[0] + view[6] * pos[1]
                   + view[10] * pos[2] + view[14];
        float maxD = minD;
        for (int i = 1; i < n; ++i) {
            const float d = view[2] * pos[i*3+0] + view[6] * pos[i*3+1]
                          + view[10] * pos[i*3+2] + view[14];
            if (d < minD) minD = d;
            else if (d > maxD) maxD = d;
        }
        const float range = maxD - minD;
        // Quantize into uint16; 65535 leaves headroom on the right edge.
        const float scale = range > 1e-6f ? 65535.0f / range : 0.0f;

        // Pass B — compute keys + low-byte histogram in one loop.
        keys.resize(static_cast<size_t>(n));
        for (int i = 0; i < RADIX; ++i) hist0[i] = 0;
        for (int i = 0; i < n; ++i) {
            const float d = view[2] * pos[i*3+0] + view[6] * pos[i*3+1]
                          + view[10] * pos[i*3+2] + view[14];
            int q = static_cast<int>((d - minD) * scale);
            if (q < 0) q = 0;
            else if (q > 65535) q = 65535;
            keys[i] = static_cast<uint16_t>(q);
            ++hist0[q & 0xFF];
        }

        // Prefix sum → low-byte bucket starts.
        prefix0[0] = 0;
        for (int i = 1; i < RADIX; ++i) prefix0[i] = prefix0[i-1] + hist0[i-1];

        // Pass C — scatter by low byte, also build high-byte histogram of
        // the post-scatter sequence in the same loop (cache-warm read).
        tempIndex.resize(static_cast<size_t>(n));
        for (int i = 0; i < RADIX; ++i) hist1[i] = 0;
        for (int i = 0; i < n; ++i) {
            const uint16_t k = keys[i];
            const uint32_t dst = prefix0[k & 0xFF]++;
            tempIndex[dst] = static_cast<uint32_t>(i);
        }
        // hist1 must reflect the post-scatter order (same multiset, but
        // counting by high byte). We can derive it directly from `keys`
        // since shuffle doesn't change the multiset.
        for (int i = 0; i < n; ++i) ++hist1[(keys[i] >> 8) & 0xFF];

        // Prefix sum → high-byte bucket starts.
        prefix1[0] = 0;
        for (int i = 1; i < RADIX; ++i) prefix1[i] = prefix1[i-1] + hist1[i-1];

        // Pass D — scatter from tempIndex by high byte of each splat's key.
        outIndex.resize(static_cast<size_t>(n));
        for (int i = 0; i < n; ++i) {
            const uint32_t splatId = tempIndex[i];
            const uint16_t k = keys[splatId];
            const uint32_t dst = prefix1[(k >> 8) & 0xFF]++;
            outIndex[dst] = splatId;
        }

        // Publish. Flagging inside the lock keeps the render thread's
        // upload atomic with the "this order came from a real sort"
        // fact — the raster gate opens on exactly that upload.
        {
            std::lock_guard<std::mutex> lk(_publishMutex);
            _sortedIndexPublish.swap(outIndex);
            _publishedVersion.store(positionsSeen);
            _sortPublished.store(true);
            _publishReady = true;
        }
        // Probe: confirm worker is running. First publish + every 60th
        // after. Logs first/last sortedIndex so we can sanity-check the
        // sort produced sensible output (not all-zeros, not identity).
        static std::atomic<int> sPub{0};
        int p = sPub.fetch_add(1, std::memory_order_relaxed);
        if (p == 0 || p % 60 == 0) {
            // Six indices, not a copy of the order: the render thread needs this lock.
            uint32_t snap[6] = {0, 0, 0, 0, 0, 0};
            size_t sz = 0;
            {
                std::lock_guard<std::mutex> lk(_publishMutex);
                sz = _sortedIndexPublish.size();
                for (size_t i = 0; i < 3 && i < sz; ++i) snap[i] = _sortedIndexPublish[i];
                for (size_t i = 0; i < 3 && i < sz; ++i) snap[5 - i] = _sortedIndexPublish[sz - 1 - i];
            }
            pinfo("SplatPass: sort-publish #%d  n=%zu  first=[%u,%u,%u]  last=[%u,%u,%u]",
                  p, sz,
                  snap[0], snap[1], snap[2], snap[3], snap[4], snap[5]);
        }
    }
}

void VROSplatRenderPass::runDecodePass(VRORenderContext *context) {
    if (!_programDecode) return;
    const float timestamp = _config.getTimestamp ? _config.getTimestamp() : 0.0f;

    glUseProgram(_programDecode);
    GLint locTimestamp = glGetUniformLocation(_programDecode, "u_timestamp");
    GLint locSplatCount = glGetUniformLocation(_programDecode, "u_splatCount");
    glUniform1f(locTimestamp, timestamp);
    glUniform1ui(locSplatCount, static_cast<GLuint>(_splatCount.load()));

    glBindBufferBase(GL_SHADER_STORAGE_BUFFER, 0, _buffers->currentDecodedSplats());

    const GLuint groups = (static_cast<GLuint>(_splatCount.load()) + _config.decodeWorkgroupSize - 1)
                          / _config.decodeWorkgroupSize;
    glDispatchCompute(groups, 1, 1);
    glMemoryBarrier(GL_SHADER_STORAGE_BARRIER_BIT);

    _buffers->advanceDecode();
}

void VROSplatRenderPass::runSortPass(VRORenderContext *context) {
    if (!_programSort) return;

    const VROMatrix4f view = context->getViewMatrix();
    const VROMatrix4f proj = context->getProjectionMatrix();

    glUseProgram(_programSort);
    GLint locView  = glGetUniformLocation(_programSort, "u_view");
    GLint locProj  = glGetUniformLocation(_programSort, "u_proj");
    GLint locCount = glGetUniformLocation(_programSort, "u_splatCount");
    glUniformMatrix4fv(locView, 1, GL_FALSE, view.getArray());
    glUniformMatrix4fv(locProj, 1, GL_FALSE, proj.getArray());
    glUniform1ui(locCount, static_cast<GLuint>(_splatCount.load()));

    glBindBufferBase(GL_SHADER_STORAGE_BUFFER, 0, _buffers->currentDecodedSplats());
    glBindBufferBase(GL_SHADER_STORAGE_BUFFER, 1, _buffers->currentSortKeys());
    glBindBufferBase(GL_SHADER_STORAGE_BUFFER, 2, _buffers->currentIndirectArgs());

    const GLuint groups = (static_cast<GLuint>(_splatCount.load()) + _config.sortWorkgroupSize - 1)
                          / _config.sortWorkgroupSize;
    glDispatchCompute(groups, 1, 1);
    glMemoryBarrier(GL_SHADER_STORAGE_BARRIER_BIT |
                    GL_COMMAND_BARRIER_BIT |
                    GL_VERTEX_ATTRIB_ARRAY_BARRIER_BIT);

    _buffers->advanceSort();
}

void VROSplatRenderPass::runRasterPass(VRORenderContext *context,
                                       VRORenderPassInputOutput &inputs) {
    if (!_programRaster) return;
    const GLuint count = static_cast<GLuint>(_splatCount.load());
    if (count == 0) return;
    // Never draw unsorted — an identity-order splat set renders the
    // inside-out "skeleton" users saw during staging. The loader (or
    // plain scene) shows until the worker's first real sort is resident.
    if (!_sortedDrawn.load()) return;
    // A GaussianExpo persona stays hidden until the app places it, so it
    // never shows through the loader at its default pose.
    {
        std::lock_guard<std::mutex> lk(_feedMutex);
        if (_feed && _feedMode == FeedMode::Splats &&
            (!_revealed || _publishedVersion.load() < _revealVersion)) {
            return;
        }
    }

    const VROMatrix4f view = context->getViewMatrix();
    const VROMatrix4f proj = context->getProjectionMatrix();

    glUseProgram(_programRaster);
    GLint locView = glGetUniformLocation(_programRaster, "u_view");
    GLint locProj = glGetUniformLocation(_programRaster, "u_proj");
    glUniformMatrix4fv(locView, 1, GL_FALSE, view.getArray());
    glUniformMatrix4fv(locProj, 1, GL_FALSE, proj.getArray());
    GLint locHasBasis = glGetUniformLocation(_programRaster, "u_hasBasis");
    glUniform1ui(locHasBasis, _basisBound ? 1u : 0u);
    glUniform1ui(glGetUniformLocation(_programRaster, "u_decodeSrgb"), _decodeSrgb ? 1u : 0u);
    glUniform1f(glGetUniformLocation(_programRaster, "u_blend"), _poseBlend);

    // Binding 0: decoded splats. Binding 1: sortedIndex (CPU 16-bit radix
    // sort on a worker thread; see sortWorkerLoop + render()).
    glBindBufferBase(GL_SHADER_STORAGE_BUFFER, 0, _buffers->currentDecodedSplats());
    glBindBufferBase(GL_SHADER_STORAGE_BUFFER, 1, _buffers->currentSortKeys());
    // Bindings 2-4: expression deform (coefficients + CSR basis). Dummy
    // 1-element buffers when no basis is bound — u_hasBasis gates reads.
    glBindBufferBase(GL_SHADER_STORAGE_BUFFER, 2, _exprSSBO);
    glBindBufferBase(GL_SHADER_STORAGE_BUFFER, 3, _basisRowSSBO);
    glBindBufferBase(GL_SHADER_STORAGE_BUFFER, 4, _basisEntrySSBO);
    glBindBufferBase(GL_SHADER_STORAGE_BUFFER, 5, _buffers->previousDecodedSplats());

    // Splat blend state: premultiplied alpha over opaque, depth-test
    // against opaque writes, do not write depth (splats are
    // transparency-style), no face cull. With the worker sort feeding
    // back-to-front order, smooth Gaussian blending is restored.
    glDisable(GL_CULL_FACE);
    glDepthMask(GL_FALSE);
    glDepthFunc(GL_LEQUAL);
    glEnable(GL_DEPTH_TEST);
    glEnable(GL_BLEND);
    glBlendEquation(GL_FUNC_ADD);
    glBlendFunc(GL_ONE, GL_ONE_MINUS_SRC_ALPHA);

    glBindVertexArray(_emptyVAO);
    // One strip per instance is one quad per splat.
    glDrawArraysInstanced(GL_TRIANGLE_STRIP, 0, 4, static_cast<GLsizei>(count));
    glBindVertexArray(0);
}

void VROSplatRenderPass::render(std::shared_ptr<VROScene> scene,
                                 std::shared_ptr<VROScene> outgoingScene,
                                 VRORenderPassInputOutput &inputs,
                                 VRORenderContext *context,
                                 std::shared_ptr<VRODriver> &driver) {
    GLStateScope state_scope;

    // ponytail: probe — confirms VROChoreographer is invoking the custom
    // pass at all. Logs once on first call, then every 60th frame so
    // logcat doesn't drown. Remove once splat-test passes end-to-end.
    static std::atomic<int> sFrames{0};
    int n = sFrames.fetch_add(1, std::memory_order_relaxed);
    if (n == 0 || n % 60 == 0) {
        pinfo("SplatPass: render() call #%d  staged=%s  splatCount=%d",
              n,
              _pendingSource ? "yes" : "no",
              static_cast<int>(_splatCount.load()));
    }

    if (!_initialized) lazyInit();

    // #436 guard — bind a known-good 1x1 placeholder on unit 0 so any
    // empty-material code path in subsequent passes can't sample stale
    // texture data. GLStateScope restores the original unit-0 binding.
    glActiveTexture(GL_TEXTURE0);
    glBindTexture(GL_TEXTURE_2D, _placeholderTexture);

    // Drain any pending source from the worker-thread decoder.
    {
        std::lock_guard<std::mutex> lk(_pendingMutex);
        if (_pendingSource) {
            glBindBuffer(GL_SHADER_STORAGE_BUFFER, _buffers->currentDecodedSplats());
            glBufferSubData(GL_SHADER_STORAGE_BUFFER, 0,
                            static_cast<GLsizeiptr>(_pendingSource->size()),
                            _pendingSource->data());
            glBindBuffer(GL_SHADER_STORAGE_BUFFER, 0);
            _splatCount.store(_pendingSplatCount);
            _pendingSource.reset();
        }
    }

    const int frame = context->getFrame();
    pollFeed(frame);

    if (_splatCount.load() <= 0) return;

    if (frame != _lastBlendFrame) {
        _lastBlendFrame = frame;
        const float step = std::chrono::duration<float>(_poseAt - _poseFrom).count();
        const float into = std::chrono::duration<float>(playbackTime() - _poseFrom).count();
        _poseBlend = step > 0.0f ? std::max(0.0f, std::min(into / step, 1.0f)) : 1.0f;
    }

    drainPendingBasis();

    // Per-frame coefficient upload — 272B when a 68-channel rig is bound.
    {
        std::lock_guard<std::mutex> lk(_exprMutex);
        if (_exprDirty) {
            glBindBuffer(GL_SHADER_STORAGE_BUFFER, _exprSSBO);
            glBufferSubData(GL_SHADER_STORAGE_BUFFER, 0,
                            static_cast<GLsizeiptr>(_exprPendingCount) * sizeof(float),
                            _exprPending.data());
            glBindBuffer(GL_SHADER_STORAGE_BUFFER, 0);
            _exprDirty = false;
        }
    }

    // Decode runs at most once per frame (4D timestamp is per-frame, not
    // per-eye). The OpenXR backend calls us once per eye.
    if (_config.has4D && frame != _lastDecodedFrame) {
        runDecodePass(context);
        _lastDecodedFrame = frame;
    }

    // Push the LEFT eye view matrix to the sort worker. Skips:
    //   (a) the second eye in the same frame (both eyes share one sort —
    //       IPD-driven order diff is negligible at human viewing distance),
    //   (b) any frame where the view matrix is identical to the last push
    //       (user is stationary — reusing the in-flight or previously
    //       published sort is free and lets the worker idle).
    if (frame != _lastPushedFrame) {
        const VROMatrix4f view = context->getViewMatrix();
        const float *v = view.getArray();
        bool changed = false;
        for (int i = 0; i < 16; ++i) {
            if (_lastPushedView[i] != v[i]) { changed = true; break; }
        }
        if (changed || _sortAfterMove) {
            _sortAfterMove = false;
            for (int i = 0; i < 16; ++i) _lastPushedView[i] = v[i];
            {
                std::lock_guard<std::mutex> lk(_viewMutex);
                _pendingView = _lastPushedView;
                _hasPendingView = true;
            }
            _viewCv.notify_one();
        }
        _lastPushedFrame = frame;
    }

    // Pull the most recent sortedIndex published by the worker (if any)
    // and upload to the SSBO. Worker may run at 5-15Hz for huge scenes;
    // render thread reuses the last sortedIndex when none is fresher.
    // Both eyes draw one order, so it is taken once per frame, and uploaded
    // only when it is new, into a ring slot the GPU is not drawing from.
    bool freshOrder = false;
    if (frame != _lastOrderFrame) {
        _lastOrderFrame = frame;
        std::lock_guard<std::mutex> lk(_publishMutex);
        if (_publishReady) {
            freshOrder = true;
            _sortedIndexUpload.swap(_sortedIndexPublish);
            _publishReady = false;
            if (_sortPublished.load()) _sortedDrawn.store(true);
        }
    }
    if (freshOrder && !_sortedIndexUpload.empty()) {
        _buffers->advanceSort();
        glBindBuffer(GL_SHADER_STORAGE_BUFFER, _buffers->currentSortKeys());
        glBufferSubData(GL_SHADER_STORAGE_BUFFER, 0,
                        static_cast<GLsizeiptr>(_sortedIndexUpload.size() * sizeof(uint32_t)),
                        _sortedIndexUpload.data());
        glBindBuffer(GL_SHADER_STORAGE_BUFFER, 0);
    }

    // Splat colours are sRGB. Viro shades in linear light unless the
    // swapchain forced NonLinear, so decode them to match its other content.
    _decodeSrgb = driver->getColorRenderingMode() != VROColorRenderingMode::NonLinear;
    runRasterPass(context, inputs);
}

}  // namespace splat
}  // namespace viroexternal
