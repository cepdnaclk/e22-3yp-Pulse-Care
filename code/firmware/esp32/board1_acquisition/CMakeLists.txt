# Pulse Care - ESP32 Board 1 (Sensor Acquisition & Transmit)
# Future standalone ESP-IDF build root for ESP32 DevKit V1.
# Build when ESP-IDF is installed:
#   idf.py set-target esp32
#   idf.py build

cmake_minimum_required(VERSION 3.16)

set(EXTRA_COMPONENT_DIRS "${CMAKE_CURRENT_SOURCE_DIR}/../components")

include($ENV{IDF_PATH}/tools/cmake/project.cmake)
project(pulse_care_board1_acquisition)
