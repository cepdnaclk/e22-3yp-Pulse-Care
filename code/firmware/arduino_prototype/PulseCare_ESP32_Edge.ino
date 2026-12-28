#define ECG_PIN 34
#define BUZZER_PIN 23

// --- Offline Safety Variables ---
unsigned long flatlineStartTime = 0;
bool isFlatlining = false;

// 1. Flatline Thresholds
const int UPPER_RAIL = 4000;          
const int LOWER_RAIL = 100;           
const int FLATLINE_TIMEOUT_MS = 3000; 

// 2. Heart Rate (R-R Interval) Variables
const int PEAK_THRESHOLD = 2500;        // Minimum ADC value to be considered a heartbeat peak
const int REFRACTORY_PERIOD_MS = 250;   // Ignore new peaks for 250ms after a beat (human physical limit)
unsigned long lastPeakTime = 0;
int currentBPM = 0;

// Arrhythmia Thresholds
const int TACHYCARDIA_BPM = 120; // Abnormally fast
const int BRADYCARDIA_BPM = 50;  // Abnormally slow

void setup() {
  Serial.begin(115200);
  pinMode(ECG_PIN, INPUT);
  pinMode(BUZZER_PIN, OUTPUT);
  digitalWrite(BUZZER_PIN, LOW);
  
  Serial.println("Pulse Care Edge Engine Initialized.");
}

void loop() {
  unsigned long currentTime = millis();
  int ecgValue = analogRead(ECG_PIN);

  // --- PART 1: FLATLINE / LEAD-OFF DETECTION ---
  if (ecgValue >= UPPER_RAIL || ecgValue <= LOWER_RAIL) {
    if (flatlineStartTime == 0) {
        flatlineStartTime = currentTime; 
    } else if (currentTime - flatlineStartTime >= FLATLINE_TIMEOUT_MS) {
        isFlatlining = true;
        triggerOfflineAlarm("CRITICAL: ECG Flatline or Sensor Disconnected!");
    }
  } else {
    flatlineStartTime = 0; 
    isFlatlining = false;
  }

  // --- PART 2: R-PEAK & HEART RATE DETECTION ---
  // Only calculate heart rate if the sensor is actually connected
  if (!isFlatlining) {
    // If the signal spikes above the threshold AND enough time has passed since the last beat
    if (ecgValue > PEAK_THRESHOLD && (currentTime - lastPeakTime > REFRACTORY_PERIOD_MS)) {
      
      // Calculate R-R Interval (Time between beats)
      unsigned long rrInterval = currentTime - lastPeakTime;
      
      // Convert R-R Interval to Beats Per Minute (BPM)
      // 60,000 milliseconds in a minute / ms between beats
      if (lastPeakTime > 0) { // Skip the very first beat calculation
        currentBPM = 60000 / rrInterval;
        
        // Evaluate for dangerous BPM levels
        if (currentBPM > TACHYCARDIA_BPM) {
          triggerOfflineAlarm("DANGER: Tachycardia Detected! BPM: " + String(currentBPM));
        } else if (currentBPM < BRADYCARDIA_BPM) {
          triggerOfflineAlarm("DANGER: Bradycardia Detected! BPM: " + String(currentBPM));
        } else {
          // Normal rhythm, turn off alarm
          digitalWrite(BUZZER_PIN, LOW); 
        }
      }
      // Record the time of this peak for the next loop
      lastPeakTime = currentTime; 
    }
  }

  // Stream raw data for the Python backend
  Serial.println(ecgValue);

  // Delay to maintain ~360Hz sampling rate
  delay(2); 
}

void triggerOfflineAlarm(String reason) {
  Serial.println(reason);
  digitalWrite(BUZZER_PIN, HIGH); 
}