// SkinnedHands.cpp
#include "SkinnedHands.h"

#include <algorithm>
#include <cmath>
#include <cstring>

namespace viroexternal {
namespace splat {

namespace {

constexpr size_t kHeaderBytes = 32;
constexpr size_t kRecordBytes = 68;
constexpr size_t kBodyBytes = 32;

// Row-major 3x3 times a vector.
inline void mul3(const float *m, const float *v, float *out) {
    out[0] = m[0] * v[0] + m[1] * v[1] + m[2] * v[2];
    out[1] = m[3] * v[0] + m[4] * v[1] + m[5] * v[2];
    out[2] = m[6] * v[0] + m[7] * v[1] + m[8] * v[2];
}

// Row-major 3x4 (rotation and scale, then translation) applied to a point.
inline void apply34(const float *m, const float *v, float *out) {
    out[0] = m[0] * v[0] + m[1] * v[1] + m[2] * v[2] + m[3];
    out[1] = m[4] * v[0] + m[5] * v[1] + m[6] * v[2] + m[7];
    out[2] = m[8] * v[0] + m[9] * v[1] + m[10] * v[2] + m[11];
}

// The linear part of a 3x4 applied to a direction.
inline void apply34Dir(const float *m, const float *v, float *out) {
    out[0] = m[0] * v[0] + m[1] * v[1] + m[2] * v[2];
    out[1] = m[4] * v[0] + m[5] * v[1] + m[6] * v[2];
    out[2] = m[8] * v[0] + m[9] * v[1] + m[10] * v[2];
}

inline float columnScale(const float *m) {
    return std::sqrt(m[0] * m[0] + m[4] * m[4] + m[8] * m[8]);
}

inline float smooth01(float x) {
    x = std::min(1.0f, std::max(0.0f, x));
    return x * x * (3.0f - 2.0f * x);
}

}  // namespace

std::shared_ptr<SkinnedHands> SkinnedHands::parse(const uint8_t *bytes, size_t size, std::string &error) {
    if (!bytes || size < kHeaderBytes || std::memcmp(bytes, "HRG1", 4) != 0) {
        error = "not a hand rig (missing HRG1 header)";
        return nullptr;
    }
    uint32_t version, count, bones;
    float radius;
    Shading shading;
    std::memcpy(&version, bytes + 4, 4);
    std::memcpy(&count, bytes + 8, 4);
    std::memcpy(&bones, bytes + 12, 4);
    std::memcpy(&radius, bytes + 16, 4);
    std::memcpy(&shading.ambient, bytes + 20, 4);
    std::memcpy(&shading.key, bytes + 24, 4);
    std::memcpy(&shading.occlusion, bytes + 28, 4);
    if ((version != 1 && version != 2) || bones != kBones) {
        error = "unsupported hand rig version " + std::to_string(version) + " with " + std::to_string(bones) + " bones";
        return nullptr;
    }
    const size_t handEnd = kHeaderBytes + static_cast<size_t>(count) * kRecordBytes;
    if (count == 0 || count > 1000000 || size < handEnd) {
        error = "hand rig size does not match its splat count";
        return nullptr;
    }
    uint32_t bodyCount = 0;
    if (version == 2) {
        if (size < handEnd + 4) {
            error = "hand rig body count missing";
            return nullptr;
        }
        std::memcpy(&bodyCount, bytes + handEnd, 4);
    }
    const size_t expected = version == 2 ? handEnd + 4 + static_cast<size_t>(bodyCount) * kBodyBytes : handEnd;
    if (bodyCount > 1000000 || size != expected) {
        error = "hand rig size does not match its splat count";
        return nullptr;
    }
    if (!(radius > 0.0f && radius < 100.0f)) {
        error = "hand rig radius out of range";
        return nullptr;
    }
    if (!(std::isfinite(shading.ambient) && std::isfinite(shading.key) && std::isfinite(shading.occlusion))) {
        error = "hand rig shading is not finite";
        return nullptr;
    }
    std::vector<Rest> rest(count);
    const uint8_t *at = bytes + kHeaderBytes;
    for (uint32_t i = 0; i < count; ++i, at += kRecordBytes) {
        Rest &r = rest[i];
        std::memcpy(r.p, at, 12);
        std::memcpy(r.n, at + 12, 12);
        std::memcpy(r.c, at + 24, 12);
        std::memcpy(&r.ao, at + 36, 4);
        std::memcpy(&r.fade, at + 40, 4);
        std::memcpy(&r.arm, at + 44, 4);
        std::memcpy(r.bone, at + 48, 4);
        std::memcpy(r.w, at + 52, 16);
        for (int k = 0; k < 4; ++k) {
            if (r.bone[k] != 255 && r.bone[k] >= kBones) {
                error = "hand rig bone index out of range";
                return nullptr;
            }
            if (r.bone[k] == 255) r.w[k] = 0.0f;
        }
    }
    std::vector<Body> body(bodyCount);
    const uint8_t *b = bytes + handEnd + 4;
    for (uint32_t i = 0; i < bodyCount; ++i, b += kBodyBytes) {
        Body &s = body[i];
        std::memcpy(s.p, b, 12);
        std::memcpy(&s.radius, b + 12, 4);
        std::memcpy(s.c, b + 16, 16);
        bool ok = s.radius > 0.0f && s.radius < 1.0f;
        for (float v : s.p) ok = ok && std::isfinite(v);
        for (float v : s.c) ok = ok && v >= 0.0f && v <= 1.0f;
        if (!ok) {
            error = "hand rig body splat out of range";
            return nullptr;
        }
    }
    return std::shared_ptr<SkinnedHands>(new SkinnedHands(std::move(rest), std::move(body), radius, shading));
}

SkinnedHands::SkinnedHands(std::vector<Rest> rest, std::vector<Body> body, float radiusMm, Shading shading)
    : _rest(std::move(rest)), _body(std::move(body)), _count(static_cast<uint32_t>(_rest.size())), _radiusMm(radiusMm), _shading(shading) {
    _pendingPose.assign(kPoseFloats, 0.0f);
    _ready.assign(static_cast<size_t>(splatCount()) * 16, 0.0f);
    _worker = std::thread([this] { run(); });
}

SkinnedHands::~SkinnedHands() {
    {
        std::lock_guard<std::mutex> lock(_mutex);
        _stop = true;
    }
    _cv.notify_all();
    if (_worker.joinable()) _worker.join();
}

void SkinnedHands::setPose(const float *pose) {
    {
        std::lock_guard<std::mutex> lock(_mutex);
        std::copy(pose, pose + kPoseFloats, _pendingPose.begin());
        _posePending = true;
    }
    _cv.notify_one();
}

bool SkinnedHands::take(float *decoded) {
    std::lock_guard<std::mutex> lock(_mutex);
    if (!_readyFresh) return false;
    std::copy(_ready.begin(), _ready.end(), decoded);
    _readyFresh = false;
    return true;
}

void SkinnedHands::run() {
    std::vector<float> pose(kPoseFloats);
    std::vector<float> out(static_cast<size_t>(splatCount()) * 16);
    for (;;) {
        {
            std::unique_lock<std::mutex> lock(_mutex);
            _cv.wait(lock, [this] { return _stop || _posePending; });
            if (_stop) return;
            pose = _pendingPose;
            _posePending = false;
        }
        skin(pose.data(), out.data());
        std::lock_guard<std::mutex> lock(_mutex);
        _ready.swap(out);
        _readyFresh = true;
    }
}

void SkinnedHands::skin(const float *pose, float *out) const {
    const float *personaToWorld = pose;
    for (int side = 0; side < 2; ++side) {
        skinHand(personaToWorld, pose + 15 + side * kHandFloats, out + static_cast<size_t>(side) * _count * 16);
    }
    placeBody(personaToWorld, pose + 12, out + static_cast<size_t>(2) * _count * 16);
}

void SkinnedHands::placeBody(const float *world, const float *offset, float *out) const {
    const float scale = columnScale(world);
    for (size_t i = 0; i < _body.size(); ++i) {
        const Body &s = _body[i];
        const float local[3] = {s.p[0] + offset[0], s.p[1] + offset[1], s.p[2] + offset[2]};
        float *o = out + i * 16;
        apply34(world, local, o);
        o[3] = 0.0f;
        o[4] = o[5] = o[6] = std::log(std::max(s.radius * scale, 1e-7f));
        o[7] = s.c[3];
        o[8] = o[9] = o[10] = 0.0f;
        o[11] = 1.0f;
        o[12] = s.c[0];
        o[13] = s.c[1];
        o[14] = s.c[2];
        o[15] = s.c[3];
    }
}

void SkinnedHands::skinHand(const float *world, const float *hand, float *out) const {
    const float opacity = hand[0];
    const float *toPersona = hand + 1;
    const float *handR = hand + 13;
    const float *armR = hand + 22;
    const float *bones = hand + 31;

    if (!(opacity > 0.0f)) {
        // Hidden: transparent and collapsed, so the sort and raster skip it.
        for (uint32_t i = 0; i < _count; ++i) {
            float *o = out + static_cast<size_t>(i) * 16;
            std::fill(o, o + 16, 0.0f);
            o[4] = o[5] = o[6] = -20.0f;
            o[11] = 1.0f;
        }
        return;
    }

    const float scale = columnScale(world) * columnScale(toPersona);
    const float logRadius = std::log(std::max(_radiusMm * scale, 1e-7f));
    // The rig's own key and fill, in the persona's frame (it faces +Z), so
    // the hands read lit like the face.
    static const float kKey[3] = {-0.50f, 0.63f, 0.59f};
    static const float kSpec[3] = {-0.27f, 0.33f, 0.90f};
    const float toPersonaScale = std::max(columnScale(toPersona), 1e-9f);

    for (uint32_t i = 0; i < _count; ++i) {
        const Rest &r = _rest[i];
        float P[3], N[3], A[3], AN[3];
        mul3(handR, r.p, P);
        mul3(handR, r.n, N);
        mul3(armR, r.p, A);
        mul3(armR, r.n, AN);
        const float toArm = 1.0f - r.arm;
        float posed[3], n[3];
        for (int a = 0; a < 3; ++a) {
            posed[a] = P[a] + toArm * (A[a] - P[a]);
            n[a] = N[a] + toArm * (AN[a] - N[a]);
        }
        for (int k = 0; k < 4; ++k) {
            const float w = r.w[k];
            if (w <= 0.0f) continue;
            const float *bone = bones + r.bone[k] * 12;
            float BP[3], BN[3];
            mul3(bone, r.p, BP);
            mul3(bone, r.n, BN);
            for (int a = 0; a < 3; ++a) {
                posed[a] += w * (BP[a] + bone[9 + a] - P[a]);
                n[a] += w * (BN[a] - N[a]);
            }
        }

        float local[3], pos[3], pn[3];
        apply34(toPersona, posed, local);
        apply34(world, local, pos);
        apply34Dir(toPersona, n, pn);
        const float len = std::max(std::sqrt(pn[0] * pn[0] + pn[1] * pn[1] + pn[2] * pn[2]), 1e-6f * toPersonaScale);
        for (float &v : pn) v /= len;

        const float light = std::max(0.0f, pn[0] * kKey[0] + pn[1] * kKey[1] + pn[2] * kKey[2]);
        const float specBase = std::max(0.0f, pn[0] * kSpec[0] + pn[1] * kSpec[1] + pn[2] * kSpec[2]);
        float spec = specBase * specBase;   // ^2
        spec *= spec;                       // ^4
        spec *= spec;                       // ^8
        spec *= spec;                       // ^16
        spec *= specBase * specBase;        // ^18
        const float shade = (_shading.ambient + _shading.key * light + 0.06f * pn[2]) * (1.0f - _shading.occlusion * r.ao);

        float *o = out + static_cast<size_t>(i) * 16;
        o[0] = pos[0];
        o[1] = pos[1];
        o[2] = pos[2];
        o[3] = 0.0f;
        o[4] = o[5] = o[6] = logRadius;
        // Past the wrist the forearm fades out by transparency, keeping its
        // skin colour, so it reads against any backdrop.
        const float alpha = 0.96f * smooth01((r.fade - 0.35f) / 0.65f) * std::min(1.0f, opacity);
        o[7] = alpha;
        o[8] = o[9] = o[10] = 0.0f;
        o[11] = 1.0f;
        // Light in linear space and hand back sRGB, which the raster stage
        // decodes like every other splat colour; lighting sRGB values directly
        // squares the shadows and turns palms black.
        for (int a = 0; a < 3; ++a) {
            const float albedo = std::pow(std::min(1.0f, std::max(0.0f, r.c[a])), 2.2f);
            const float lit = std::min(1.0f, std::max(0.0f, albedo * std::max(0.0f, shade) + 0.02f * spec));
            o[12 + a] = std::pow(lit, 1.0f / 2.2f);
        }
        o[15] = alpha;
    }
}

}  // namespace splat
}  // namespace viroexternal
