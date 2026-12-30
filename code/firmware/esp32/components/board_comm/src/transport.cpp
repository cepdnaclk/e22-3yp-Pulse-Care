#include "transport.hpp"

#include <cstring>

namespace pulse_care {

SimulatedTransport::SimulatedTransport(const SimulatedTransportConfig& config)
    : config_(config), rng_state_(config.seed == 0U ? 1U : config.seed) {}

SensorStatus SimulatedTransport::init() {
    if (config_.packet_loss_rate < 0.0f || config_.packet_loss_rate > 1.0f ||
        config_.duplicate_rate < 0.0f || config_.duplicate_rate > 1.0f ||
        config_.corruption_rate < 0.0f || config_.corruption_rate > 1.0f) {
        return SensorStatus::ERR_INVALID_ARG;
    }
    reset();
    initialized_ = true;
    return SensorStatus::OK;
}

SensorStatus SimulatedTransport::send(const uint8_t* data, std::size_t length) {
    if (!initialized_) {
        return SensorStatus::ERR_NOT_INITIALIZED;
    }
    if (data == nullptr || length == 0U || length > kMaxFrameBytes) {
        return SensorStatus::ERR_INVALID_ARG;
    }

    ++stats_.tx_frames;

    if (drop_next_) {
        drop_next_ = false;
        ++stats_.dropped_frames;
        return SensorStatus::OK;
    }
    if (config_.packet_loss_rate > 0.0f &&
        next_unit_float() < config_.packet_loss_rate) {
        ++stats_.dropped_frames;
        return SensorStatus::OK;
    }

    std::array<uint8_t, kMaxFrameBytes> scratch{};
    std::memcpy(scratch.data(), data, length);

    bool should_corrupt = corrupt_next_;
    std::size_t corrupt_idx = corrupt_byte_index_;
    corrupt_next_ = false;
    if (!should_corrupt && config_.corruption_rate > 0.0f &&
        next_unit_float() < config_.corruption_rate) {
        should_corrupt = true;
        corrupt_idx = length / 2U;
    }
    if (should_corrupt && corrupt_idx < length) {
        scratch[corrupt_idx] ^= 0xFFU;
        ++stats_.corrupted_frames;
    }

    const uint64_t ready_tick = current_tick_ + config_.delay_ticks;

    if (hold_next_ && !has_held_frame_) {
        hold_next_ = false;
        std::memcpy(held_frame_.bytes.data(), scratch.data(), length);
        held_frame_.length = length;
        held_frame_.ready_tick = ready_tick;
        has_held_frame_ = true;
        return SensorStatus::OK;
    }

    if (!enqueue_frame(scratch.data(), length, ready_tick)) {
        return SensorStatus::ERR_BUFFER_FULL;
    }

    // If a previous frame was held for reordering, emit it immediately after
    // the newer frame so the receiver observes an out-of-order sequence.
    if (has_held_frame_) {
        has_held_frame_ = false;
        (void)enqueue_frame(held_frame_.bytes.data(),
                            held_frame_.length,
                            ready_tick);
    }

    bool should_duplicate = duplicate_next_;
    duplicate_next_ = false;
    if (!should_duplicate && config_.duplicate_rate > 0.0f &&
        next_unit_float() < config_.duplicate_rate) {
        should_duplicate = true;
    }
    if (should_duplicate) {
        if (enqueue_frame(scratch.data(), length, ready_tick)) {
            ++stats_.duplicated_frames;
        }
    }

    return SensorStatus::OK;
}

SensorStatus SimulatedTransport::receive(uint8_t* out_buffer,
                                         std::size_t max_length,
                                         std::size_t& out_length) {
    out_length = 0U;
    if (!initialized_) {
        return SensorStatus::ERR_NOT_INITIALIZED;
    }
    if (out_buffer == nullptr || max_length == 0U) {
        return SensorStatus::ERR_INVALID_ARG;
    }
    if (count_ == 0U) {
        return SensorStatus::ERR_BUFFER_EMPTY;
    }

    const QueuedFrame& front = queue_[tail_];
    if (front.ready_tick > current_tick_) {
        return SensorStatus::ERR_BUFFER_EMPTY;
    }
    if (front.length > max_length) {
        return SensorStatus::ERR_INVALID_ARG;
    }

    std::memcpy(out_buffer, front.bytes.data(), front.length);
    out_length = front.length;
    tail_ = (tail_ + 1U) % kQueueCapacity;
    --count_;
    ++stats_.rx_frames;
    return SensorStatus::OK;
}

void SimulatedTransport::reset() {
    head_ = 0U;
    tail_ = 0U;
    count_ = 0U;
    has_held_frame_ = false;
    hold_next_ = false;
    drop_next_ = false;
    duplicate_next_ = false;
    corrupt_next_ = false;
    current_tick_ = 0ULL;
    rng_state_ = (config_.seed == 0U) ? 1U : config_.seed;
    stats_ = SimulatedTransportStats{};
}

void SimulatedTransport::tick() {
    ++current_tick_;
}

void SimulatedTransport::drop_next() {
    drop_next_ = true;
}

void SimulatedTransport::duplicate_next() {
    duplicate_next_ = true;
}

void SimulatedTransport::corrupt_next(std::size_t byte_index) {
    corrupt_next_ = true;
    corrupt_byte_index_ = byte_index;
}

void SimulatedTransport::hold_next_for_reorder() {
    hold_next_ = true;
}

void SimulatedTransport::flush_held() {
    if (has_held_frame_) {
        has_held_frame_ = false;
        (void)enqueue_frame(held_frame_.bytes.data(),
                            held_frame_.length,
                            current_tick_);
    }
}

float SimulatedTransport::next_unit_float() {
    rng_state_ = (1664525U * rng_state_) + 1013904223U;
    return static_cast<float>(rng_state_ >> 8) / 16777216.0f;
}

bool SimulatedTransport::enqueue_frame(const uint8_t* data,
                                       std::size_t length,
                                       uint64_t ready_tick) {
    if (count_ == kQueueCapacity) {
        ++stats_.queue_overflows;
        return false;
    }
    QueuedFrame& slot = queue_[head_];
    std::memcpy(slot.bytes.data(), data, length);
    slot.length = length;
    slot.ready_tick = ready_tick;
    head_ = (head_ + 1U) % kQueueCapacity;
    ++count_;
    return true;
}

}  // namespace pulse_care
