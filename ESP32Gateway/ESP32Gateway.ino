// PowerPins -> cloud Wi-Fi gateway (ESP32)
// Receives compact lines from the Uno over Serial2 and forwards them to
// your own server (POST /device/report) and polls manual watering commands.
//
// Uno sends (one per line):  M,45.3   moisture %
//                            P,1/P,0   pump on/off
//                            S,1       watering cycle started (soil dry)
//                            W,1       warning: still dry after max bursts
//
// Wiring: Uno pin 10 (TX) -> level shifter -> ESP32 GPIO16 (RX2)
//         Uno pin 11 (RX) <- level shifter <- ESP32 GPIO17 (TX2)
//         Uno GND -> ESP32 GND

// --- your own cloud server ---
const char* API_HOST = "https://bd1.wild-lionfish.ts.net:8443";  // Tailscale Funnel -> ampp2 on bd1:3000
// API_KEY must match DEVICE_API_KEY on the ampp2 backend.
const char* API_KEY  = "e0de835334d82744bb27220dfff88414"; // same as API_KEY on the server
const char* DEVICE_ID = "powerpins-01";  // assign this exact ID to a plant in the app
// -------------------------------

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>

char ssid[] = "B's A55";            // 2.4 GHz network (ESP32 doesn't do 5 GHz)
char pass[] = "102030parola";

const char* FIRMWARE_VERSION = "1.1.1";
String line;
bool lineOverflow = false;
unsigned long lastPoll = 0;
unsigned long lastConfigSentAt = 0;
unsigned long lastReconnectAttempt = 0;
long lastSentRevision = -1;
long lastAppliedRevision = -1;
String activeSession;
unsigned long lastDiagnosticsRequestAt = 0;
bool sawUnoLink = false;
bool sawSoilSensor = false;
bool sawPumpRelay = false;
bool sawCalibration = false;

String jsonEscape(const String &value) {
  String escaped;
  escaped.reserve(value.length() + 8);
  for (unsigned int i = 0; i < value.length() && i < 500; i++) {
    char c = value.charAt(i);
    if (c == '"' || c == '\\') escaped += '\\';
    if (c == '\n' || c == '\r') escaped += ' ';
    else escaped += c;
  }
  return escaped;
}

int postJson(const String &path, const String &body) {
  if (WiFi.status() != WL_CONNECTED) return -1;
  WiFiClientSecure client;
  client.setInsecure();
  HTTPClient http;
  http.begin(client, String(API_HOST) + path);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("Authorization", String("Bearer ") + API_KEY);
  http.setTimeout(4000);
  int rc = http.POST(body);
  if (rc != 200) {
    Serial.print("server post failed: ");
    Serial.println(rc);
  }
  http.end();
  return rc;
}

void postToServer(char code, float value) {
  String body = String("{\"deviceId\":\"") + DEVICE_ID + "\",\"c\":\"" + code + "\",\"v\":" + String(value, 1) + "}";
  postJson("/device/report", body);
}

void postCommandAck(const String &id) {
  String body = String("{\"deviceId\":\"") + DEVICE_ID + "\",\"c\":\"C\",\"v\":" + id + "}";
  postJson("/device/report", body);
}

String jsonRaw(const String &json, const char *key) {
  String pattern = String("\"") + key + "\":";
  int start = json.indexOf(pattern);
  if (start < 0) return "";
  start += pattern.length();
  while (start < (int)json.length() && json.charAt(start) == ' ') start++;
  int end = start;
  while (end < (int)json.length() && json.charAt(end) != ',' && json.charAt(end) != '}') end++;
  String value = json.substring(start, end);
  value.trim();
  return value;
}

String jsonString(const String &json, const char *key) {
  String raw = jsonRaw(json, key);
  if (raw == "null" || raw.length() < 2 || raw.charAt(0) != '"') return "";
  int end = raw.lastIndexOf('"');
  return end > 0 ? raw.substring(1, end) : "";
}

long jsonNumber(const String &json, const char *key) {
  return jsonRaw(json, key).toInt();
}

void postPairingStep(const String &session, const String &key, const String &status,
                     const String &detail, const String &value) {
  if (session.length() == 0 || session.length() > 64 || value.length() > 240) return;
  String body = String("{\"deviceId\":\"") + DEVICE_ID + "\",\"key\":\"" + jsonEscape(key)
    + "\",\"status\":\"" + status + "\",\"detail\":\"" + jsonEscape(detail)
    + "\",\"value\":\"" + jsonEscape(value) + "\"}";
  postJson("/device/pairing/" + session + "/step", body);
}

void reportGatewaySteps(const String &session) {
  String serialValue = String("115200;firmware=") + FIRMWARE_VERSION;
  postPairingStep(session, "gateway_serial", "ok",
    String("ESP32 USB serial initialized at 115200 baud; firmware ") + FIRMWARE_VERSION,
    serialValue);
  if (WiFi.status() == WL_CONNECTED) {
    String rssi = String(WiFi.RSSI());
    postPairingStep(session, "wifi", "ok",
      "WiFi connected; IP=" + WiFi.localIP().toString() + "; RSSI=" + rssi + " dBm",
      "connected;rssi=" + rssi);
  }
}

void sendConfiguration(long revision, const String &threshold, bool autoMode,
                       long burstMs, long soakMs, long maxBursts) {
  if (revision < 0 || threshold.length() == 0 || threshold.length() > 23) return;
  String command = "G," + String(revision) + "," + threshold + "," + (autoMode ? "1" : "0")
    + "," + String(burstMs) + "," + String(soakMs) + "," + String(maxBursts);
  Serial2.println(command);
  lastSentRevision = revision;
  lastConfigSentAt = millis();
}

bool diagnosticsComplete() {
  return sawUnoLink && sawSoilSensor && sawPumpRelay && sawCalibration;
}

void requestDiagnostics() {
  Serial2.println("D," + activeSession);
  Serial.print("sent D: ");
  Serial.println(activeSession);
  lastDiagnosticsRequestAt = millis();
}

void pollServer() {
  if (WiFi.status() != WL_CONNECTED) return;
  WiFiClientSecure client;
  client.setInsecure();
  HTTPClient http;
  String url = String(API_HOST) + "/device/poll?deviceId=" + DEVICE_ID;
  http.begin(client, url);
  http.addHeader("Authorization", String("Bearer ") + API_KEY);
  http.setTimeout(4000);
  int rc = http.GET();
  if (rc != 200) {
    Serial.print("server poll failed: ");
    Serial.println(rc);
    http.end();
    return;
  }

  String body = http.getString();
  http.end();
  if (body.length() > 2048) return;

  long id = jsonNumber(body, "id");
  long duration = jsonNumber(body, "durationMs");
  if (id > 0 && duration >= 500 && duration <= 10000) {
    Serial2.println("C," + String(id) + "," + String(duration));
  }

  String session = jsonString(body, "pairingSessionId");
  if (session.length() > 0 && session.length() <= 64 && session != activeSession) {
    activeSession = session;
    sawUnoLink = false;
    sawSoilSensor = false;
    sawPumpRelay = false;
    sawCalibration = false;
    reportGatewaySteps(activeSession);
    requestDiagnostics();
    lastSentRevision = -1;  // Force a fresh applied report for this pairing session.
  } else if (session.length() == 0) {
    activeSession = "";
    sawUnoLink = false;
    sawSoilSensor = false;
    sawPumpRelay = false;
    sawCalibration = false;
  }

  if (activeSession.length() > 0 && !diagnosticsComplete()
      && millis() - lastDiagnosticsRequestAt >= 3000UL) {
    requestDiagnostics();
  }

  long revision = jsonNumber(body, "revision");
  String threshold = jsonRaw(body, "threshold");
  bool autoMode = jsonRaw(body, "autoMode") == "true";
  long burstMs = jsonNumber(body, "burstMs");
  long soakMs = jsonNumber(body, "soakMs");
  long maxBursts = jsonNumber(body, "maxBursts");
  bool valid = revision >= 1 && threshold.length() > 0 && threshold.length() <= 23
    && burstMs >= 500 && burstMs <= 10000 && soakMs >= 0 && soakMs <= 600000
    && maxBursts >= 1 && maxBursts <= 50
    && (jsonRaw(body, "autoMode") == "true" || jsonRaw(body, "autoMode") == "false");
  bool retryDue = millis() - lastConfigSentAt >= 4000UL;
  if (valid && revision != lastAppliedRevision
      && (revision != lastSentRevision || retryDue || lastSentRevision < 0)) {
    sendConfiguration(revision, threshold, autoMode, burstMs, soakMs, maxBursts);
  }
}

void forwardDiagnostics(const String &l) {
  String parts[5];
  int count = 0;
  int start = 0;
  while (count < 5) {
    int comma = l.indexOf(',', start);
    if (comma < 0) {
      parts[count++] = l.substring(start);
      break;
    }
    parts[count++] = l.substring(start, comma);
    start = comma + 1;
  }
  if (count != 5 || parts[0] != "D" || parts[1].length() > 64 || parts[4].length() > 240) return;
  if (parts[3] != "ok" && parts[3] != "fail") return;
  if (parts[1] != activeSession) return;

  String detail;
  if (parts[2] == "uno_link") {
    sawUnoLink = true;
    detail = "Uno diagnostics replied over the configured 9600 baud UART link; " + parts[4];
  } else if (parts[2] == "soil_sensor") {
    sawSoilSensor = true;
    detail = "Uno reported soil input and current 20-sample averaged ADC: " + parts[4]
      + ". Software reading completed; physical sensor health was not proven.";
  } else if (parts[2] == "pump_relay") {
    sawPumpRelay = true;
    detail = "Uno reported pump relay output: " + parts[4]
      + ". Software initialization completed; physical pump health was not proven.";
  } else if (parts[2] == "calibration") {
    sawCalibration = true;
    detail = "Uno reported active soil calibration: " + parts[4];
  } else {
    return;
  }
  if (detail.length() <= 500) postPairingStep(parts[1], parts[2], parts[3], detail, parts[4]);
}

void forwardConfiguration(const String &l) {
  String parts[8];
  int count = 0;
  int start = 0;
  while (count < 8) {
    int comma = l.indexOf(',', start);
    if (comma < 0) {
      parts[count++] = l.substring(start);
      break;
    }
    parts[count++] = l.substring(start, comma);
    start = comma + 1;
  }
  if (count != 8 || parts[0] != "G" || parts[1].length() > 10 || parts[2].length() > 23) return;
  if (parts[3] != "0" && parts[3] != "1") return;
  lastAppliedRevision = parts[1].toInt();
  String body = String("{\"deviceId\":\"") + DEVICE_ID + "\",\"c\":\"G\",\"revision\":" + parts[1]
    + ",\"threshold\":" + parts[2] + ",\"autoMode\":" + (parts[3] == "1" ? "true" : "false")
    + ",\"burstMs\":" + parts[4] + ",\"soakMs\":" + parts[5] + ",\"maxBursts\":" + parts[6]
    + ",\"firmwareVersion\":\"" + jsonEscape(parts[7]) + "\"}";
  postJson("/device/report", body);
}

void handleLine(const String &l) {
  Serial.print("from Uno: ");
  Serial.println(l);
  if (l.startsWith("D,")) {
    forwardDiagnostics(l);
    return;
  }
  if (l.startsWith("G,")) {
    forwardConfiguration(l);
    return;
  }

  int comma = l.indexOf(',');
  if (comma < 1) return;
  char code = l.charAt(0);
  String rawValue = l.substring(comma + 1);
  if (code == 'C') {
    if (rawValue.length() > 0 && rawValue.length() <= 10 && rawValue.toInt() > 0) postCommandAck(rawValue);
  } else if (code == 'M' || code == 'P' || code == 'S' || code == 'W') {
    postToServer(code, rawValue.toFloat());
  }
}

void setup() {
  Serial.begin(115200);
  Serial2.begin(9600, SERIAL_8N1, 16, 17);
  WiFi.mode(WIFI_STA);
  WiFi.begin(ssid, pass);
  Serial.print("Connecting to Wi-Fi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print('.');
  }
  Serial.println();
  Serial.println("Connected to Wi-Fi");
}

void loop() {
  while (Serial2.available()) {
    char c = (char)Serial2.read();
    if (c == '\n') {
      if (!lineOverflow) handleLine(line);
      line = "";
      lineOverflow = false;
    } else if (c != '\r') {
      if (line.length() < 190) line += c;
      else lineOverflow = true;
    }
  }

  if (WiFi.status() == WL_CONNECTED && millis() - lastPoll >= 2000) {
    lastPoll = millis();
    pollServer();
  } else if (WiFi.status() != WL_CONNECTED && millis() - lastReconnectAttempt >= 10000) {
    lastReconnectAttempt = millis();
    WiFi.reconnect();
  }
}
