#ifndef PULSE_CARE_TRANSPORT_HPP
#define PULSE_CARE_TRANSPORT_HPP

#include <array>
#include <cstddef>
#include <cstdint>

#include "packet_protocol.hpp"
#include "sensor_types.hpp"

namespace pulse_care {

/**
 * @brief Abstract board-to-board frame transport interface.
 *
 * Keeps Board 1 and Board 2 decoupled from the physical link so UART,
 * ESP-NOW, or another link can be implemented later without altering
 * acquisition, packet framing, or processing-board logic.
 */
class ITransport {
public:
    virtual ~ITransport() = default;
    virtual SensorStatus init() = 0;
    virtual SensorStatus send(const uint8_t* data, std::size_t length) = 0;
    virtual SensorStatus receive(uint8_t* out_buffer,
                                 std::size_t max_length,
                                 std::size_t& out_length) = 0;
    virtual void reset() = 0;
    virtual const char* name() const = 0;
    virtual bool is_simulated() const = 0;
};

/**
 * @brief Fault-injection parameters for hardware-free link testing.
 */
struct SimulatedTransportConfig {
    float packet_loss_rate = 0.0f;
    float duplicate_rate = 0.0f;
    float corruption_rate = 0.0f;
    uint32_t delay_ticks = 0U;
    uint32_t seed = 303U;
};

/**
 * @brief Statistics observed by the simulated transport link.
 */
struct SimulatedTransportStats {
    uint32_t tx_frames = 0U;
    uint32_t rx_frames = 0U;
    uint32_t dropped_frames = 0U;
    uint32_t duplicated_frames = 0U;
    uint32_t corrupted_frames = 0U;
    uint32_t queue_overflows = 0U;
};

/**
 * @brief In-memory statically allocated transport with deterministic fault
 *        injection for hardware-free two-board testing.
 */
class SimulatedTransport : public ITransport {
public:
    static constexpr std::size_t kQueueCapacity = 64U;
    static constexpr std::size_t kMaxFrameBytes = 128U;

    explicit SimulatedTransport(
        const SimulatedTransportConfig& config = SimulatedTransportConfig{});

    SensorStatus init() override;
    SensorStatus send(const uint8_t* data, std::size_t length) override;
    SensorStatus receive(uint8_t* out_buffer,
                         std::size_t max_length,
                         std::size_t& out_length) override;
    void reset() override;
    const char* name() const override { return "SimulatedTransport (in-memory)"; }
    bool is_simulated() const override { return true; }

    /**
     * @brief Advance simulated link clock by one tick (releases delayed frames).
     */
    void tick();

    /**
     * @brief Deterministic single-shot fault hooks for unit tests.
     */
    void drop_next();
    void duplicate_next();
    void corrupt_next(std::size_t byte_index = 26U);
    void hold_next_for_reorder();
    void flush_held();

    std::size_t pending_count() const { return count_; }
    SimulatedTransportStats stats() const { return stats_; }

private:
    struct QueuedFrame {
        std::array<uint8_t, kMaxFrameBytes> bytes{};
        std::size_t length = 0U;
        uint64_t ready_tick = 0ULL;
    };

    float next_unit_float();
    bool enqueue_frame(const uint8_t* data,
                       std::size_t length,
                       uint64_t ready_tick);

    SimulatedTransportConfig config_{};
    SimulatedTransportStats stats_{};
    std::array<QueuedFrame, kQueueCapacity> queue_{};
    std::size_t head_ = 0U;
    std::size_t tail_ = 0U;
    std::size_t count_ = 0U;
    QueuedFrame held_frame_{};
    bool has_held_frame_ = false;
    bool hold_next_ = false;
    bool drop_next_ = false;
    bool duplicate_next_ = false;
    bool corrupt_next_ = false;
    std::size_t corrupt_byte_index_ = 26U;
    uint64_t current_tick_ = 0ULL;
    uint32_t rng_state_ = 303U;
    bool initialized_ = false;
};

}  // namespace pulse_care

#endif  // PULSE_CARE_TRANSPORT_HPP
