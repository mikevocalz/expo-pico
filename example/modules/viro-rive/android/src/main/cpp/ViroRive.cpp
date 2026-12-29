#include <fbjni/fbjni.h>
#include <jni.h>

#include <ViroRive/private/ViroRiveOnLoad.hpp>

// Nitrogen generates registerAllNatives() and leaves the call to the library.
extern "C" JNIEXPORT jint JNICALL JNI_OnLoad(JavaVM* vm, void*) {
  return facebook::jni::initialize(vm, [] { margelo::nitro::expopico::virorive::registerAllNatives(); });
}
