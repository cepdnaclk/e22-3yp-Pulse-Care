#ifndef PULSE_CARE_SAMPLE_BUFFER_HPP
#define PULSE_CARE_SAMPLE_BUFFER_HPP

#include <array>
#include <cstddef>
#include <cstdint>

#include "sensor_types.hpp"

namespace pulse_care {

/**
 * @brief Fixed-capacity statically allocated ring buffer for any trivially
 *        copyable sample type (ECG, accelerometer, SpO2, or combined samples).
 *
 * Avoids dynamic heap allocation so it is predictable and safe on ESP32.
 * When full, pushing overwrites the oldest item and increments dropped_count().
 */
template <typename T, std::size_t Capacity>
class RingBuffer {
    static_assert(Capacity > 0, "RingBuffer capacity must be > 0");

public:
    RingBuffer() = default;

    /**
     * @brief Push an item into the buffer.
     * @return true if stored without overwriting, false if oldest item was dropped.
     */
    bool push(const T& item) {
        bool overwrote = false;
        if (count_ == Capacity) {
            tail_ = (tail_ + 1U) % Capacity;
            --count_;
            ++dropped_count_;
            overwrote = true;
        }
        buffer_[head_] = item;
        head_ = (head_ + 1U) % Capacity;
        ++count_;
        return !overwrote;
    }

    /**
     * @brief Pop the oldest item from the buffer.
     * @return true if an item was popped, false if the buffer was empty.
     */
    bool pop(T& out) {
        if (count_ == 0U) {
            return false;
        }
        out = buffer_[tail_];
        tail_ = (tail_ + 1U) % Capacity;
        --count_;
        return true;
    }

    /**
     * @brief Peek at the oldest item without removing it.
     */
    bool peek(T& out) const {
        if (count_ == 0U) {
            return false;
        }
        out = buffer_[tail_];
        return true;
    }

    /**
     * @brief Peek at the item at logical index (0 = oldest, size()-1 = newest).
     */
    bool at(std::size_t index, T& out) const {
        if (index >= count_) {
            return false;
        }
        out = buffer_[(tail_ + index) % Capacity];
        return true;
    }

    /**
     * @brief Peek at the newest pushed item without removing it.
     */
    bool peek_latest(T& out) const {
        if (count_ == 0U) {
            return false;
        }
        const std::size_t latest_idx = (head_ + Capacity - 1U) % Capacity;
        out = buffer_[latest_idx];
        return true;
    }

    void clear() {
        head_ = 0U;
        tail_ = 0U;
        count_ = 0U;
        dropped_count_ = 0U;
    }

    std::size_t size() const { return count_; }
    constexpr std::size_t capacity() const { return Capacity; }
    bool empty() const { return count_ == 0U; }
    bool full() const { return count_ == Capacity; }
    uint32_t dropped_count() const { return dropped_count_; }

private:
    std::array<T, Capacity> buffer_{};
    std::size_t head_ = 0U;
    std::size_t tail_ = 0U;
    std::size_t count_ = 0U;
    uint32_t dropped_count_ = 0U;
};

/**
 * @brief Stage 1 compatibility alias for combined SensorSample ring buffer.
 */
template <std::size_t Capacity>
using SampleRingBuffer = RingBuffer<SensorSample, Capacity>;

}  // namespace pulse_care

#endif  // PULSE_CARE_SAMPLE_BUFFER_HPP
