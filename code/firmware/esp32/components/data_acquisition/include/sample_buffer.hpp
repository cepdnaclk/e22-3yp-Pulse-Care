#ifndef PULSE_CARE_SAMPLE_BUFFER_HPP
#define PULSE_CARE_SAMPLE_BUFFER_HPP

#include <array>
#include <cstddef>
#include <cstdint>

#include "sensor_types.hpp"

namespace pulse_care {

/**
 * @brief Fixed-capacity statically allocated ring buffer for SensorSample items.
 *
 * Avoids dynamic heap allocation so it is predictable and safe on ESP32.
 * When full, pushing overwrites the oldest sample and increments dropped_count().
 */
template <std::size_t Capacity>
class SampleRingBuffer {
    static_assert(Capacity > 0, "SampleRingBuffer capacity must be > 0");

public:
    SampleRingBuffer() = default;

    /**
     * @brief Push a sample into the buffer.
     * @return true if stored without overwriting, false if oldest sample was dropped.
     */
    bool push(const SensorSample& sample) {
        bool overwrote = false;
        if (count_ == Capacity) {
            tail_ = (tail_ + 1U) % Capacity;
            --count_;
            ++dropped_count_;
            overwrote = true;
        }
        buffer_[head_] = sample;
        head_ = (head_ + 1U) % Capacity;
        ++count_;
        return !overwrote;
    }

    /**
     * @brief Pop the oldest sample from the buffer.
     * @return true if a sample was popped, false if the buffer was empty.
     */
    bool pop(SensorSample& out) {
        if (count_ == 0U) {
            return false;
        }
        out = buffer_[tail_];
        tail_ = (tail_ + 1U) % Capacity;
        --count_;
        return true;
    }

    /**
     * @brief Peek at the oldest sample without removing it.
     */
    bool peek(SensorSample& out) const {
        if (count_ == 0U) {
            return false;
        }
        out = buffer_[tail_];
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
    std::array<SensorSample, Capacity> buffer_{};
    std::size_t head_ = 0U;
    std::size_t tail_ = 0U;
    std::size_t count_ = 0U;
    uint32_t dropped_count_ = 0U;
};

}  // namespace pulse_care

#endif  // PULSE_CARE_SAMPLE_BUFFER_HPP
