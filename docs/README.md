---
layout: home
permalink: index.html
repository-name: e22-3yp-Pulse-Care
title: Movement-Aware Intelligent ECG Monitoring System
---

# Movement-Aware Intelligent ECG Monitoring System

## Project Title

**Movement-Aware Intelligent ECG Monitoring System**

## Team

  ------------------------------------------------------------------------
  Name                    E-Number                Email
  ----------------------- ----------------------- ------------------------
  K.A.D. Geethma          E/22/180                <e22180@eng.pdn.ac.lk>
  Chandoopa                                       

  R.M.Y Hansira           E/22/132                <e22132@eng.pdn.ac.lk>

  H.P.A. Gunawardane      E/22/126                <e22126@eng.pdn.ac.lk>

  S.L.Y. Prabudhika       E/22/288                <e22288@eng.pdn.ac.lk>
  ------------------------------------------------------------------------

## Project Image

```{=html}
<!-- Replace this placeholder with a photograph of the completed prototype. -->
```
![Project hardware prototype](assets/img/project-image-placeholder.png)

*Figure 1: Final hardware prototype (to be added after implementation).*

## Table of Contents

1.  [Introduction](#introduction)
2.  [Solution Architecture](#solution-architecture)
3.  [Hardware and Software Designs](#hardware-and-software-designs)
4.  [Testing](#testing)
5.  [Budget](#budget)
6.  [Conclusion](#conclusion)
7.  [Links](#links)

## Introduction

Cardiac rhythm monitoring is important for identifying irregular heart
activity. However, ECG signals collected while a person is walking or
performing other physical activities can be affected by motion
artefacts. These unwanted disturbances may reduce signal quality and
make reliable rhythm analysis difficult.

The **Movement-Aware Intelligent ECG Monitoring System** aims to develop
a wearable, embedded system that collects ECG and motion data together.
The motion information is used to identify or reduce movement-related
interference, while machine-learning techniques analyse the ECG signal
to identify selected abnormal heartbeat patterns.

The prototype is planned around an **ESP32 DevKit V1** microcontroller.
The system will use an ECG acquisition module and a motion sensor.
During the initial development stage, data can be streamed to a computer
for algorithm development and testing. The intended final stage is to
run the required signal-processing and lightweight inference pipeline on
the ESP32 so that basic monitoring and alerts can operate locally.

### Main objectives

-   Acquire ECG and motion signals simultaneously.
-   Investigate motion-related noise and use accelerometer information
    to support ECG signal cleaning.
-   Assess ECG signal quality before attempting classification.
-   Develop a lightweight machine-learning model to classify selected
    heartbeat categories.
-   Evaluate the system using suitable public ECG datasets and recorded
    sensor data.
-   Deploy an optimised inference pipeline on the ESP32, subject to
    memory and processing constraints.
-   Provide a local indication or alert when sustained abnormal patterns
    are detected.

The project is an academic prototype and is **not intended to provide a
medical diagnosis**.

## Solution Architecture

The project is organised into two development stages.

### Stage 1 -- Algorithm development and computer-assisted testing

In the first stage, ECG and accelerometer data are collected or replayed
and processed using a Python-based pipeline. The ESP32 can transmit
sensor data to a computer over MQTT for development and real-time
testing.

The planned processing flow is:

1.  **Data acquisition:** Collect ECG samples and accelerometer readings
    with timestamps or sequence numbers.
2.  **Preprocessing:** Align the signals, apply suitable filtering, and
    prepare fixed-length input windows.
3.  **Motion-aware denoising:** Investigate accelerometer-assisted
    adaptive noise cancellation, such as an LMS-based approach, to
    reduce motion artefacts.
4.  **Signal-quality assessment:** Estimate whether each ECG window is
    suitable for analysis. Low-quality segments should be rejected or
    marked as unreliable.
5.  **Heartbeat analysis:** Detect heartbeat events and use a
    lightweight 1D CNN or another evaluated model to classify selected
    beat types.
6.  **Decision logic:** Combine consecutive predictions over time rather
    than generating an alert from a single prediction.
7.  **Output:** Display or publish the estimated rhythm category, signal
    quality, and system status.

### Stage 2 -- Embedded deployment on ESP32

In the second stage, suitable trained models will be converted and
optimised for embedded inference. The target is to execute the
signal-processing, quality-assessment, classification, and decision
stages locally on the ESP32.

The final device is intended to:

-   Read ECG and accelerometer signals.
-   Process and assess the signals locally.
-   Run the optimised classification model.
-   Activate a local LED, buzzer, or other indicator when the decision
    logic identifies a sustained pattern requiring attention.
-   Optionally transmit monitoring results to a computer or dashboard.
    Local monitoring and alerts should not depend on an internet
    connection.

### Architecture diagram

``` mermaid
flowchart TD
    A[ECG electrodes] --> B[ECG acquisition module]
    C[Motion sensor] --> D[Accelerometer data]
    B --> E[ESP32 DevKit V1]
    D --> E
    E --> F[Timestamped ECG and motion samples]
    F --> G[Stage 1: MQTT data streaming]
    G --> H[Python processing pipeline]
    H --> I[Preprocessing and synchronisation]
    I --> J[Motion-aware denoising]
    J --> K[Signal-quality assessment]
    K --> L[Heartbeat detection and ML classification]
    L --> M[Decision logic and status output]
    M --> N[Evaluation and visualisation]
    L -. model optimisation .-> O[Stage 2: embedded inference]
    O --> P[ESP32 local processing]
    P --> Q[LED / buzzer alert]
    P --> R[Optional MQTT reporting]
```

*Figure 2: Proposed system architecture. Stage 1 supports development
and evaluation on a computer; Stage 2 targets local embedded inference.*

## Hardware and Software Designs

### Hardware design

The current hardware platform is the **ESP32 DevKit V1**. The following
sensor modules are proposed based on the project requirements. Their
final selection, wiring, availability, and compatibility must be
confirmed during hardware implementation.

  -----------------------------------------------------------------------
  Component         Proposed module   Purpose           Selection status
  ----------------- ----------------- ----------------- -----------------
  Microcontroller   ESP32 DevKit V1   Sensor            Selected
                                      interfacing,      
                                      communication,    
                                      and target        
                                      embedded          
                                      processing        

  ECG sensor        AD8232 ECG module Single-channel    Proposed; verify
                                      ECG signal        before purchase
                                      acquisition       

  Motion sensor     MPU6050 (3-axis   Capture           Proposed; verify
                    accelerometer and body/device       before purchase
                    3-axis gyroscope) movement to       
                                      support           
                                      motion-aware      
                                      processing        

  ECG electrodes    Compatible ECG    Acquire the ECG   Required; exact
                    electrode pads    signal from the   type to be
                    and leads         body              confirmed

  Alert output      LED and/or buzzer Provide a local   Proposed
                                      status or alert   
                                      indication        

  Power supply      Regulated USB or  Power the         To be finalised
                    suitable battery  prototype         
                    supply                              
  -----------------------------------------------------------------------

**Sensor selection note:** The AD8232 is proposed as a low-cost
single-lead ECG front-end module, while the MPU6050 provides motion
measurements. These are suggested starting components, not confirmed
purchased parts. The analogue output range, sampling rate, electrical
safety, electrode arrangement, power design, and ESP32 input
compatibility must be checked before connecting the system to a person.
The prototype must not be used as a clinical monitoring device.

### Software design

  -----------------------------------------------------------------------
  Tool / technology                   Planned use
  ----------------------------------- -----------------------------------
  Arduino IDE / ESP32 toolchain       ESP32 firmware development

  Python                              Signal processing, model
                                      development, and computer-side
                                      testing

  Google Colab                        Dataset exploration, model
                                      training, and evaluation

  TensorFlow / Keras                  Development of lightweight
                                      neural-network models

  TensorFlow Lite / TensorFlow Lite   Model conversion and possible
  Micro                               embedded inference

  MQTT                                Optional streaming of sensor data
                                      and monitoring results during
                                      development

  Git and GitHub                      Source-code management and
                                      collaboration
  -----------------------------------------------------------------------

### Data and machine-learning approach

The project will investigate the following public datasets:

-   **MIT-BIH Arrhythmia Database:** For annotated ECG heartbeat data
    and classification experiments.
-   **MIT-BIH Noise Stress Test Database:** For evaluating ECG analysis
    under added noise conditions.
-   **ScientISST MOVE dataset:** For exploring ECG signals recorded with
    movement and associated motion information.

Dataset suitability, licence/usage conditions, sampling rates, channel
formats, and annotation conventions will be checked during data
preparation. The datasets may require resampling and alignment before
they can be used together.

The proposed processing modules are:

1.  **Preprocessing:** Filtering, normalisation, segmentation, and
    synchronisation of ECG and motion signals.
2.  **Motion-artifact reduction:** Begin with an accelerometer-assisted
    adaptive filtering method such as LMS. A learned denoising model may
    be considered only if suitable paired training data and evaluation
    results justify it.
3.  **Signal-quality assessment:** Identify noisy or unreliable ECG
    windows and avoid classifying unsuitable segments.
4.  **Arrhythmia classification:** Train and evaluate a compact 1D CNN
    or comparable lightweight model using annotated heartbeat segments.
5.  **Decision logic:** Aggregate predictions across multiple beats or
    time windows to reduce false alerts.

Model evaluation should use record- or patient-independent data splits
where the dataset permits, and report class-wise precision, recall,
F1-score, sensitivity, specificity, and a confusion matrix. Embedded
feasibility will be assessed using model size, RAM use, inference time,
and post-quantisation performance.

## Testing

Testing will be carried out incrementally. Results will be added to this
section as experiments are completed.

  -----------------------------------------------------------------------
  Test area               Planned test            Evaluation / evidence
  ----------------------- ----------------------- -----------------------
  Sensor acquisition      Verify ECG and motion   Stable sample capture,
                          readings from the       sampling rate, and
                          selected modules        timestamp checks

  Signal synchronisation  Compare ECG and         Alignment error and
                          accelerometer           missing-sample checks
                          timestamps              

  Preprocessing           Test filtering,         Plots and checks for
                          normalisation, and      valid signal windows
                          segmentation            

  Motion-artifact         Compare raw and         Signal plots and
  reduction               processed ECG during    suitable signal-quality
                          stationary and movement measures
                          conditions              

  Signal-quality          Test clean and noisy    Quality decisions and
  assessment              ECG segments            rejection behaviour

  Heartbeat               Evaluate on held-out    Confusion matrix,
  classification          records or subjects     precision, recall,
                                                  F1-score, sensitivity,
                                                  and specificity

  Real-time pipeline      Stream data through     End-to-end latency,
                          MQTT to the             packet loss, and stable
                          computer-side pipeline  operation

  Embedded deployment     Test the optimised      Flash/RAM usage,
                          model and processing    inference time, and
                          pipeline on ESP32       prediction agreement

  Alert behaviour         Test sustained          Correct status/alert
                          abnormal-pattern and    behaviour and avoidance
                          poor-quality scenarios  of single-beat alerts
  -----------------------------------------------------------------------

No performance figures are claimed here because experimental results
have not yet been provided. Measured results, plots, test conditions,
and limitations should be inserted after the relevant tests are
completed.

## Budget

The budget has not yet been finalised. The following table lists the
expected cost categories. Enter actual supplier quotations and
quantities once the hardware is selected.

  -----------------------------------------------------------------------
  Item            Expected quantity    Unit cost (LKR)     Subtotal (LKR)
  -------------- ------------------ ------------------ ------------------
  ESP32 DevKit                    1    To be confirmed    To be confirmed
  V1                                                   

  AD8232 ECG                      1    To be confirmed    To be confirmed
  module                                               
  (proposed)                                           

  MPU6050 motion                  1    To be confirmed    To be confirmed
  sensor                                               
  (proposed)                                           

  ECG electrodes    To be confirmed    To be confirmed    To be confirmed
  and leads                                            

  LED / buzzer      To be confirmed    To be confirmed    To be confirmed
  and basic                                            
  components                                           

  Power supply /    To be confirmed    To be confirmed    To be confirmed
  battery and                                          
  accessories                                          

  Breadboard,       To be confirmed    To be confirmed    To be confirmed
  wires, and                                           
  enclosure                                            

  **Total**                                             **Not finalised**
  -----------------------------------------------------------------------

## Conclusion

The Movement-Aware Intelligent ECG Monitoring System aims to combine ECG
acquisition, motion sensing, signal-quality assessment, motion-aware
noise reduction, and lightweight machine-learning-based heartbeat
analysis in an embedded platform.

The initial development stage will focus on dataset preparation,
algorithm development, and computer-assisted real-time testing. The
subsequent stage will investigate model optimisation and deployment on
the ESP32 DevKit V1, with local status indication and optional remote
reporting.

The final system performance will depend on sensor validation, the
quality and diversity of the training data, reliable signal
synchronisation, and the computational limits of the selected
microcontroller. All claims about accuracy, latency, and hardware
performance will be updated using measured experimental results.

## Links

-   **GitHub Repository:** [e22-3yp-Pulse-Care](https://github.com/)
    `<!-- Replace https://github.com/ with the actual repository URL once it is created or confirm the repository owner. -->`{=html}
-   **Department of Computer Engineering:** [University of
    Peradeniya](https://www.pdn.ac.lk/)

------------------------------------------------------------------------

*This page describes the proposed design and development plan. Update
the hardware photograph, implementation details, test results, budget,
and repository URL as the project progresses.*
