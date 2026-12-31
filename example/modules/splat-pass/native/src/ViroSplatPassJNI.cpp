// ViroSplatPassJNI.cpp
//
// JNI symbols for `com.viromedia.bridge.module.ViroSplatPassModule`.
// These ship in `libsplat_pass.so`. The Java module loads the lib on
// class-init; if the lib is absent in the build, the module reports
// `isAvailable() == false` and never reaches into this TU.
//
// The choreographer reference passed in `nativeAttach` is a virocore
// `PersistentRef<VROChoreographer> *` opaque handle; we unwrap it via
// the same template type — that requires virocore's `PersistentRef.h`
// on the include path.

#include <jni.h>

#include <memory>
#include <string>

#include "PersistentRef.h"        // virocore
#include "VROChoreographer.h"     // virocore
#include "ViroSplatPassRegistry.h"
#include "VROSplatRenderPass.h"
#include "SpzReader.h"
#include "GaussianExpoFeed.h"
#include "VROImageUtil.h"         // virocore
#include "VRORenderContext.h"     // virocore
#include "VROPlatformUtil.h"      // virocore
#include "VROTexture.h"           // virocore

#include <vector>
#include <algorithm>
#include <cmath>

namespace {

std::shared_ptr<VROChoreographer> choreoFromJlong(jlong ref) {
    if (ref == 0) return nullptr;
    auto *persisted = reinterpret_cast<PersistentRef<VROChoreographer> *>(ref);
    return persisted->get();
}

std::string jstringToStd(JNIEnv *env, jstring js) {
    if (!js) return {};
    const char *cstr = env->GetStringUTFChars(js, nullptr);
    std::string out = cstr ? std::string(cstr) : std::string{};
    if (cstr) env->ReleaseStringUTFChars(js, cstr);
    return out;
}

viroexternal::splat::SplatSourceFormat parseFormat(const std::string &s) {
    using F = viroexternal::splat::SplatSourceFormat;
    if (s == "spz")    return F::SPZ;
    if (s == "splat")  return F::Splat;
    if (s == "ply")    return F::Ply;
    if (s == "ksplat") return F::KSplat;
    return F::SPZ;
}

// Viro keeps its blank placeholder textures in thread_locals and creates
// them on the thread that builds the renderer. OpenXR draws on a separate
// thread, where they stay null, and any texture still uploading (a large 360
// background) then binds a null placeholder and crashes the render thread.
// Queue their creation on the render thread, ahead of anything added after
// this pass, so that thread has them before it draws such a texture.
// Android's initBlankTexture reads nothing from the context it is given.
void ensureRenderThreadPlaceholders() {
    VROPlatformDispatchAsyncRenderer([] {
        if (!getBlankTexture(VROTextureType::Texture2D)) {
            const VRORenderContext unused(nullptr);
            initBlankTexture(unused);
        }
    });
}

}  // namespace

extern "C" {

JNIEXPORT jstring JNICALL
Java_com_viromedia_bridge_module_ViroSplatPassModule_nativeAttach(
        JNIEnv *env, jclass, jlong choreographerRef,
        jstring jUri, jstring jFormat,
        jint maxSplats, jint priority, jboolean has4D,
        jbyteArray jSpzBytes) {
    auto choreo = choreoFromJlong(choreographerRef);
    if (!choreo) {
        env->ThrowNew(env->FindClass("java/lang/IllegalStateException"),
                      "ViroSplatPass: null choreographer ref");
        return nullptr;
    }
    ensureRenderThreadPlaceholders();
    viroexternal::splat::SplatPassConfig cfg{};
    cfg.uri          = jstringToStd(env, jUri);
    cfg.format       = parseFormat(jstringToStd(env, jFormat));
    cfg.maxSplats    = static_cast<uint32_t>(maxSplats);
    cfg.priority     = static_cast<int32_t>(priority);
    cfg.has4D        = has4D == JNI_TRUE;

    auto result = viroexternal::splat::ViroSplatPassRegistry::shared().attach(choreo, cfg);

    // Decode + stage the SPZ bytes if Java handed us any.
    if (jSpzBytes != nullptr) {
        const jsize len = env->GetArrayLength(jSpzBytes);
        if (len > 0) {
            jbyte *raw = env->GetByteArrayElements(jSpzBytes, nullptr);
            if (raw) {
                auto bytes = reinterpret_cast<const uint8_t *>(raw);
                auto hdr = viroexternal::splat::readSpzHeader(bytes, static_cast<size_t>(len));
                if (hdr.error == viroexternal::splat::SpzError::Ok) {
                    // Clamp staged splat count to the registered cap so the
                    // SSBO ring doesn't overflow and the raster doesn't
                    // saturate the GPU.
                    const uint32_t splatCap = cfg.maxSplats;
                    const uint32_t totalN = hdr.header.numPoints;
                    const uint32_t splatN = totalN < splatCap ? totalN : splatCap;

                    // Spatial sampling: pick every Nth splat across the
                    // file so the cap covers the whole scene rather than
                    // the front-of-array chunk. stride = ceil(totalN/splatN).
                    const uint32_t stride =
                        totalN > splatN ? (totalN + splatN - 1) / splatN : 1u;

                    // Decode ALL splats once into a temporary float
                    // buffer; then copy every Nth record into the staged
                    // buffer. The whole-file decode is ~60 MB for the
                    // 932k raccoon scan — one-time cost at registration.
                    std::vector<float> fullDecoded(
                        static_cast<size_t>(totalN) * 16);
                    viroexternal::splat::decodeSpzBody(
                        hdr.header,
                        bytes + hdr.bodyOffset,
                        static_cast<size_t>(len) - hdr.bodyOffset,
                        fullDecoded.data());

                    auto staged = std::make_shared<std::vector<uint8_t>>(
                        static_cast<size_t>(splatN) *
                        viroexternal::splat::DECODED_SPLAT_BYTES);
                    auto *outFloats = reinterpret_cast<float *>(staged->data());
                    uint32_t written = 0;
                    for (uint32_t srcIdx = 0;
                         srcIdx < totalN && written < splatN;
                         srcIdx += stride) {
                        std::memcpy(outFloats + written * 16,
                                    fullDecoded.data() + srcIdx * 16,
                                    16 * sizeof(float));
                        ++written;
                    }
                    result.pass->stagePendingSource(
                        staged, static_cast<int>(written));
                }
                env->ReleaseByteArrayElements(jSpzBytes, raw, JNI_ABORT);
            }
        }
    }
    return env->NewStringUTF(result.id.c_str());
}

JNIEXPORT void JNICALL
Java_com_viromedia_bridge_module_ViroSplatPassModule_nativeDetach(
        JNIEnv *env, jclass, jstring jId) {
    viroexternal::splat::ViroSplatPassRegistry::shared().detach(jstringToStd(env, jId));
}

JNIEXPORT jint JNICALL
Java_com_viromedia_bridge_module_ViroSplatPassModule_nativeSplatCount(
        JNIEnv *env, jclass, jstring jId) {
    auto pass = viroexternal::splat::ViroSplatPassRegistry::shared().find(jstringToStd(env, jId));
    return pass ? static_cast<jint>(pass->splatCount()) : 0;
}

JNIEXPORT jdouble JNICALL
Java_com_viromedia_bridge_module_ViroSplatPassModule_nativeLastFrameMs(
        JNIEnv *env, jclass, jstring jId) {
    auto pass = viroexternal::splat::ViroSplatPassRegistry::shared().find(jstringToStd(env, jId));
    return pass ? pass->lastFrameMs() : 0.0;
}

JNIEXPORT jint JNICALL
Java_com_viromedia_bridge_module_ViroSplatPassModule_nativeDroppedFrames(
        JNIEnv *env, jclass, jstring jId) {
    auto pass = viroexternal::splat::ViroSplatPassRegistry::shared().find(jstringToStd(env, jId));
    return pass ? static_cast<jint>(pass->droppedFrames()) : 0;
}

// SPD1 deform-basis blob for a registered pass (fetched by Java over
// the same URI path as the splat source). Copied into a pending slot;
// the render thread parses + uploads it once the source is staged.
JNIEXPORT void JNICALL
Java_com_viromedia_bridge_module_ViroSplatPassModule_nativeBindBasis(
        JNIEnv *env, jclass, jstring jId, jbyteArray jBytes) {
    auto pass = viroexternal::splat::ViroSplatPassRegistry::shared().find(jstringToStd(env, jId));
    if (!pass || !jBytes) return;
    const jsize len = env->GetArrayLength(jBytes);
    if (len <= 0) return;
    jbyte *raw = env->GetByteArrayElements(jBytes, nullptr);
    if (!raw) return;
    auto bytes = std::make_shared<std::vector<uint8_t>>(
        reinterpret_cast<const uint8_t *>(raw),
        reinterpret_cast<const uint8_t *>(raw) + len);
    env->ReleaseByteArrayElements(jBytes, raw, JNI_ABORT);
    pass->setBasis(std::move(bytes));
}

// One frame of expression coefficients (≤256 floats, rig-order). Called
// per frame from JS while the persona speaks — memcpy only, the render
// thread owns the SSBO upload.
JNIEXPORT void JNICALL
Java_com_viromedia_bridge_module_ViroSplatPassModule_nativeSetExpression(
        JNIEnv *env, jclass, jstring jId, jfloatArray jCoeffs) {
    auto pass = viroexternal::splat::ViroSplatPassRegistry::shared().find(jstringToStd(env, jId));
    if (!pass || !jCoeffs) return;
    jsize n = env->GetArrayLength(jCoeffs);
    if (n <= 0) return;
    float buf[viroexternal::splat::VROSplatRenderPass::kMaxExpressionChannels];
    n = std::min<jsize>(n, viroexternal::splat::VROSplatRenderPass::kMaxExpressionChannels);
    env->GetFloatArrayRegion(jCoeffs, 0, n, buf);
    pass->setExpression(buf, static_cast<size_t>(n));
}

namespace {
void throwState(JNIEnv *env, const std::string &message) {
    env->ThrowNew(env->FindClass("java/lang/IllegalStateException"), message.c_str());
}
}  // namespace

// Whether GaussianExpo is loaded in this process with a splat API this pass speaks.
JNIEXPORT jboolean JNICALL
Java_com_viromedia_bridge_module_ViroSplatPassModule_nativeGaussianAvailable(JNIEnv *, jclass) {
    return viroexternal::splat::GaussianExpoFeed::api() ? JNI_TRUE : JNI_FALSE;
}

// A pass drawn from a GaussianExpo scene instead of a file: every frame it
// takes the scene's posed splats, which GaussianExpo's driver moves.
JNIEXPORT jstring JNICALL
Java_com_viromedia_bridge_module_ViroSplatPassModule_nativeAttachGaussian(
        JNIEnv *env, jclass, jlong choreographerRef, jint sceneId, jint priority, jint reserveSplats) {
    auto choreo = choreoFromJlong(choreographerRef);
    if (!choreo) {
        throwState(env, "ViroSplatPass: null choreographer ref");
        return nullptr;
    }
    ensureRenderThreadPlaceholders();
    std::string error;
    auto feed = viroexternal::splat::GaussianExpoFeed::open(static_cast<uint32_t>(sceneId), error);
    if (!feed) {
        throwState(env, "ViroSplatPass: " + error);
        return nullptr;
    }
    viroexternal::splat::SplatPassConfig cfg{};
    // Room past the head for splats added later (the persona's hands).
    cfg.maxSplats = static_cast<GLsizei>(feed->splatCount()) + std::max<jint>(0, reserveSplats);
    cfg.priority  = static_cast<int32_t>(priority);
    auto result = viroexternal::splat::ViroSplatPassRegistry::shared().attach(choreo, cfg);
    result.pass->setFeed(std::move(feed), viroexternal::splat::VROSplatRenderPass::FeedMode::Splats);
    return env->NewStringUTF(result.id.c_str());
}

// Queues Viro's render-thread placeholder textures; see
// ensureRenderThreadPlaceholders. Called when an XR scene mounts, before it
// adds a large texture.
JNIEXPORT void JNICALL
Java_com_viromedia_bridge_module_ViroSplatPassModule_nativePrepareRenderThread(JNIEnv *, jclass) {
    ensureRenderThreadPlaceholders();
}

// Binds a hand rig (hand-rig.bin) to a GaussianExpo-fed pass. Returns null,
// or why it was refused.
JNIEXPORT jstring JNICALL
Java_com_viromedia_bridge_module_ViroSplatPassModule_nativeBindHands(
        JNIEnv *env, jclass, jstring jId, jbyteArray jBytes) {
    auto pass = viroexternal::splat::ViroSplatPassRegistry::shared().find(jstringToStd(env, jId));
    if (!pass) return env->NewStringUTF("no such pass");
    if (!jBytes) return env->NewStringUTF("no hand rig bytes");
    const jsize len = env->GetArrayLength(jBytes);
    std::vector<uint8_t> bytes(static_cast<size_t>(len));
    env->GetByteArrayRegion(jBytes, 0, len, reinterpret_cast<jbyte *>(bytes.data()));
    std::string error;
    auto hands = viroexternal::splat::SkinnedHands::parse(bytes.data(), bytes.size(), error);
    if (!hands) return env->NewStringUTF(error.c_str());
    if (!pass->setHands(std::move(hands))) {
        return env->NewStringUTF("the pass has no splat feed or too little reserved room for the hands");
    }
    return nullptr;
}

// Poses a pass's hands: SkinnedHands::kPoseFloats values. Returns false when
// the pass has no hands or the pose is the wrong size.
JNIEXPORT jboolean JNICALL
Java_com_viromedia_bridge_module_ViroSplatPassModule_nativeSetHandPose(
        JNIEnv *env, jclass, jstring jId, jfloatArray jPose) {
    auto pass = viroexternal::splat::ViroSplatPassRegistry::shared().find(jstringToStd(env, jId));
    if (!pass || !jPose) return JNI_FALSE;
    auto hands = pass->hands();
    if (!hands || env->GetArrayLength(jPose) != viroexternal::splat::SkinnedHands::kPoseFloats) return JNI_FALSE;
    float pose[viroexternal::splat::SkinnedHands::kPoseFloats];
    env->GetFloatArrayRegion(jPose, 0, viroexternal::splat::SkinnedHands::kPoseFloats, pose);
    for (float v : pose) {
        if (!std::isfinite(v)) return JNI_FALSE;
    }
    hands->setPose(pose);
    return JNI_TRUE;
}

// Drives a file-sourced pass's SPD1 deform from a GaussianExpo scene's
// solved expression weights, every frame, with no JavaScript in the loop.
JNIEXPORT void JNICALL
Java_com_viromedia_bridge_module_ViroSplatPassModule_nativeFeedExpression(
        JNIEnv *env, jclass, jstring jId, jint sceneId) {
    auto pass = viroexternal::splat::ViroSplatPassRegistry::shared().find(jstringToStd(env, jId));
    if (!pass) {
        throwState(env, "ViroSplatPass: no pass " + jstringToStd(env, jId));
        return;
    }
    std::string error;
    auto feed = viroexternal::splat::GaussianExpoFeed::open(static_cast<uint32_t>(sceneId), error);
    if (!feed) {
        throwState(env, "ViroSplatPass: " + error);
        return;
    }
    pass->setFeed(std::move(feed), viroexternal::splat::VROSplatRenderPass::FeedMode::Expression);
}

// Places a GaussianExpo-fed pass in the world: position xyz, rotation
// quaternion xyzw, uniform scale. Returns false when the pass has no feed.
JNIEXPORT jboolean JNICALL
Java_com_viromedia_bridge_module_ViroSplatPassModule_nativeSetPlacement(
        JNIEnv *env, jclass, jstring jId, jfloatArray jPlacement) {
    auto pass = viroexternal::splat::ViroSplatPassRegistry::shared().find(jstringToStd(env, jId));
    auto feed = pass ? pass->feed() : nullptr;
    if (!feed || !jPlacement || env->GetArrayLength(jPlacement) != 8) return JNI_FALSE;
    float v[8];
    env->GetFloatArrayRegion(jPlacement, 0, 8, v);
    feed->setPlacement(GaussianWorldPlacement{{v[0], v[1], v[2]}, v[7], {v[3], v[4], v[5], v[6]}});
    return JNI_TRUE;
}

// True once a worker-sorted draw order is resident on the GPU — the
// pass's first correctly-ordered frame. JS polls this to drop the
// loader at the exact moment the persona appears (never unsorted).
JNIEXPORT jboolean JNICALL
Java_com_viromedia_bridge_module_ViroSplatPassModule_nativeIsSorted(
        JNIEnv *env, jclass, jstring jId) {
    auto pass = viroexternal::splat::ViroSplatPassRegistry::shared().find(jstringToStd(env, jId));
    return pass && pass->isSortedDrawn() ? JNI_TRUE : JNI_FALSE;
}

JNIEXPORT jstring JNICALL
Java_com_viromedia_bridge_module_ViroSplatPassModule_nativeDeviceProfile(
        JNIEnv *env, jclass) {
    return env->NewStringUTF(
        viroexternal::splat::VROSplatRenderPass::detectedDeviceProfileId());
}

JNIEXPORT jint JNICALL
Java_com_viromedia_bridge_module_ViroSplatPassModule_nativeMaxSplats(
        JNIEnv *env, jclass) {
    return 1500000;
}

JNIEXPORT jint JNICALL
Java_com_viromedia_bridge_module_ViroSplatPassModule_nativeSortWorkgroupSize(
        JNIEnv *env, jclass) {
    return 64;
}

JNIEXPORT jint JNICALL
Java_com_viromedia_bridge_module_ViroSplatPassModule_nativeExpectedFps(
        JNIEnv *env, jclass) {
    return 90;
}

}  // extern "C"
