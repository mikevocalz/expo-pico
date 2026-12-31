// SkinnedHands.h
//
// A persona's two hands as skinned splats, drawn in the same pass as its
// head so one sort orders both. The rig (hand-rig.bin) is one right hand:
// rest splats in millimetres, each with up to four of 20 finger-bone weights,
// a hand/forearm blend, baked ambient occlusion and the forearm fade, plus
// the persona's skin lighting. The left
// hand is the same rig through a mirroring matrix. Version 2 adds a body: the
// persona's clothing as plain splats in its head bundle's space (metres),
// drawn rigid with the persona so the shoulders stay put while the head turns.
//
// JavaScript solves the pose (tracking or gesture) and sends it with
// setPose; a worker thread skins both hands, so the render thread only copies
// the finished splats.
#pragma once

#include <condition_variable>
#include <cstdint>
#include <memory>
#include <mutex>
#include <string>
#include <thread>
#include <vector>

namespace viroexternal {
namespace splat {

class SkinnedHands {
 public:
    static constexpr int kBones = 20;
    // Per hand: opacity, hand-to-persona 3x4, hand rotation 3x3, forearm
    // rotation 3x3, then each bone's rotation 3x3 and offset (mm).
    static constexpr int kHandFloats = 1 + 12 + 9 + 9 + kBones * 12;
    // Persona-to-world 3x4, the head bundle's offset into the persona frame
    // (metres), then the right hand, then the left.
    static constexpr int kPoseFloats = 12 + 3 + 2 * kHandFloats;

    // Parses hand-rig.bin. Returns null and sets `error` when it is malformed.
    static std::shared_ptr<SkinnedHands> parse(const uint8_t *bytes, size_t size, std::string &error);

    ~SkinnedHands();
    SkinnedHands(const SkinnedHands &) = delete;
    SkinnedHands &operator=(const SkinnedHands &) = delete;

    // Splats both hands and the body add to the pass.
    uint32_t splatCount() const { return 2 * _count + static_cast<uint32_t>(_body.size()); }

    // Any thread. `pose` holds kPoseFloats; matrices are row-major.
    void setPose(const float *pose);

    // Render thread. Copies the newest skinned splats (16 floats each, the
    // pass's decoded layout) into `decoded` if they changed since the last
    // take. Returns whether it wrote.
    bool take(float *decoded);

 private:
    struct Rest {
        float p[3], n[3], c[3], ao, fade, arm;
        uint8_t bone[4];
        float w[4];
    };

    struct Body {
        float p[3], radius, c[4];
    };

    // The persona's skin lighting: (ambient + key*light + .06*n.z) * (1 - occlusion*ao).
    struct Shading {
        float ambient, key, occlusion;
    };

    SkinnedHands(std::vector<Rest> rest, std::vector<Body> body, float radiusMm, Shading shading);
    void run();
    void skin(const float *pose, float *out) const;
    void skinHand(const float *world, const float *hand, float *out) const;
    void placeBody(const float *world, const float *offset, float *out) const;

    std::vector<Rest> _rest;
    std::vector<Body> _body;
    uint32_t _count;
    float _radiusMm;
    Shading _shading;

    std::mutex _mutex;
    std::condition_variable _cv;
    std::vector<float> _pendingPose;
    bool _posePending = false;
    bool _stop = false;
    std::vector<float> _ready;
    bool _readyFresh = false;
    std::thread _worker;
};

}  // namespace splat
}  // namespace viroexternal
