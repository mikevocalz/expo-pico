#include "GaussianExpoFeed.h"

#include <dlfcn.h>

#include <algorithm>
#include <atomic>
#include <cmath>

#include "SpzReader.h"

namespace viroexternal {
namespace splat {

static_assert(sizeof(GaussianWorldSplat) == DECODED_SPLAT_BYTES,
              "GaussianExpo's world splat must match the pass's decoded splat");

const GaussianExpoSplatApi *GaussianExpoFeed::api() {
    // Only a found table is kept: GaussianExpo may load after the first ask.
    static std::atomic<const GaussianExpoSplatApi *> found{nullptr};
    if (const GaussianExpoSplatApi *api = found.load()) return api;
    void *library = dlopen("libGaussianExpo.so", RTLD_NOW | RTLD_NOLOAD);
    if (!library) return nullptr;
    auto get = reinterpret_cast<GaussianExpoSplatApiGetter>(dlsym(library, GAUSSIANEXPO_SPLAT_API_SYMBOL));
    const GaussianExpoSplatApi *api = get ? get(GAUSSIANEXPO_SPLAT_API_VERSION) : nullptr;
    if (api) found.store(api);
    return api;
}

std::shared_ptr<GaussianExpoFeed> GaussianExpoFeed::open(uint32_t sceneId, std::string &error) {
    const GaussianExpoSplatApi *api = GaussianExpoFeed::api();
    if (!api) {
        error = "GaussianExpo is not loaded, or its splat API is another version";
        return nullptr;
    }
    GaussianSplatExport *handle = nullptr;
    uint32_t count = 0;
    if (api->create(sceneId, &handle, &count) != GaussianStatus_Ok) {
        error = api->last_error();
        return nullptr;
    }
    if (count == 0) {
        api->destroy(handle);
        error = "the GaussianExpo scene has no splats";
        return nullptr;
    }
    return std::shared_ptr<GaussianExpoFeed>(new GaussianExpoFeed(api, handle, count));
}

GaussianExpoFeed::GaussianExpoFeed(const GaussianExpoSplatApi *api, GaussianSplatExport *handle, uint32_t splatCount)
    : _api(api), _handle(handle), _splatCount(splatCount) {}

GaussianExpoFeed::~GaussianExpoFeed() {
    _api->destroy(_handle);
}

void GaussianExpoFeed::setPlacement(const GaussianWorldPlacement &placement) {
    {
        std::lock_guard<std::mutex> lock(_placementMutex);
        _placement = placement;
    }
    _placed.store(true);
}

bool GaussianExpoFeed::fill(float *decoded, uint32_t capacity, std::string &error) {
    GaussianWorldPlacement placement;
    {
        std::lock_guard<std::mutex> lock(_placementMutex);
        placement = _placement;
    }
    bool written = false;
    auto *splats = reinterpret_cast<GaussianWorldSplat *>(decoded);
    if (_api->write(_handle, &placement, splats, capacity, &written) != GaussianStatus_Ok) {
        error = _api->last_error();
        return false;
    }
    if (written) {
        // The pass's shader takes log scale; GaussianExpo exports linear.
        for (uint32_t i = 0; i < _splatCount; ++i) {
            for (float &axis : splats[i].scale) axis = std::log(std::max(axis, 1e-7f));
        }
    }
    return written;
}

uint32_t GaussianExpoFeed::expression(float *out, uint32_t capacity, std::string &error) {
    uint32_t count = 0;
    if (_api->expression(_handle, out, capacity, &count) != GaussianStatus_Ok) {
        error = _api->last_error();
        return 0;
    }
    return count;
}

}  // namespace splat
}  // namespace viroexternal
