//
//  VROSplatRenderPass.h
//  @viro-external/splat-pass
//
//  Native 3DGS render pass. Subclasses VRORenderPass from
//  mikevocalz/virocore (branch v2.55.0-nitro-canvas, post-83b7f427).
//  Installed via VROChoreographer::setCustomPostOpaquePass().
//
//  Pipeline per render() invocation (fires per-eye since the
//  Choreographer runs per-eye on the OpenXR backend):
//
//    GLStateScope state_scope;   // saves caller GL state
//    bind 1x1 placeholder texture on unit 0  (#436 guard)
//    if (has4D && first eye of this frame):
//        compute decode  → live splat SSBO  for current timestamp
//    compute sort        → depth-key SSBO  for THIS eye
//    raster draw indirect → premultiplied-alpha blend into the
//                           Choreographer's bound HDR target.
//    ~GLStateScope        // restores caller GL state
//

#ifndef VIRO_EXTERNAL_SPLAT_VROSPLATRENDERPASS_H
#define VIRO_EXTERNAL_SPLAT_VROSPLATRENDERPASS_H

#include "VRORenderPass.h"
#include "GaussianExpoFeed.h"
#include "SkinnedHands.h"
#include <GLES3/gl31.h>
#include <memory>
#include <atomic>
#include <chrono>
#include <string>
#include <functional>
#include <mutex>
#include <thread>
#include <condition_variable>
#include <vector>
#include <cstdint>
#include <array>

namespace viroexternal {
namespace splat {

class SplatBuffers;

enum class SplatSourceFormat { SPZ, Splat, Ply, KSplat };

struct SplatPassConfig {
    std::string uri;
    SplatSourceFormat format = SplatSourceFormat::SPZ;
    GLsizei maxSplats         = 1500000;
    GLuint  sortWorkgroupSize = 32;
    GLuint  decodeWorkgroupSize = 64;
    int32_t priority          = 0;
    bool    has4D             = false;
    // Live timestamp accessor — called once per frame from render().
    // Stored as std::function so the JNI bridge can wire it from the JS
    // side without leaking JNI types into the pass.
    std::function<float()> getTimestamp;
};

class VROSplatRenderPass final : public VRORenderPass {
public:
    explicit VROSplatRenderPass(const SplatPassConfig &config);
    ~VROSplatRenderPass() override;

    VROSplatRenderPass(const VROSplatRenderPass&) = delete;
    VROSplatRenderPass& operator=(const VROSplatRenderPass&) = delete;

    // From VRORenderPass.
    void render(std::shared_ptr<VROScene> scene,
                std::shared_ptr<VROScene> outgoingScene,
                VRORenderPassInputOutput &inputs,
                VRORenderContext *context,
                std::shared_ptr<VRODriver> &driver) override;

    // Live splat count for the current frame. Atomic — readable from JS
    // poll without a render-thread lock.
    GLsizei splatCount() const { return _splatCount.load(); }

    // Rolling per-frame timing — sampled at the end of render(). Returned
    // in ms; JS treats anything > 16.6ms as a drop signal on 60Hz.
    double  lastFrameMs() const { return _lastFrameMs.load(); }
    int     droppedFrames() const { return _droppedFrames.load(); }

    // Source-set hand-off. The JNI bridge calls this after parsing the
    // SPZ binary on a worker thread. The pass copies the decoded splats
    // into the SSBO ring on the next render() it sees.
    void stagePendingSource(std::shared_ptr<const std::vector<uint8_t>> bytes,
                            GLsizei splatCount);

    // Expression-deform surface (SPD1 per-splat sparse basis). setBasis
    // stages the packed basis for GPU upload on a later render() — it is
    // deferred (not rejected) if it arrives before the source drains.
    // setExpression copies up to kMaxExpressionChannels coefficients for
    // the per-frame SSBO upload. Both callable from any thread.
    void setBasis(std::shared_ptr<const std::vector<uint8_t>> bytes);
    void setExpression(const float *coeffs, size_t count);

    // What a GaussianExpo feed supplies each frame: every posed splat (the
    // pass then has no file source), or only the driver's expression weights
    // for a pass that deforms its file source with an SPD1 basis.
    enum class FeedMode { Splats, Expression };
    void setFeed(std::shared_ptr<GaussianExpoFeed> feed, FeedMode mode);
    std::shared_ptr<GaussianExpoFeed> feed() const;

    // A GaussianExpo-fed pass draws the persona's hands after its head
    // splats, in the same sort. Returns false when the pass has too little
    // room (reserve it at attach) or no splat feed.
    bool setHands(std::shared_ptr<SkinnedHands> hands);
    std::shared_ptr<SkinnedHands> hands() const;

    // True once a worker-published (non-identity) sortedIndex is resident
    // in the sort SSBO. The raster stage gates on it — an unsorted draw
    // never reaches the lens. JS reads this to drop the loader at the
    // moment the persona actually appears correctly.
    bool isSortedDrawn() const { return _sortedDrawn.load(); }

    static constexpr size_t kMaxExpressionChannels = 256;

    // Set once on first lazyInit() from glGetString(GL_RENDERER).
    // Readable from any thread without a lock — fed back to JS via the
    // JNI deviceProfile() accessor.
    static const char *detectedDeviceProfileId();

private:
    void lazyInit();
    void compilePrograms();
    void create1x1PlaceholderTexture();
    void detectAndPublishDeviceProfile();

    void runDecodePass(VRORenderContext *context);
    void runSortPass(VRORenderContext *context);
    void runRasterPass(VRORenderContext *context, VRORenderPassInputOutput &inputs);
    bool _decodeSrgb = true;
    void drainPendingBasis();

    // CPU bucket-sort worker — same algorithm as three.js mkkellogg /
    // SparkJS, but on a dedicated thread so the GL thread never blocks.
    // Snapshot view matrix from render thread → sort → publish sortedIndex
    // → render thread uploads on its next frame. Worker runs at whatever
    // FPS it can (5-15Hz for 500k splats); render maintains 90Hz reading
    // whatever's most recently sorted. IPD-driven per-eye sort diff is
    // negligible at human viewing distances, so both eyes share one sort.
    void startSortWorker();
    void stopSortWorker();
    void sortWorkerLoop();

    SplatPassConfig _config;

    bool _initialized = false;
    std::unique_ptr<SplatBuffers> _buffers;

    GLuint _programDecode = 0;
    GLuint _programSort   = 0;
    GLuint _programRaster = 0;

    // Empty VAO — the raster pass pulls all attributes from SSBOs by
    // gl_VertexID. Required because GLES 3.1 still mandates a bound VAO
    // for glDrawArraysIndirect.
    GLuint _emptyVAO = 0;

    GLuint _placeholderTexture = 0;

    // ── Expression deform (SPD1) ────────────────────────────────────
    // Pending basis staged off-thread; parsed + uploaded on render().
    // _exprSSBO holds kMaxExpressionChannels floats; _basisRow/_basisEntry
    // start as 1-element dummies so shader bindings 3/4 are always valid.
    std::mutex _basisMutex;
    std::shared_ptr<const std::vector<uint8_t>> _pendingBasis;
    bool _basisBound = false;
    GLuint _exprSSBO = 0;
    GLuint _basisRowSSBO = 0;
    GLuint _basisEntrySSBO = 0;

    std::mutex _exprMutex;
    std::array<float, kMaxExpressionChannels> _exprPending {};
    uint32_t _exprPendingCount = 0;
    bool _exprDirty = false;

    // Track the last frame we decoded so the second eye in the same
    // frame reuses the result. VRORenderContext::getFrame() is the
    // monotonic frame counter Viro sets at the top of prepareFrame.
    int _lastDecodedFrame = -1;

    std::atomic<GLsizei> _splatCount { 0 };
    std::atomic<double>  _lastFrameMs { 0.0 };
    std::atomic<int>     _droppedFrames { 0 };

    // Pending source set staged from a worker thread; consumed on the
    // next render() that holds the GL context.
    std::mutex _pendingMutex;
    std::shared_ptr<const std::vector<uint8_t>> _pendingSource;
    GLsizei _pendingSplatCount = 0;

    // CPU positions cache for sort. Populated once the first staged source
    // drains. Immutable after that — shared with the sort worker by ref.
    // Splat centres for the sort worker. Written by the staging and feed
    // paths, taken by the worker when _positionsVersion moves.
    mutable std::mutex _positionsMutex;
    std::vector<float> _positionsXYZ;
    uint64_t _positionsVersion = 0;
    // The positions version the last published sort was computed from, and
    // the version a placed GaussianExpo persona must be sorted at before it
    // is first drawn.
    std::atomic<uint64_t> _publishedVersion { 0 };
    uint64_t _revealVersion = 0;
    bool _revealed = false;
    void publishPositions(const float *decoded, GLsizei splatCount);

    // GaussianExpo feed. A worker thread writes the persona and its hands
    // into whole frames; the render thread uploads the newest one, so a
    // 300k-splat deform never holds up the headset's frame.
    mutable std::mutex _feedMutex;
    std::shared_ptr<GaussianExpoFeed> _feed;
    FeedMode _feedMode = FeedMode::Splats;
    int _lastFedFrame = -1;
    uint32_t _feedFailures = 0;
    std::vector<float> _feedDecoded;
    std::vector<float> _feedPositions;
    // Slow-frame report: the worst since the last one, logged every 5 s.
    std::chrono::steady_clock::time_point _reportedAt {};
    float _worstUploadMs = 0.0f;
    std::atomic<float> _worstFeedMs { 0.0f };
    std::atomic<float> _worstPoseGapMs { 0.0f };
    void reportFeedTiming(GLsizei count, float uploadMs);
    std::shared_ptr<SkinnedHands> _hands;
    bool _sortAfterMove = false;
    void pollFeed(int frame);

    std::thread _feedThread;
    std::atomic<bool> _feedRunning { false };
    std::mutex _feedFrameMutex;
    std::vector<float> _feedFrame;
    std::vector<float> _feedFramePositions;
    std::chrono::steady_clock::time_point _feedFrameAt {};
    std::shared_ptr<GaussianExpoFeed> _feedFrameSource;
    bool _feedFrameFresh = false;
    void startFeedWorker();
    void stopFeedWorker();
    void feedWorkerLoop();

    // ── Sort worker plumbing ────────────────────────────────────────
    // Render thread pushes the latest view matrix; worker pulls it,
    // sorts, publishes _sortedIndexPublish. Render thread copies the
    // latest publish into the GPU SSBO on its next frame.
    std::thread             _sortThread;
    std::atomic<bool>       _sortRunning { false };

    std::mutex              _viewMutex;
    std::array<float, 16>   _pendingView { {1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1} };
    bool                    _hasPendingView = false;
    std::condition_variable _viewCv;

    std::mutex              _publishMutex;
    std::vector<uint32_t>   _sortedIndexPublish;
    bool                    _publishReady = false;
    // Set by the worker inside the publish lock on its first REAL radix
    // sort (the identity seed in stagePendingSource doesn't count), and
    // by the render thread when that sorted order is uploaded. Both
    // reset when a new source stages.
    std::atomic<bool>       _sortPublished { false };
    std::atomic<bool>       _sortedDrawn { false };

    // Render-thread scratch — refilled from _sortedIndexPublish under the
    // publish lock, then uploaded to the SSBO without the lock held.
    std::vector<uint32_t>   _sortedIndexUpload;

    // Render-thread state: last frame for which we pushed a view matrix
    // (gates per-frame work to once per pair of eyes) and a copy of the
    // last-pushed view used to skip pushes when the user is stationary.
    int                     _lastPushedFrame = -1;
    int                     _lastOrderFrame = -1;
    // Fed poses play back on a steady clock a little behind the newest, so
    // uneven arrival never shows. The pass blends from the pose made at
    // `_poseFrom` to the one made at `_poseAt`, once per frame for both eyes.
    std::chrono::steady_clock::time_point _poseFrom {};
    std::chrono::steady_clock::time_point _poseAt {};
    float                   _poseStepMs = 22.0f;  // smoothed gap between poses
    std::chrono::steady_clock::time_point playbackTime() const;
    float                   _poseBlend = 1.0f;
    int                     _lastBlendFrame = -1;
    std::array<float, 16>   _lastPushedView { {0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0} };
};

}  // namespace splat
}  // namespace viroexternal

#endif  // VIRO_EXTERNAL_SPLAT_VROSPLATRENDERPASS_H
