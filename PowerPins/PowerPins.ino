// PowerPins - Arduino Uno
// Moisture sensor: OUT -> A2, VCC -> 5V, GND -> GND.
// Pump: A1 -> pump driver -> motor.
// ESP32: D10 -> level shifter -> GPIO16 (RX2); D11 <- level shifter <- GPIO17 (TX2).
// D11 receives manual watering commands: C,<id>,<duration ms>.
// Shifter HV = Uno 5V, LV = ESP32 3V3; share ground.
// Nextion: D9 -> display RX; common ground. D8 and display TX unused.
// USB Serial stays available for the monitor at 9600 baud.
// Nextion page0: p0.pic=0, tm0.en=0, tm0.tim=120.
// Timer Event advances frames 0..3 for sys0=1, reverses for sys0=0,
// and stops at the final frame. Picture 4 is the background.
#include <SoftwareSerial.h>

const int sensorPin = A2;
const int pumpPin = A1;
SoftwareSerial link(11, 10);
SoftwareSerial display(8, 9);

const int dryValue = 360;
const int wetValue = 290;
const float dryThreshold = 30.0;
const bool pumpActiveHigh = true;
const unsigned long pumpBurstMs = 3000;
const unsigned long soakMs = 20000;
const unsigned long checkMs = 5000;
const int maxBursts = 10;

bool faceInitialized = false;
bool lastDry = false;
bool pumpRunning = false;
unsigned long lastManualCommandId = 0;

void sendDisplayCommand(const char *command) {
  display.print(command);
  for (int i = 0; i < 3; i++) {
    display.write(0xFF);
  }
}

void updateFace(float percent) {
  bool isDry = percent < dryThreshold;
  if (faceInitialized && isDry == lastDry) return;

  if (!faceInitialized) {
    sendDisplayCommand("tm0.en=0");
    sendDisplayCommand("p0.pic=0");
  }
  sendDisplayCommand(isDry ? "sys0=1" : "sys0=0");
  sendDisplayCommand("tm0.en=1");
  faceInitialized = true;
  lastDry = isDry;
}

float readMoisture() {
  long sum = 0;
  for (int i = 0; i < 20; i++) {
    sum += analogRead(sensorPin);
    delay(5);
  }
  float raw = sum / 20.0;
  float percent = (raw - dryValue) * 100.0 / (wetValue - dryValue);
  if (percent < 0) percent = 0;
  if (percent > 100) percent = 100;
  return percent;
}

void report(const char *tag, float value) {
  link.print(tag);
  link.print(",");
  link.println(value, 1);
}

void setPump(bool on) {
  pumpRunning = on;
  if (pumpActiveHigh) digitalWrite(pumpPin, on ? HIGH : LOW);
  else digitalWrite(pumpPin, on ? LOW : HIGH);
  report("P", on ? 1 : 0);
}

// Accept cloud commands while a normal delay is running. Duplicate commands
// are acknowledged again without running the pump twice.
void processLink() {
  static char incoming[32];
  static unsigned int length = 0;
  if (!link.isListening()) link.listen();

  while (link.available()) {
    char c = link.read();
    if (c == '\r') continue;
    if (c != '\n') {+
      if (length < sizeof(incoming) - 1) incoming[length++] = c;
      else length = 0;
      continue;
    }

    incoming[length] = '\0';
    length = 0;
    if (incoming[0] != 'C' || incoming[1] != ',') continue;

    char *idEnd;
    unsigned long id = strtoul(incoming + 2, &idEnd, 10);
    if (id == 0 || *idEnd != ',') continue;
    unsigned long duration = strtoul(idEnd + 1, NULL, 10);
    if (duration < 500 || duration > 10000) continue;

    if (id == lastManualCommandId) {
      report("C", (float)id);  // Previous acknowledgement may have been lost.
    } else if (!pumpRunning) {
      lastManualCommandId = id;
      report("C", (float)id);
      setPump(true);
      waitMs(duration);
      setPump(false);
    }
  }
}

void waitMs(unsigned long duration) {
  unsigned long started = millis();
  while (millis() - started < duration) {
    processLink();
    delay(20);
  }
}

void setup() {
  Serial.begin(9600);
  link.begin(9600);
  pinMode(pumpPin, OUTPUT);
  setPump(false);
  display.begin(9600);
  delay(1000);  // Allow the Nextion to start before the first reading.
}

void loop() {
  float percent = readMoisture();
  report("M", percent);
  updateFace(percent);
  Serial.print("moisture: ");
  Serial.print(percent, 1);
  Serial.println("%");

  if (percent >= dryThreshold) {
    waitMs(checkMs);
    return;
  }

  Serial.println("soil dry - watering");
  report("S", 1);
  int bursts = 0;
  while (percent < dryThreshold && bursts < maxBursts) {
    setPump(true);
    waitMs(pumpBurstMs);
    setPump(false);
    bursts++;

    Serial.print("pump burst ");
    Serial.print(bursts);
    Serial.println(" done, soaking...");
    waitMs(soakMs);

    percent = readMoisture();
    report("M", percent);
    updateFace(percent);
    Serial.print("moisture after soak: ");
    Serial.print(percent, 1);
    Serial.println("%");
  }

  if (bursts >= maxBursts && percent < dryThreshold) {
    Serial.println("WARNING: still dry after max bursts - check pump/water, waiting 10 min");
    report("W", 1);
    waitMs(600000UL);
  }
}
