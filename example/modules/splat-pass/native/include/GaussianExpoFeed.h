// GaussianExpoFeed.h
//
// One GaussianExpo scene feeding a splat pass. GaussianExpo loads, binds and
// drives the persona (tracking, speech, idle motion); the pass draws it. The
// feed reaches GaussianExpo through its splat API table, found with dlsym, so
// the pass still loads when GaussianExpo is absent.
#pragma once

#include <cstdint>
#include <memory>
#include <atomic>
#include <mutex>
#include <string>

#include "GaussianExpoSplatApi.h"

namespace viroexternal {
namespace splat {

class GaussianExpoFeed {
 public:
    // GaussianExpo's splat API in this process, or null when it is missing or
    // speaks another version.
    static const GaussianExpoSplatApi *api();

    // Opens an export on `sceneId` (a GaussianScene's id from JavaScript).
    // Returns null and sets `error` when GaussianExpo is missing or refuses.
    static std::shared_ptr<GaussianExpoFeed> open(uint32_t sceneId, std::string &error);

    ~GaussianExpoFeed();
    GaussianExpoFeed(const GaussianExpoFeed &) = delete;
    GaussianExpoFeed &operator=(const GaussianExpoFeed &) = delete;

    uint32_t splatCount() const { return _splatCount; }

    // Where the persona stands in the world. Callable from any thread. The
    // persona is not drawn until the first placement.
    void setPlacement(const GaussianWorldPlacement &placement);
    bool placed() const { return _placed.load(); }

    // One thread at a time (the pass's feed worker). Writes every splat in the pass's decoded layout
    // (log scale) into `decoded`, which holds `capacity` splats of 16 floats,
    // if the persona or its placement changed. Returns whether it wrote.
    bool fill(float *decoded, uint32_t capacity, std::string &error);

    // One thread at a time (the render thread). Copies the driver's solved expression weights.
    // Returns how many, or 0 with `error` set.
    uint32_t expression(float *out, uint32_t capacity, std::string &error);

 private:
    GaussianExpoFeed(const GaussianExpoSplatApi *api, GaussianSplatExport *handle, uint32_t splatCount);

    const GaussianExpoSplatApi *_api;
    GaussianSplatExport *_handle;
    uint32_t _splatCount;
    std::mutex _placementMutex;
    GaussianWorldPlacement _placement{{0.0f, 0.0f, 0.0f}, 1.0f, {0.0f, 0.0f, 0.0f, 1.0f}};
    std::atomic<bool> _placed{false};
};

}  // namespace splat
}  // namespace viroexternal
