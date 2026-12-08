// PowerPins - Arduino Uno
// Moisture sensor: OUT -> A2, VCC -> 5V, GND -> GND.
// Pump: A1 -> pump driver -> motor.
// ESP32: D10 -> level shifter -> GPIO16 (RX2); D11 <- level shifter <- GPIO17 (TX2).
// UART input: C,<id>,<duration ms>, D,<pairing session>, or
// G,<revision>,<threshold>,<auto 0/1>,<burst ms>,<soak ms>,<max bursts>.
// UART output preserves M/P/S/W/C and adds D diagnostics and G applied config.
// Diagnostic OK reports completed software operations, not physical health.
#include <SoftwareSerial.h>
#include <math.h>
#include <stdlib.h>
#include <string.h>

const int sensorPin = A2;
const int pumpPin = A1;
SoftwareSerial link(11, 10);
SoftwareSerial display(8, 9);

const char FIRMWARE_VERSION[] = "1.1.1";
const int dryValue = 360;
const int wetValue = 290;
const int sampleCount = 20;
const bool pumpActiveHigh = true;
const unsigned long checkMs = 5000;

float dryThreshold = 30.0;
char thresholdText[24] = "30";
bool autoMode = true;  // Legacy automatic behavior until the backend syncs.
unsigned long pumpBurstMs = 3000;
unsigned long soakMs = 20000;
int maxBursts = 10;
unsigned long appliedRevision = 0;

bool faceInitialized = false;
bool lastDry = false;
bool pumpRunning = false;
const int commandHistorySize = 8;
unsigned long commandHistory[commandHistorySize] = {0};
int commandHistoryPosition = 0;

void sendDisplayCommand(const char *command) {
  display.print(command);
  for (int i = 0; i < 3; i++) display.write(0xFF);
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

float readRawAverage() {
  long sum = 0;
  for (int i = 0; i < sampleCount; i++) {
    sum += analogRead(sensorPin);
    delay(5);
  }
  return sum / (float)sampleCount;
}

float moistureFromRaw(float raw) {
  float percent = (raw - dryValue) * 100.0 / (wetValue - dryValue);
  if (percent < 0) percent = 0;
  if (percent > 100) percent = 100;
  return percent;
}

void report(const char *tag, float value) {
  link.print(tag);
  link.print(',');
  link.println(value, 1);
}

void reportCommand(unsigned long id) {
  link.print("C,");
  link.println(id);
}

void reportConfiguration() {
  link.print("G,");
  link.print(appliedRevision);
  link.print(',');
  link.print(thresholdText);
  link.print(',');
  link.print(autoMode ? 1 : 0);
  link.print(',');
  link.print(pumpBurstMs);
  link.print(',');
  link.print(soakMs);
  link.print(',');
  link.print(maxBursts);
  link.print(',');
  link.println(FIRMWARE_VERSION);
}

void setPump(bool on) {
  pumpRunning = on;
  digitalWrite(pumpPin, pumpActiveHigh ? (on ? HIGH : LOW) : (on ? LOW : HIGH));
  report("P", on ? 1 : 0);
}

bool commandWasHandled(unsigned long id) {
  for (int i = 0; i < commandHistorySize; i++) {
    if (commandHistory[i] == id) return true;
  }
  return false;
}

void rememberCommand(unsigned long id) {
  commandHistory[commandHistoryPosition] = id;
  commandHistoryPosition = (commandHistoryPosition + 1) % commandHistorySize;
}

void waitMs(unsigned long duration);

void runManualCommand(unsigned long id, unsigned long duration) {
  if (commandWasHandled(id)) {
    reportCommand(id);
    return;
  }
  if (pumpRunning) return;  // Leave it pending at the gateway until the pump is free.
  rememberCommand(id);
  reportCommand(id);
  setPump(true);
  waitMs(duration);
  setPump(false);
}

void diagnosticHeader(const char *session, const char *key) {
  link.print("D,");
  link.print(session);
  link.print(',');
  link.print(key);
  link.print(",ok,");
}

void runDiagnostics(const char *session) {
  diagnosticHeader(session, "uno_link");
  link.print("9600;firmware=");
  link.println(FIRMWARE_VERSION);

  float raw = readRawAverage();
  float percent = moistureFromRaw(raw);
  diagnosticHeader(session, "soil_sensor");
  link.print("A2;adc=");
  link.println(raw, 1);
  report("M", percent);

  diagnosticHeader(session, "pump_relay");
  link.print("A1;software=initialized;state=");
  link.println(pumpRunning ? "on" : "off");

  diagnosticHeader(session, "calibration");
  link.print("dry=");
  link.print(dryValue);
  link.print(";wet=");
  link.print(wetValue);
  link.print(";samples=");
  link.println(sampleCount);
}

void applyConfiguration(char *revisionToken, char *thresholdToken, char *autoToken,
                        char *burstToken, char *soakToken, char *burstsToken) {
  if (!revisionToken || !thresholdToken || !autoToken || !burstToken || !soakToken || !burstsToken) return;
  if (strlen(thresholdToken) >= sizeof(thresholdText)) return;

  char *end;
  unsigned long revision = strtoul(revisionToken, &end, 10);
  if (end == revisionToken || *end != '\0') return;
  float threshold = strtod(thresholdToken, &end);
  if (end == thresholdToken || *end != '\0' || !isfinite(threshold) || threshold < 0 || threshold > 100) return;
  if (strcmp(autoToken, "0") != 0 && strcmp(autoToken, "1") != 0) return;
  unsigned long burst = strtoul(burstToken, &end, 10);
  if (end == burstToken || *end != '\0' || burst < 500 || burst > 10000) return;
  unsigned long soak = strtoul(soakToken, &end, 10);
  if (end == soakToken || *end != '\0' || soak > 600000UL) return;
  unsigned long bursts = strtoul(burstsToken, &end, 10);
  if (end == burstsToken || *end != '\0' || bursts < 1 || bursts > 50) return;

  appliedRevision = revision;
  dryThreshold = threshold;
  strncpy(thresholdText, thresholdToken, sizeof(thresholdText) - 1);
  thresholdText[sizeof(thresholdText) - 1] = '\0';
  autoMode = autoToken[0] == '1';
  pumpBurstMs = burst;
  soakMs = soak;
  maxBursts = (int)bursts;
  reportConfiguration();
}

void processLink() {
  static char incoming[160];
  static unsigned int length = 0;
  static bool overflow = false;
  if (!link.isListening()) link.listen();

  while (link.available()) {
    char c = link.read();
    if (c == '\r') continue;
    if (c != '\n') {
      if (length < sizeof(incoming) - 1) incoming[length++] = c;
      else overflow = true;
      continue;
    }
    incoming[length] = '\0';
    length = 0;
    if (overflow) {
      overflow = false;
      continue;
    }

    Serial.print("rx: ");
    Serial.println(incoming);

    char *parts[8] = {0};
    int count = 0;
    char *save = NULL;
    char *token = strtok_r(incoming, ",", &save);
    while (token && count < 8) {
      parts[count++] = token;
      token = strtok_r(NULL, ",", &save);
    }
    if (count < 1) continue;

    if (strcmp(parts[0], "C") == 0 && count == 3) {
      char *end;
      unsigned long id = strtoul(parts[1], &end, 10);
      if (id == 0 || end == parts[1] || *end != '\0') continue;
      unsigned long duration = strtoul(parts[2], &end, 10);
      if (end == parts[2] || *end != '\0' || duration < 500 || duration > 10000) continue;
      runManualCommand(id, duration);
    } else if (strcmp(parts[0], "D") == 0 && count == 2) {
      size_t sessionLength = strlen(parts[1]);
      if (sessionLength > 0 && sessionLength <= 64) runDiagnostics(parts[1]);
    } else if (strcmp(parts[0], "G") == 0 && count == 7) {
      applyConfiguration(parts[1], parts[2], parts[3], parts[4], parts[5], parts[6]);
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
  reportConfiguration();
  delay(1000);
}

void loop() {
  processLink();
  float raw = readRawAverage();
  float percent = moistureFromRaw(raw);
  report("M", percent);
  updateFace(percent);
  Serial.print("raw: ");
  Serial.print(raw, 1);
  Serial.print(" moisture: ");
  Serial.print(percent, 1);
  Serial.println('%');

  if (!autoMode || percent >= dryThreshold) {
    waitMs(checkMs);
    return;
  }

  Serial.println("soil dry - watering");
  report("S", 1);
  int bursts = 0;
  while (autoMode && percent < dryThreshold && bursts < maxBursts) {
    setPump(true);
    waitMs(pumpBurstMs);
    setPump(false);
    bursts++;
    if (!autoMode) break;
    waitMs(soakMs);
    raw = readRawAverage();
    percent = moistureFromRaw(raw);
    report("M", percent);
    updateFace(percent);
  }

  if (autoMode && bursts >= maxBursts && percent < dryThreshold) {
    Serial.println("WARNING: still dry after max bursts - check pump/water");
    report("W", 1);
    unsigned long started = millis();
    while (autoMode && millis() - started < 600000UL) waitMs(1000);
  }
}
