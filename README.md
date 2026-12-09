# Movement-Aware ECG Monitoring System

An embedded ECG monitoring system designed to detect potential cardiac abnormalities while reducing the impact of motion artifacts using signal processing, machine learning, and edge AI.

## Overview

Electrocardiogram (ECG) signals are widely used to monitor cardiac activity. However, movement-related artifacts caused by walking, running, and other physical activities can introduce noise into ECG signals, making accurate cardiac analysis difficult.

This project aims to develop an intelligent, movement-aware ECG monitoring system that combines ECG acquisition, accelerometer data, adaptive signal processing, and lightweight deep learning models.

The ultimate goal is to implement an independent embedded system using an ESP32 that can process ECG signals, assess signal quality, identify potentially abnormal cardiac patterns, and generate local alerts without requiring a continuously connected computer or internet connection.

## Main Objectives

- Acquire real-time ECG signals using an ECG sensor.
- Collect synchronized accelerometer data to identify body movement.
- Investigate and reduce motion artifacts using adaptive noise cancellation.
- Assess ECG signal quality before performing classification.
- Develop a lightweight deep learning model for ECG arrhythmia classification.
- Deploy optimized machine learning models on an ESP32-compatible embedded platform.
- Generate local alerts when potentially abnormal cardiac activity is detected.

## System Architecture

The proposed system consists of the following processing stages:

1. **ECG Acquisition:** Collect ECG signals using an ECG sensor.
2. **Motion Data Acquisition:** Collect accelerometer readings along the X, Y, and Z axes.
3. **Signal Preprocessing:** Perform filtering, normalization, and other necessary preprocessing.
4. **Motion Artifact Reduction:** Investigate LMS adaptive noise cancellation using accelerometer signals as reference inputs.
5. **Signal Quality Assessment:** Determine whether the processed ECG signal is suitable for reliable analysis.
6. **R-Peak Detection:** Identify R-peaks and extract beat-centered ECG segments.
7. **Arrhythmia Classification:** Use a lightweight 1D CNN to classify ECG beats.
8. **Decision and Alert Management:** Evaluate classification results and signal quality before generating alerts.
9. **Embedded Deployment:** Run the optimized processing pipeline directly on the ESP32.

## Proposed Technologies

| Component | Technology |
|---|---|
| Microcontroller | ESP32 / ESP32-S3 (to be finalized) |
| ECG Acquisition | ECG sensor module |
| Motion Detection | Accelerometer |
| Programming | Python, C/C++ |
| Model Development | TensorFlow / Keras |
| Development Environment | Google Colab |
| Signal Processing | NumPy, SciPy |
| Embedded AI | TensorFlow Lite / TensorFlow Lite Micro |
| Communication | MQTT |
| Version Control | Git and GitHub |

## Datasets

The following datasets are planned for development and evaluation.

### 1. ScientISST MOVE
Used to investigate ECG signal changes and motion-related artifacts using ECG and movement data.

### 2. MIT-BIH Arrhythmia Database
Used to develop and evaluate the ECG beat classification model using annotated ECG recordings.

### 3. MIT-BIH Noise Stress Test Database
Used to investigate ECG noise effects and evaluate denoising performance.

Dataset structures, sampling frequencies, annotations, and channel compatibility will be examined before preprocessing and model development.

## Machine Learning and Signal Processing

The proposed processing pipeline includes:

### Motion Artifact Reduction
- LMS Adaptive Noise Cancellation.
- Accelerometer-based reference signals.
- Evaluation of signal recovery and ECG morphology preservation.
- Optional investigation of lightweight CNN-based denoising.

### Arrhythmia Classification
- ECG beat segmentation using R-peak detection.
- Lightweight 1D Convolutional Neural Network (1D CNN).
- Classification of selected ECG beat categories.
- Evaluation using precision, recall, F1-score, sensitivity, and confusion matrices.

### Signal Quality Assessment
- Noise level estimation.
- Signal amplitude and clipping checks.
- Baseline stability.
- R-peak consistency.
- Signal reliability assessment.

## Development Roadmap

### Stage 1 – Model Development and Computer-Based Testing

- Set up the Google Colab development environment.
- Explore and prepare the selected datasets.
- Develop and evaluate motion artifact reduction.
- Train and evaluate the ECG classification model.
- Develop signal quality assessment.
- Test the complete inference pipeline using prerecorded ECG data.
- Integrate ESP32 sensor data through MQTT for real-time computer-based testing.

### Stage 2 – Embedded AI Implementation

- Optimize the trained classification model.
- Convert the model to TensorFlow Lite format.
- Apply INT8 quantization where suitable.
- Integrate the model into the ESP32 firmware.
- Implement signal processing and decision logic in C/C++.
- Perform ECG acquisition and inference directly on the embedded device.
- Implement local buzzer and LED alerts.
- Evaluate performance without computer or internet dependency.

## Expected Outcome

The expected outcome is a wearable, movement-aware ECG monitoring prototype capable of:

- Acquiring ECG and movement data.
- Reducing the influence of motion artifacts.
- Assessing ECG signal quality.
- Identifying potentially abnormal ECG patterns.
- Performing inference directly on an embedded device.
- Generating local alerts independently of internet connectivity.

## Project Structure

```text
movement-aware-ecg-monitor/
│
├── datasets/
│
├── notebooks/
│   ├── 01_environment_setup.ipynb
│   ├── 02_dataset_exploration.ipynb
│   ├── 03_data_preprocessing.ipynb
│   ├── 04_denoising_development.ipynb
│   ├── 05_arrhythmia_model_training.ipynb
│   ├── 06_signal_quality_assessment.ipynb
│   └── 07_model_export.ipynb
│
├── src/
│   ├── preprocessing/
│   ├── denoising/
│   ├── classification/
│   ├── signal_quality/
│   └── inference/
│
├── embedded/
│   ├── firmware/
│   └── models/
│
├── mqtt/
│
├── models/
│
├── evaluation/
│
├── docs/
│
├── requirements.txt
├── .gitignore
└── README.md
```

*The repository structure will evolve as development progresses.*

## Current Development Status

This repository is being established for the design and development of the proposed system. Dataset exploration, preprocessing, model development, evaluation, real-time integration, and embedded deployment will be completed progressively.

## Important Note

This project is an engineering and research prototype. Its outputs are intended for experimental monitoring and research purposes and are not a substitute for professional medical diagnosis. Clinical validation is required before any medical use.

## Author

Developed as an academic engineering project focused on embedded systems, signal processing, machine learning, and edge AI.