#include "processing_board.hpp"

#include <array>

namespace pulse_care {

ProcessingBoard::ProcessingBoard(ITransport& transport,
                                 const ProcessingBoardConfig& config)
    : transport_(transport), config_(config) {}

SensorStatus ProcessingBoard::init() {
    if (config_.comm_timeout_us == 0ULL) {
        return SensorStatus::ERR_INVALID_ARG;
    }
    reset();
    initialized_ = true;
    return SensorStatus::OK;
}

void ProcessingBoard::reset() {
    stats_ = ProcessingBoardStats{};
    ecg_buffer_.clear();
    accel_buffer_.clear();
    spo2_buffer_.clear();
    seen_window_mask_ = 0ULL;
    highest_seq_id_ = 0U;
    last_rx_local_time_us_ = 0ULL;
    has_last_rx_local_time_ = false;
    has_seen_seq_ = false;
}

SensorStatus ProcessingBoard::poll(uint64_t now_us, std::size_t& out_processed) {
    out_processed = 0U;
    if (!initialized_) {
        return SensorStatus::ERR_NOT_INITIALIZED;
    }

    std::array<uint8_t, SimulatedTransport::kMaxFrameBytes> rx_buf{};
    while (true) {
        std::size_t rx_len = 0U;
        const SensorStatus rx_status =
            transport_.receive(rx_buf.data(), rx_buf.size(), rx_len);
        if (rx_status == SensorStatus::ERR_BUFFER_EMPTY) {
            break;
        }
        if (rx_status != SensorStatus::OK) {
            return rx_status;
        }
        (void)ingest_frame(rx_buf.data(), rx_len, now_us);
        ++out_processed;
    }

    check_comm_timeout(now_us);
    return SensorStatus::OK;
}

ProcessingBoard::SequenceOutcome ProcessingBoard::evaluate_sequence(
    uint32_t seq_id) {
    if (!has_seen_seq_) {
        has_seen_seq_ = true;
        highest_seq_id_ = seq_id;
        seen_window_mask_ = 1ULL;
        return SequenceOutcome::ACCEPT_NEW;
    }

    if (seq_id == highest_seq_id_) {
        ++stats_.packets_duplicate;
        return SequenceOutcome::DROP_DUPLICATE;
    }

    if (seq_id > highest_seq_id_) {
        const uint32_t gap = seq_id - highest_seq_id_;
        if (gap > 1U) {
            stats_.packets_missing += (gap - 1U);
        }
        if (gap >= 64U) {
            seen_window_mask_ = 1ULL;
        } else {
            seen_window_mask_ = (seen_window_mask_ << gap) | 1ULL;
        }
        highest_seq_id_ = seq_id;
        return SequenceOutcome::ACCEPT_NEW;
    }

    // seq_id < highest_seq_id_: either duplicate or late out-of-order arrival.
    const uint32_t diff = highest_seq_id_ - seq_id;
    if (diff < 64U) {
        const uint64_t bit = 1ULL << diff;
        if ((seen_window_mask_ & bit) != 0ULL) {
            ++stats_.packets_duplicate;
            return SequenceOutcome::DROP_DUPLICATE;
        }
        seen_window_mask_ |= bit;
        ++stats_.packets_out_of_order;
        if (stats_.packets_missing > 0U) {
            --stats_.packets_missing;
        }
        return SequenceOutcome::ACCEPT_OUT_OF_ORDER;
    }

    // Very old packet outside the 64-entry dedup window.
    ++stats_.packets_out_of_order;
    return SequenceOutcome::ACCEPT_OUT_OF_ORDER;
}

SensorStatus ProcessingBoard::ingest_frame(const uint8_t* frame,
                                           std::size_t length,
                                           uint64_t now_us) {
    if (!initialized_) {
        return SensorStatus::ERR_NOT_INITIALIZED;
    }

    ++stats_.packets_received_total;

    TelemetryPacket pkt{};
    const SensorStatus dec_status = decode_telemetry_packet(frame, length, pkt);
    if (dec_status != SensorStatus::OK) {
        ++stats_.packets_corrupted;
        return dec_status;
    }

    if (has_last_rx_local_time_ &&
        now_us > last_rx_local_time_us_ &&
        (now_us - last_rx_local_time_us_) > config_.comm_timeout_us &&
        stats_.comm_link_ok) {
        ++stats_.comm_interruptions;
    }
    last_rx_local_time_us_ = now_us;
    has_last_rx_local_time_ = true;
    stats_.comm_link_ok = true;

    const SequenceOutcome seq_outcome = evaluate_sequence(pkt.sequence_id);
    if (seq_outcome == SequenceOutcome::DROP_DUPLICATE) {
        return SensorStatus::OK;
    }

    if (stats_.has_last_packet &&
        pkt.packet_timestamp_us <= stats_.last_packet_timestamp_us &&
        seq_outcome == SequenceOutcome::ACCEPT_NEW) {
        ++stats_.non_monotonic_packet_timestamps;
    }

    ++stats_.packets_valid;
    stats_.has_last_packet = true;
    stats_.last_sequence_id = pkt.sequence_id;
    if (pkt.packet_timestamp_us > stats_.last_packet_timestamp_us ||
        seq_outcome == SequenceOutcome::ACCEPT_NEW) {
        stats_.last_packet_timestamp_us = pkt.packet_timestamp_us;
    }

    if (pkt.has_ecg) {
        EcgReading ecg = pkt.ecg;
        if (ecg.lead_off) {
            ++stats_.lead_off_samples;
            ecg.valid = false;
        }
        if (!ecg.valid) {
            ++stats_.invalid_ecg_samples;
        }
        (void)ecg_buffer_.push(ecg);
        ++stats_.ecg_stored;
        stats_.ecg_dropped = ecg_buffer_.dropped_count();
    }

    if (pkt.has_accel) {
        AccelReading accel = pkt.accel;
        if (!accel.valid) {
            ++stats_.invalid_accel_samples;
        }
        (void)accel_buffer_.push(accel);
        ++stats_.accel_stored;
        stats_.accel_dropped = accel_buffer_.dropped_count();
    }

    if (pkt.has_spo2) {
        Spo2Reading spo2 = pkt.spo2;
        if (spo2.spo2_percent < 0.0f || spo2.spo2_percent > 100.0f) {
            spo2.valid = false;
        }
        if (spo2.pulse_rate_valid &&
            (spo2.pulse_rate_bpm < 20.0f || spo2.pulse_rate_bpm > 300.0f)) {
            spo2.pulse_rate_valid = false;
        }
        if (!spo2.valid) {
            ++stats_.invalid_spo2_samples;
        }
        (void)spo2_buffer_.push(spo2);
        ++stats_.spo2_stored;
        stats_.spo2_dropped = spo2_buffer_.dropped_count();
    }

    return SensorStatus::OK;
}

void ProcessingBoard::check_comm_timeout(uint64_t now_us) {
    if (!has_last_rx_local_time_) {
        return;
    }
    if (now_us > last_rx_local_time_us_ &&
        (now_us - last_rx_local_time_us_) > config_.comm_timeout_us) {
        if (stats_.comm_link_ok) {
            ++stats_.comm_interruptions;
            stats_.comm_link_ok = false;
        }
    }
}

bool ProcessingBoard::pop_ecg(EcgReading& out) {
    return ecg_buffer_.pop(out);
}

bool ProcessingBoard::pop_accel(AccelReading& out) {
    return accel_buffer_.pop(out);
}

bool ProcessingBoard::pop_spo2(Spo2Reading& out) {
    return spo2_buffer_.pop(out);
}

ProcessingSnapshot ProcessingBoard::latest_snapshot() const {
    ProcessingSnapshot snap{};
    snap.has_ecg = ecg_buffer_.peek_latest(snap.ecg);
    snap.has_accel = accel_buffer_.peek_latest(snap.accel);
    snap.has_spo2 = spo2_buffer_.peek_latest(snap.spo2);
    return snap;
}

bool ProcessingBoard::find_nearest_accel(uint64_t target_timestamp_us,
                                         AccelReading& out) const {
    const std::size_t count = accel_buffer_.size();
    if (count == 0U) {
        return false;
    }

    bool found = false;
    uint64_t best_diff = 0ULL;
    AccelReading best{};

    for (std::size_t i = 0U; i < count; ++i) {
        AccelReading candidate{};
        if (!accel_buffer_.at(i, candidate) || !candidate.valid) {
            continue;
        }
        const uint64_t diff = (candidate.timestamp_us >= target_timestamp_us)
                                  ? (candidate.timestamp_us - target_timestamp_us)
                                  : (target_timestamp_us - candidate.timestamp_us);
        if (!found || diff < best_diff) {
            found = true;
            best_diff = diff;
            best = candidate;
        }
    }

    if (found) {
        out = best;
    }
    return found;
}

}  // namespace pulse_care
