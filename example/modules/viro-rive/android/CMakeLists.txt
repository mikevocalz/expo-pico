cmake_minimum_required(VERSION 3.22.1)
project(ViroRive LANGUAGES C CXX)

add_library(ViroRive SHARED src/main/cpp/ViroRive.cpp)
target_compile_features(ViroRive PUBLIC cxx_std_20)

include(${CMAKE_CURRENT_SOURCE_DIR}/../nitrogen/generated/android/ViroRive+autolinking.cmake)

find_library(LOG_LIB log)
target_link_libraries(ViroRive ${LOG_LIB} android)
