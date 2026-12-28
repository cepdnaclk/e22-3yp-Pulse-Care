# Pulse Care ESP32 Firmware - Top-level ESP-IDF CMake configuration
# Target: ESP32 DevKit V1 (idf.py set-target esp32)

cmake_minimum_required(VERSION 3.16)

set(EXTRA_COMPONENT_DIRS "${CMAKE_CURRENT_SOURCE_DIR}/components")

include($ENV{IDF_PATH}/tools/cmake/project.cmake)
project(pulse_care_esp32)
