#ifndef PULSE_CARE_PROCESSING_BOARD_HPP
#define PULSE_CARE_PROCESSING_BOARD_HPP

#include <cstddef>
#include <cstdint>

#include "packet_protocol.hpp"
#include "sample_buffer.hpp"
#include "sensor_types.hpp"
#include "transport.hpp"

namespace pulse_care {

/**
 * @brief Configuration for ESP32 Board 2 (reception & processing foundation).
 */
struct ProcessingBoardConfig {
    uint64_t comm_timeout_us = 200000ULL;  // 200 ms without packets -> interrupted
};

/**
 * @brief Communication & data integrity statistics reported by Board 2.
 */
struct ProcessingBoardStats {
    uint32_t packets_received_total = 0U;
    uint32_t packets_valid = 0U;
    uint32_t packets_corrupted = 0U;
    uint32_t packets_missing = 0U;
    uint32_t packets_duplicate = 0U;
    uint32_t packets_out_of_order = 0U;
    uint32_t non_monotonic_packet_timestamps = 0U;
    uint32_t invalid_ecg_samples = 0U;
    uint32_t invalid_accel_samples = 0U;
    uint32_t invalid_spo2_samples = 0U;
    uint32_t lead_off_samples = 0U;
    uint32_t ecg_stored = 0U;
    uint32_t accel_stored = 0U;
    uint32_t spo2_stored = 0U;
    uint32_t ecg_dropped = 0U;
    uint32_t accel_dropped = 0U;
    uint32_t spo2_dropped = 0U;
    uint32_t comm_interruptions = 0U;
    bool comm_link_ok = true;
    bool has_last_packet = false;
    uint32_t last_sequence_id = 0U;
    uint64_t last_packet_timestamp_us = 0ULL;
};

/**
 * @brief Aligned snapshot exposing latest ECG, nearest/latest motion, and
 *        latest SpO2 data to future LMS, SQA, R-peak, and CNN modules.
 */
struct ProcessingSnapshot {
    bool has_ecg = false;
    EcgReading ecg{};
    bool has_accel = false;
    AccelReading accel{};
    bool has_spo2 = false;
    Spo2Reading spo2{};
};

/**
 * @brief ESP32 Board 2 foundation: receives frames over ITransport, validates
 *        integrity, checks sequence numbers & timestamps, detects communication
 *        interruptions, and stores independent multi-rate streams for future
 *        LMS, SQA, R-peak, beat segmentation, 1D CNN, and SpO2 monitoring.
 *
 * NOTE: LMS adaptive filtering and 1D CNN inference are intentionally NOT
 *       implemented here yet (deferred to later stages).
 */
class ProcessingBoard {
public:
    static constexpr std::size_t kEcgBufferCapacity = 512U;
    static constexpr std::size_t kAccelBufferCapacity = 256U;
    static constexpr std::size_t kSpo2BufferCapacity = 64U;

    explicit ProcessingBoard(
        ITransport& transport,
        const ProcessingBoardConfig& config = ProcessingBoardConfig{});

    SensorStatus init();
    void reset();

    /**
     * @brief Poll transport for available frames and process all ready packets.
     * @param now_us Current local monotonic timestamp (µs) for timeout checks.
     * @param out_processed Number of frames read and processed in this call.
     */
    SensorStatus poll(uint64_t now_us, std::size_t& out_processed);

    /**
     * @brief Directly ingest a raw serialized frame (useful for unit tests).
     */
    SensorStatus ingest_frame(const uint8_t* frame,
                              std::size_t length,
                              uint64_t now_us);

    /**
     * @brief Update communication timeout state using current monotonic time.
     */
    void check_comm_timeout(uint64_t now_us);

    /**
     * @brief Pop oldest reading from each independent per-sensor buffer.
     */
    bool pop_ecg(EcgReading& out);
    bool pop_accel(AccelReading& out);
    bool pop_spo2(Spo2Reading& out);

    /**
     * @brief Read latest reconstructed snapshot without consuming buffers.
     */
    ProcessingSnapshot latest_snapshot() const;

    /**
     * @brief Find the buffered accelerometer sample closest in timestamp to
     *        target_timestamp_us (foundation for future LMS synchronization).
     */
    bool find_nearest_accel(uint64_t target_timestamp_us,
                            AccelReading& out) const;

    std::size_t ecg_buffered_count() const { return ecg_buffer_.size(); }
    std::size_t accel_buffered_count() const { return accel_buffer_.size(); }
    std::size_t spo2_buffered_count() const { return spo2_buffer_.size(); }
    bool is_initialized() const { return initialized_; }
    ProcessingBoardStats stats() const { return stats_; }

private:
    enum class SequenceOutcome : uint8_t {
        ACCEPT_NEW = 0,
        ACCEPT_OUT_OF_ORDER,
        DROP_DUPLICATE
    };

    SequenceOutcome evaluate_sequence(uint32_t seq_id);

    ITransport& transport_;
    ProcessingBoardConfig config_{};
    ProcessingBoardStats stats_{};

    RingBuffer<EcgReading, kEcgBufferCapacity> ecg_buffer_{};
    RingBuffer<AccelReading, kAccelBufferCapacity> accel_buffer_{};
    RingBuffer<Spo2Reading, kSpo2BufferCapacity> spo2_buffer_{};

    uint64_t seen_window_mask_ = 0ULL;
    uint32_t highest_seq_id_ = 0U;
    uint64_t last_rx_local_time_us_ = 0ULL;
    bool has_last_rx_local_time_ = false;
    bool has_seen_seq_ = false;
    bool initialized_ = false;
};

}  // namespace pulse_care

#endif  // PULSE_CARE_PROCESSING_BOARD_HPP
