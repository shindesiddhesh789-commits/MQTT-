import type { BridgeConfig, GeneratedFile } from './types';

function formatFrequencyLiteral(hz: number): string {
  if (hz % 1_000_000 === 0) {
    return `${hz / 1_000_000}E6`;
  }
  return `${hz}UL`;
}

function formatBandwidthLiteral(hz: number): string {
  if (hz % 1_000 === 0) {
    return `${hz / 1_000}E3`;
  }
  return `${hz}UL`;
}

function buildPinHeaderComment(confirmed: boolean): string {
  if (confirmed) {
    return `// GPIO pin mapping marked USER CONFIRMED in workbench.
// Keep identical SPI/RA-02 wiring on both boards unless your hardware differs.`;
  }
  return `// WARNING: UNVERIFIED PLACEHOLDER PINS!
// This workbench did not have access to your existing XIT repository.
// Confirm SCK, MISO, MOSI, NSS/CS, RESET, and DIO0 against your documented
// XIT ESP32-C3 + Ai-Thinker RA-02 wiring BEFORE uploading to hardware.`;
}

export function generateSensorConfigH(config: BridgeConfig): string {
  const { pins, lora, pinsConfirmed } = config;
  return `#ifndef XIT_TEST_SENSOR_CONFIG_H
#define XIT_TEST_SENSOR_CONFIG_H

// Standalone XIT 1-Sensor LoRa Test Configuration (SENSOR_01)
// Isolated test sketch — do NOT mix with XIT production firmware or keys.

#define DEVICE_ID "${lora.sensorId}"
#define TX_INTERVAL_MS ${lora.txIntervalMs}UL

// -----------------------------------------------------------------------------
// ESP32-C3 <-> Ai-Thinker RA-02 (SX1278) Pin Assignment
// -----------------------------------------------------------------------------
${buildPinHeaderComment(pinsConfirmed)}
#define LORA_SCK_PIN  ${pins.sck}
#define LORA_MISO_PIN ${pins.miso}
#define LORA_MOSI_PIN ${pins.mosi}
#define LORA_NSS_PIN  ${pins.nss}
#define LORA_RST_PIN  ${pins.rst}
#define LORA_DIO0_PIN ${pins.dio0}

// -----------------------------------------------------------------------------
// LoRa Radio Configuration (must match MASTER_MQTT/config.h exactly)
// -----------------------------------------------------------------------------
// Confirm the test frequency matches your existing XIT band & local regulation.
#define LORA_FREQUENCY_HZ       ${formatFrequencyLiteral(lora.frequencyHz)}
#define LORA_SPREADING_FACTOR   ${lora.spreadingFactor}
#define LORA_SIGNAL_BANDWIDTH   ${formatBandwidthLiteral(lora.signalBandwidthHz)}
#define LORA_CODING_RATE_DENOM  ${lora.codingRateDenom}
#define LORA_SYNC_WORD          ${lora.syncWordHex}
#define LORA_TX_POWER_DBM       ${lora.txPowerDbm}

#endif // XIT_TEST_SENSOR_CONFIG_H
`;
}

export function generateSensorIno(config: BridgeConfig): string {
  return `/*
 * XIT — Basic MQTT + LoRa Bridge Test
 * Sketch: SENSOR_01 (Standalone Test Transmitter Only)
 *
 * Board:  ESP32-C3 + Ai-Thinker RA-02 (SX1278)
 * Role:   Transmit dummy CSV telemetry over LoRa every ${config.lora.txIntervalMs / 1000} seconds.
 * Notes:  NO Wi-Fi. NO MQTT. NO AES-CCM production keys. NO NVS changes.
 *
 * Packet format:
 *   SENSOR_01,<sequence>,<temperature>,<humidity>,<fill_level>
 */

#include <SPI.h>
#include <LoRa.h>
#include "config.h"

static unsigned long g_lastTxMs = 0;
static unsigned long g_sequence = 0;
static bool g_loraReady = false;

static void sendDummyTelemetry() {
  g_sequence++;

  // Deterministic dummy readings matching the requested test pattern.
  const unsigned long step = g_sequence - 1;
  const float temperature = 28.5f + static_cast<float>(step % 15) * 0.2f;
  const int humidity = max(35, 62 - static_cast<int>(step % 12));
  const int fillLevel = max(10, 75 - static_cast<int>((step * 2) % 40));

  char payload[64];
  snprintf(
    payload,
    sizeof(payload),
    "%s,%lu,%.1f,%d,%d",
    DEVICE_ID,
    g_sequence,
    temperature,
    humidity,
    fillLevel
  );

  Serial.printf("[TX] seq=%lu payload=\\"%s\\" ... ", g_sequence, payload);

  LoRa.beginPacket();
  LoRa.print(payload);
  const int txResult = LoRa.endPacket(false); // Synchronous single-frame TX (no Wi-Fi/MQTT here)

  if (txResult == 1) {
    Serial.println("OK");
  } else {
    Serial.printf("FAILED (code=%d)\\n", txResult);
  }
}

void setup() {
  Serial.begin(115200);
  delay(800);

  Serial.println();
  Serial.println("=== XIT 1-SENSOR TEST: SENSOR_01 (LoRa TX) ===");
  Serial.printf(
    "Pins: SCK=%d MISO=%d MOSI=%d NSS=%d RST=%d DIO0=%d\\n",
    LORA_SCK_PIN,
    LORA_MISO_PIN,
    LORA_MOSI_PIN,
    LORA_NSS_PIN,
    LORA_RST_PIN,
    LORA_DIO0_PIN
  );

  SPI.begin(LORA_SCK_PIN, LORA_MISO_PIN, LORA_MOSI_PIN, LORA_NSS_PIN);
  LoRa.setPins(LORA_NSS_PIN, LORA_RST_PIN, LORA_DIO0_PIN);

  if (!LoRa.begin(LORA_FREQUENCY_HZ)) {
    Serial.println("[ERROR] LoRa.begin() failed. Verify RA-02 power (3.3V) and pin wiring.");
    g_loraReady = false;
    return;
  }

  LoRa.setSpreadingFactor(LORA_SPREADING_FACTOR);
  LoRa.setSignalBandwidth(LORA_SIGNAL_BANDWIDTH);
  LoRa.setCodingRate4(LORA_CODING_RATE_DENOM);
  LoRa.setSyncWord(LORA_SYNC_WORD);
  LoRa.setTxPower(LORA_TX_POWER_DBM);
  LoRa.enableCrc();

  g_loraReady = true;
  Serial.printf("LoRa ready @ %.0f Hz, SF%d, CRC=ON\\n", (double)LORA_FREQUENCY_HZ, LORA_SPREADING_FACTOR);

  // Send first test packet immediately, then repeat every TX_INTERVAL_MS.
  g_lastTxMs = millis();
  sendDummyTelemetry();
}

void loop() {
  if (!g_loraReady) {
    delay(1000);
    return;
  }

  const unsigned long now = millis();
  if (now - g_lastTxMs >= TX_INTERVAL_MS) {
    g_lastTxMs = now;
    sendDummyTelemetry();
  }
}
`;
}

export function generateMasterConfigH(config: BridgeConfig): string {
  const { pins, lora, mqtt, pinsConfirmed } = config;
  return `#ifndef XIT_TEST_MASTER_CONFIG_H
#define XIT_TEST_MASTER_CONFIG_H

// Standalone XIT 1-Sensor LoRa -> MQTT Bridge Configuration (MASTER_MQTT)
// Isolated test sketch — do NOT store Wi-Fi credentials in this file.
// Copy secrets.h.example to secrets.h (gitignored) for local Wi-Fi SSID/password.

#define EXPECTED_SENSOR_ID "${lora.sensorId}"

// -----------------------------------------------------------------------------
// ESP32-C3 <-> Ai-Thinker RA-02 (SX1278) Pin Assignment
// -----------------------------------------------------------------------------
${buildPinHeaderComment(pinsConfirmed)}
#define LORA_SCK_PIN  ${pins.sck}
#define LORA_MISO_PIN ${pins.miso}
#define LORA_MOSI_PIN ${pins.mosi}
#define LORA_NSS_PIN  ${pins.nss}
#define LORA_RST_PIN  ${pins.rst}
#define LORA_DIO0_PIN ${pins.dio0}

// -----------------------------------------------------------------------------
// LoRa Radio Configuration (must match SENSOR_01/config.h exactly)
// -----------------------------------------------------------------------------
#define LORA_FREQUENCY_HZ       ${formatFrequencyLiteral(lora.frequencyHz)}
#define LORA_SPREADING_FACTOR   ${lora.spreadingFactor}
#define LORA_SIGNAL_BANDWIDTH   ${formatBandwidthLiteral(lora.signalBandwidthHz)}
#define LORA_CODING_RATE_DENOM  ${lora.codingRateDenom}
#define LORA_SYNC_WORD          ${lora.syncWordHex}

// -----------------------------------------------------------------------------
// Laptop Mosquitto MQTT Broker Configuration
// -----------------------------------------------------------------------------
#define MQTT_BROKER_IP "${mqtt.brokerIp}" // Replace with laptop Wi-Fi IP (hostname -I)
#define MQTT_PORT ${mqtt.port}

#define MQTT_CLIENT_ID "${mqtt.clientId}"

#define MQTT_TOPIC "${mqtt.telemetryTopic}"
#define MQTT_STATUS_TOPIC "${mqtt.statusTopic}"

// Non-blocking reconnect intervals (keeps LoRa RX running during outages)
#define WIFI_RECONNECT_INTERVAL_MS ${mqtt.wifiReconnectIntervalMs}UL
#define MQTT_RECONNECT_INTERVAL_MS ${mqtt.reconnectIntervalMs}UL

#endif // XIT_TEST_MASTER_CONFIG_H
`;
}

export function generateMasterSecretsExample(): string {
  return `#ifndef XIT_TEST_SECRETS_H
#define XIT_TEST_SECRETS_H

// Copy this file to "secrets.h" inside MASTER_MQTT/ before compiling.
// Do NOT commit secrets.h to Git.

#define WIFI_SSID "YOUR_2_4GHZ_WIFI_SSID"
#define WIFI_PASSWORD "YOUR_WIFI_PASSWORD"

#endif // XIT_TEST_SECRETS_H
`;
}

export function generateMasterIno(): string {
  return `/*
 * XIT — Basic MQTT + LoRa Bridge Test
 * Sketch: MASTER_MQTT (LoRa RX -> Wi-Fi -> Laptop Mosquitto MQTT)
 *
 * Board:  ESP32-C3 + Ai-Thinker RA-02 (SX1278)
 * Notes:  Non-blocking Wi-Fi and MQTT state handling.
 *         LoRa reception keeps running even when Wi-Fi or MQTT is disconnected.
 *         Publishes QoS 0, retain=false.
 *         No cloud services, no database, no production AES-CCM keys.
 */

#include <SPI.h>
#include <LoRa.h>
#include <WiFi.h>
#include <PubSubClient.h>
#include "config.h"

#if __has_include("secrets.h")
#include "secrets.h"
#else
#error "Missing MASTER_MQTT/secrets.h. Copy secrets.h.example to secrets.h and set your 2.4 GHz Wi-Fi credentials."
#endif

struct TelemetryPacket {
  char deviceId[24];
  unsigned long sequence;
  float temperature;
  int humidity;
  int fillLevel;
};

static WiFiClient g_wifiClient;
static PubSubClient g_mqttClient(g_wifiClient);

static bool g_loraReady = false;
static bool g_wasWifiConnected = false;
static bool g_wasMqttConnected = false;
static bool g_pendingWifiStatus = false;

static unsigned long g_lastWifiAttemptMs = 0;
static unsigned long g_lastMqttAttemptMs = 0;

static void publishStatus(const char* statusText) {
  Serial.printf("[STATUS] %s\\n", statusText);
  if (g_mqttClient.connected()) {
    // PubSubClient publish(topic, payload, retained) uses QoS 0.
    const bool ok = g_mqttClient.publish(MQTT_STATUS_TOPIC, statusText, false);
    if (!ok) {
      Serial.println("[MQTT] Failed to publish status message.");
    }
  }
}

static void handleWifiNonBlocking() {
  const bool connected = (WiFi.status() == WL_CONNECTED);

  if (connected && !g_wasWifiConnected) {
    g_wasWifiConnected = true;
    g_pendingWifiStatus = true;
    Serial.printf("[WIFI] Connected. IP=%s\\n", WiFi.localIP().toString().c_str());
    return;
  }

  if (!connected && g_wasWifiConnected) {
    g_wasWifiConnected = false;
    g_pendingWifiStatus = false;
    if (g_wasMqttConnected) {
      g_wasMqttConnected = false;
      Serial.println("[STATUS] MQTT_DISCONNECTED");
    }
    Serial.println("[WIFI] Disconnected.");
  }

  if (!connected) {
    const unsigned long now = millis();
    if (now - g_lastWifiAttemptMs >= WIFI_RECONNECT_INTERVAL_MS) {
      g_lastWifiAttemptMs = now;
      Serial.printf("[WIFI] Connecting to SSID \\"%s\\"...\\n", WIFI_SSID);
      WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
    }
  }
}

static void handleMqttNonBlocking() {
  if (WiFi.status() != WL_CONNECTED) {
    return;
  }

  const bool connected = g_mqttClient.connected();

  if (connected) {
    g_mqttClient.loop();
    if (!g_wasMqttConnected) {
      g_wasMqttConnected = true;
      if (g_pendingWifiStatus) {
        g_pendingWifiStatus = false;
        publishStatus("WIFI_CONNECTED");
      }
      publishStatus("MQTT_CONNECTED");
    }
    return;
  }

  if (g_wasMqttConnected) {
    g_wasMqttConnected = false;
    Serial.println("[STATUS] MQTT_DISCONNECTED");
  }

  // Attempt reconnect only on timer expiry so LoRa polling never stalls every loop.
  const unsigned long now = millis();
  if (now - g_lastMqttAttemptMs >= MQTT_RECONNECT_INTERVAL_MS) {
    g_lastMqttAttemptMs = now;
    Serial.printf("[MQTT] Connecting to %s:%d as %s...\\n", MQTT_BROKER_IP, MQTT_PORT, MQTT_CLIENT_ID);

    // Note: Keep socket timeout short (set in setup) so connect() stays responsive.
    if (g_mqttClient.connect(MQTT_CLIENT_ID)) {
      g_wasMqttConnected = true;
      if (g_pendingWifiStatus) {
        g_pendingWifiStatus = false;
        publishStatus("WIFI_CONNECTED");
      }
      publishStatus("MQTT_CONNECTED");
    } else {
      Serial.printf("[MQTT] Connect failed (state=%d). LoRa RX continues.\\n", g_mqttClient.state());
    }
  }
}

static bool parseUnsignedLongStrict(const char* text, unsigned long* outValue) {
  if (!text || text[0] == '\\0') return false;
  char* endPtr = nullptr;
  const unsigned long val = strtoul(text, &endPtr, 10);
  if (endPtr == text || *endPtr != '\\0') return false;
  *outValue = val;
  return true;
}

static bool parseIntStrict(const char* text, int* outValue) {
  if (!text || text[0] == '\\0') return false;
  char* endPtr = nullptr;
  const long val = strtol(text, &endPtr, 10);
  if (endPtr == text || *endPtr != '\\0') return false;
  *outValue = static_cast<int>(val);
  return true;
}

static bool parseFloatStrict(const char* text, float* outValue) {
  if (!text || text[0] == '\\0') return false;
  char* endPtr = nullptr;
  const float val = strtof(text, &endPtr);
  if (endPtr == text || *endPtr != '\\0') return false;
  *outValue = val;
  return true;
}

static bool parseSensorCsv(const char* raw, TelemetryPacket* out) {
  if (!raw || !out) return false;

  char copy[96];
  strncpy(copy, raw, sizeof(copy) - 1);
  copy[sizeof(copy) - 1] = '\\0';

  char* fields[5] = {nullptr, nullptr, nullptr, nullptr, nullptr};
  int count = 0;

  char* token = strtok(copy, ",");
  while (token != nullptr && count < 5) {
    fields[count++] = token;
    token = strtok(nullptr, ",");
  }

  if (count != 5 || token != nullptr) {
    return false;
  }

  if (strcmp(fields[0], EXPECTED_SENSOR_ID) != 0) {
    return false;
  }

  unsigned long seq = 0;
  float temp = 0.0f;
  int hum = 0;
  int fill = 0;

  if (!parseUnsignedLongStrict(fields[1], &seq) || seq < 1) return false;
  if (!parseFloatStrict(fields[2], &temp)) return false;
  if (!parseIntStrict(fields[3], &hum) || hum < 0 || hum > 100) return false;
  if (!parseIntStrict(fields[4], &fill) || fill < 0 || fill > 100) return false;

  strncpy(out->deviceId, fields[0], sizeof(out->deviceId) - 1);
  out->deviceId[sizeof(out->deviceId) - 1] = '\\0';
  out->sequence = seq;
  out->temperature = temp;
  out->humidity = hum;
  out->fillLevel = fill;
  return true;
}

static void publishTelemetryJson(const TelemetryPacket& pkt) {
  if (!g_mqttClient.connected()) {
    Serial.printf("[MQTT] Offline — skipped publish for seq=%lu (LoRa RX OK)\\n", pkt.sequence);
    return;
  }

  char json[224];
  const int written = snprintf(
    json,
    sizeof(json),
    "{\\"device_id\\":\\"%s\\",\\"sequence\\":%lu,\\"temperature\\":%.1f,\\"humidity\\":%d,\\"fill_level\\":%d,\\"source\\":\\"LoRa\\",\\"master\\":\\"%s\\"}",
    pkt.deviceId,
    pkt.sequence,
    pkt.temperature,
    pkt.humidity,
    pkt.fillLevel,
    MQTT_CLIENT_ID
  );

  if (written <= 0 || written >= static_cast<int>(sizeof(json))) {
    Serial.println("[ERROR] JSON buffer overflow.");
    return;
  }

  // PubSubClient publishes QoS 0; third argument false = retain=false.
  const bool ok = g_mqttClient.publish(MQTT_TOPIC, json, false);
  if (ok) {
    Serial.printf("[MQTT TX] %s -> %s\\n", MQTT_TOPIC, json);
  } else {
    Serial.printf("[MQTT TX] FAILED for seq=%lu\\n", pkt.sequence);
  }
}

static void pollLoRaNonBlocking() {
  if (!g_loraReady) {
    return;
  }

  // Note: With LoRa.enableCrc() active on SX1278, packets failing hardware CRC
  // are automatically discarded by the radio (PayloadCrcError IRQ).
  const int packetSize = LoRa.parsePacket();
  if (packetSize <= 0) {
    return;
  }

  char raw[96];
  int idx = 0;
  while (LoRa.available() && idx < static_cast<int>(sizeof(raw) - 1)) {
    raw[idx++] = static_cast<char>(LoRa.read());
  }
  raw[idx] = '\\0';

  // Flush any excess bytes beyond buffer capacity.
  while (LoRa.available()) {
    LoRa.read();
  }

  const int rssi = LoRa.packetRssi();
  const float snr = LoRa.packetSnr();
  Serial.printf("[LORA RX] bytes=%d rssi=%d snr=%.1f raw=\\"%s\\"\\n", packetSize, rssi, snr, raw);

  TelemetryPacket pkt;
  if (!parseSensorCsv(raw, &pkt)) {
    Serial.println("[PARSE] Dropped invalid/unexpected packet.");
    return;
  }

  Serial.printf(
    "[PARSE OK] id=%s seq=%lu temp=%.1f hum=%d fill=%d\\n",
    pkt.deviceId,
    pkt.sequence,
    pkt.temperature,
    pkt.humidity,
    pkt.fillLevel
  );

  publishTelemetryJson(pkt);
}

void setup() {
  Serial.begin(115200);
  delay(800);

  Serial.println();
  Serial.println("=== XIT 1-SENSOR TEST: MASTER_MQTT (LoRa RX -> MQTT) ===");
  Serial.printf(
    "Pins: SCK=%d MISO=%d MOSI=%d NSS=%d RST=%d DIO0=%d\\n",
    LORA_SCK_PIN,
    LORA_MISO_PIN,
    LORA_MOSI_PIN,
    LORA_NSS_PIN,
    LORA_RST_PIN,
    LORA_DIO0_PIN
  );

  // 1. Initialize LoRa first so reception starts immediately.
  SPI.begin(LORA_SCK_PIN, LORA_MISO_PIN, LORA_MOSI_PIN, LORA_NSS_PIN);
  LoRa.setPins(LORA_NSS_PIN, LORA_RST_PIN, LORA_DIO0_PIN);

  if (!LoRa.begin(LORA_FREQUENCY_HZ)) {
    Serial.println("[ERROR] LoRa.begin() failed. Verify RA-02 power (3.3V) and pin wiring.");
    g_loraReady = false;
  } else {
    LoRa.setSpreadingFactor(LORA_SPREADING_FACTOR);
    LoRa.setSignalBandwidth(LORA_SIGNAL_BANDWIDTH);
    LoRa.setCodingRate4(LORA_CODING_RATE_DENOM);
    LoRa.setSyncWord(LORA_SYNC_WORD);
    LoRa.enableCrc();
    g_loraReady = true;
    Serial.printf("LoRa ready @ %.0f Hz, SF%d, CRC=ON\\n", (double)LORA_FREQUENCY_HZ, LORA_SPREADING_FACTOR);
  }

  // 2. Configure Wi-Fi + MQTT without blocking setup().
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  g_lastWifiAttemptMs = millis();

  g_wifiClient.setTimeout(2); // Keep TCP connect timeout short (seconds)
  g_mqttClient.setServer(MQTT_BROKER_IP, MQTT_PORT);
  g_mqttClient.setSocketTimeout(2);
  g_mqttClient.setKeepAlive(15);
  g_mqttClient.setBufferSize(320); // Accommodate JSON payload cleanly
  g_lastMqttAttemptMs = millis();
}

void loop() {
  // Always poll LoRa first so network retries cannot starve radio reception.
  pollLoRaNonBlocking();

  handleWifiNonBlocking();
  handleMqttNonBlocking();
}
`;
}

export function generateGitignore(): string {
  return `# Local Wi-Fi credentials — never commit to Git
MASTER_MQTT/secrets.h

# Arduino CLI build artifacts
build/
*.bin
*.elf
*.map
`;
}

export function generateLibrariesMd(): string {
  return `# Required Libraries & Toolchain

Target toolchain specified for this standalone test:

- **Arduino CLI**: 1.6.1
- **Platform**: ESP32 Arduino Core 3.3.7 (\`esp32:esp32\`)
- **Board FQBN**: \`esp32:esp32:esp32c3\`

## Arduino Libraries

| Library | Used By | Purpose | Recommended Install |
| --- | --- | --- | --- |
| \`SPI\` | SENSOR_01, MASTER_MQTT | Built-in ESP32 SPI bus driver for RA-02 SX1278 | Bundled with ESP32 Core 3.3.7 |
| \`WiFi\` | MASTER_MQTT only | Built-in ESP32 2.4 GHz station client | Bundled with ESP32 Core 3.3.7 |
| \`LoRa\` (by Sandeep Mistry) | SENSOR_01, MASTER_MQTT | SX1278 SPI radio control + hardware CRC | \`arduino-cli lib install "LoRa"\` (commonly v0.8.0) |
| \`PubSubClient\` (by Nick O'Leary) | MASTER_MQTT only | Lightweight MQTT v3.1.1 QoS 0 publisher | \`arduino-cli lib install "PubSubClient"\` (commonly v2.8) |

> **Note**: Check exact installed versions on your Linux laptop with:
> \`\`\`bash
> arduino-cli version
> arduino-cli core list
> arduino-cli lib list
> \`\`\`
> Do not modify or upgrade libraries required by your existing XIT production repository if pinned.

## Linux Laptop Packages

- \`mosquitto\` — Local MQTT broker
- \`mosquitto-clients\` — CLI subscriber/publisher (\`mosquitto_sub\`, \`mosquitto_pub\`)
`;
}

export function buildCliCommands(config: BridgeConfig) {
  const { projectDir, fqbn, sensorPort, masterPort } = config.toolchain;
  const { brokerIp, port } = config.mqtt;

  return {
    installMosquitto: `sudo apt update\nsudo apt install -y mosquitto mosquitto-clients`,
    findIp: `hostname -I`,
    mosquittoConfig: `# /etc/mosquitto/conf.d/xit-test.conf\n# Trusted local test network ONLY — remove or restrict after testing.\nlistener ${port} 0.0.0.0\nallow_anonymous true`,
    restartMosquitto: `sudo systemctl restart mosquitto\nsudo systemctl status mosquitto --no-pager`,
    subscribe: `mosquitto_sub -h ${brokerIp} -p ${port} -t 'xit/#' -v`,
    checkToolchain: `arduino-cli version\narduino-cli core list\narduino-cli lib list`,
    compileSensor: `arduino-cli compile --fqbn ${fqbn} ${projectDir}/SENSOR_01`,
    compileMaster: `arduino-cli compile --fqbn ${fqbn} ${projectDir}/MASTER_MQTT`,
    uploadSensor: `# AUTHORIZE BEFORE RUNNING\narduino-cli upload -p ${sensorPort} --fqbn ${fqbn} ${projectDir}/SENSOR_01`,
    uploadMaster: `# AUTHORIZE BEFORE RUNNING\narduino-cli upload -p ${masterPort} --fqbn ${fqbn} ${projectDir}/MASTER_MQTT`,
    monitorSensor: `arduino-cli monitor -p ${sensorPort} -c baudrate=115200`,
    monitorMaster: `arduino-cli monitor -p ${masterPort} -c baudrate=115200`,
  };
}

export function generateReadmeMd(config: BridgeConfig): string {
  const cmds = buildCliCommands(config);
  const { pins, pinsConfirmed, lora, mqtt } = config;
  const pinStatus = pinsConfirmed
    ? 'USER CONFIRMED in workbench'
    : 'UNVERIFIED PLACEHOLDER — Confirm against your existing XIT wiring before flashing';

  return `# XIT_MQTT_1SENSOR_TEST

Standalone, isolated hardware communication test:

**SENSOR_01 → LoRa (SX1278) → MASTER_MQTT (ESP32-C3) → Wi-Fi → Laptop Mosquitto Broker**

This project is completely separate from XIT production firmware. It contains no production AES-CCM keys, no NVS modifications, no cloud services, and no database.

## Project Structure

\`\`\`text
XIT_MQTT_1SENSOR_TEST/
├── SENSOR_01/
│   ├── SENSOR_01.ino
│   └── config.h
├── MASTER_MQTT/
│   ├── MASTER_MQTT.ino
│   ├── config.h
│   └── secrets.h.example   (copy to secrets.h locally — gitignored)
├── .gitignore
├── README.md
└── libraries.md
\`\`\`

## Hardware Pin Mapping Status

Status: **${pinStatus}**

| RA-02 Pin | ESP32-C3 GPIO |
| --- | --- |
| SCK | GPIO ${pins.sck} |
| MISO | GPIO ${pins.miso} |
| MOSI | GPIO ${pins.mosi} |
| NSS / CS | GPIO ${pins.nss} |
| RESET | GPIO ${pins.rst} |
| DIO0 | GPIO ${pins.dio0} |
| VCC | 3.3V (do NOT use 5V) |
| GND | GND |

LoRa parameters (identical on both sketches):
- Frequency: \`${formatFrequencyLiteral(lora.frequencyHz)}\` Hz
- Spreading Factor: \`SF${lora.spreadingFactor}\`
- Bandwidth: \`${formatBandwidthLiteral(lora.signalBandwidthHz)}\` Hz
- Coding Rate: \`4/${lora.codingRateDenom}\`
- Sync Word: \`${lora.syncWordHex}\`
- CRC: Enabled (\`LoRa.enableCrc()\`)

## 1. Prepare Wi-Fi Credentials (Never Commit)

\`\`\`bash
cp ${config.toolchain.projectDir}/MASTER_MQTT/secrets.h.example ${config.toolchain.projectDir}/MASTER_MQTT/secrets.h
nano ${config.toolchain.projectDir}/MASTER_MQTT/secrets.h
\`\`\`

Set your 2.4 GHz \`WIFI_SSID\` and \`WIFI_PASSWORD\`, and verify \`MQTT_BROKER_IP\` in \`MASTER_MQTT/config.h\` matches your laptop Wi-Fi IP (currently \`${mqtt.brokerIp}\`).

## 2. Laptop MQTT Broker (Linux / Mosquitto)

Install Mosquitto:
\`\`\`bash
${cmds.installMosquitto}
\`\`\`

Find your laptop's Wi-Fi IP:
\`\`\`bash
${cmds.findIp}
\`\`\`

Minimal test config (trusted local test LAN only):
\`\`\`text
${cmds.mosquittoConfig}
\`\`\`

Restart and verify Mosquitto:
\`\`\`bash
${cmds.restartMosquitto}
\`\`\`

Subscribe to all XIT test topics:
\`\`\`bash
${cmds.subscribe}
\`\`\`

## 3. Verify Toolchain & Compile Both Sketches Independently

\`\`\`bash
${cmds.checkToolchain}
\`\`\`

Compile SENSOR_01:
\`\`\`bash
${cmds.compileSensor}
\`\`\`

Compile MASTER_MQTT:
\`\`\`bash
${cmds.compileMaster}
\`\`\`

> **Status**: Generated in a web workbench without access to your local \`arduino-cli\` 1.6.1 toolchain or physical hardware. Compilation and RF/MQTT communication must be verified on your Linux laptop.

## 4. Simple Test Procedure

1. Start Mosquitto on your laptop.
2. Start the MQTT subscriber (\`mosquitto_sub -h ${mqtt.brokerIp} -p ${mqtt.port} -t 'xit/#' -v\`).
3. Upload \`SENSOR_01\` firmware **after confirming wiring and authorizing flash**.
4. Upload \`MASTER_MQTT\` firmware **after confirming wiring, secrets.h, and authorizing flash**.
5. Sensor 01 sends dummy CSV packets over LoRa every ${lora.txIntervalMs / 1000} seconds.
6. Master receives packets, validates hardware CRC, and decodes CSV fields.
7. Master connects to your 2.4 GHz Wi-Fi network.
8. Master publishes status (\`WIFI_CONNECTED\`, \`MQTT_CONNECTED\`, \`MQTT_DISCONNECTED\`) and telemetry JSON (QoS 0, \`retain=false\`).
9. Laptop terminal displays the received JSON telemetry.

Authorized upload commands (adjust serial ports if different):
\`\`\`bash
${cmds.uploadSensor}
${cmds.uploadMaster}
\`\`\`

Serial monitor commands:
\`\`\`bash
${cmds.monitorSensor}
${cmds.monitorMaster}
\`\`\`

## 5. Expected MQTT Output

Status topic (\`${mqtt.statusTopic}\`):
\`\`\`text
${mqtt.statusTopic} WIFI_CONNECTED
${mqtt.statusTopic} MQTT_CONNECTED
\`\`\`

Telemetry topic (\`${mqtt.telemetryTopic}\`):
\`\`\`json
{
  "device_id": "${lora.sensorId}",
  "sequence": 1,
  "temperature": 28.5,
  "humidity": 62,
  "fill_level": 75,
  "source": "LoRa",
  "master": "${mqtt.clientId}"
}
\`\`\`

## 6. Success Criteria

- Sensor 01 transmits successfully over LoRa.
- Master receives valid packets.
- Master connects to Wi-Fi.
- Master connects to MQTT broker.
- Laptop receives MQTT status messages.
- Laptop receives Sensor 01 JSON telemetry.
- Sequence numbers increase correctly.
- Stopping Mosquitto does **not** stop LoRa reception on Master serial.
`;
}

export function generateProjectFiles(config: BridgeConfig): GeneratedFile[] {
  return [
    {
      path: 'SENSOR_01/SENSOR_01.ino',
      name: 'SENSOR_01.ino',
      folder: 'SENSOR_01',
      language: 'cpp',
      summary: 'LoRa-only transmitter sending dummy CSV telemetry with CRC enabled.',
      content: generateSensorIno(config),
    },
    {
      path: 'SENSOR_01/config.h',
      name: 'config.h',
      folder: 'SENSOR_01',
      language: 'cpp',
      summary: 'RA-02 SPI/GPIO pins, LoRa radio parameters, and SENSOR_01 interval.',
      content: generateSensorConfigH(config),
    },
    {
      path: 'MASTER_MQTT/MASTER_MQTT.ino',
      name: 'MASTER_MQTT.ino',
      folder: 'MASTER_MQTT',
      language: 'cpp',
      summary: 'Non-blocking LoRa receiver forwarding decoded CSV packets to MQTT as JSON.',
      content: generateMasterIno(),
    },
    {
      path: 'MASTER_MQTT/config.h',
      name: 'config.h',
      folder: 'MASTER_MQTT',
      language: 'cpp',
      summary: 'Matching LoRa settings, broker IP/port, client ID, and MQTT topics.',
      content: generateMasterConfigH(config),
    },
    {
      path: 'MASTER_MQTT/secrets.h.example',
      name: 'secrets.h.example',
      folder: 'MASTER_MQTT',
      language: 'cpp',
      summary: 'Local Wi-Fi credentials template (copy to gitignored secrets.h).',
      content: generateMasterSecretsExample(),
    },
    {
      path: '.gitignore',
      name: '.gitignore',
      folder: 'root',
      language: 'text',
      summary: 'Prevents committing secrets.h and Arduino build artifacts.',
      content: generateGitignore(),
    },
    {
      path: 'README.md',
      name: 'README.md',
      folder: 'root',
      language: 'markdown',
      summary: 'Mosquitto setup, arduino-cli build commands, test procedure, and checklist.',
      content: generateReadmeMd(config),
    },
    {
      path: 'libraries.md',
      name: 'libraries.md',
      folder: 'root',
      language: 'markdown',
      summary: 'Required Arduino Core 3.3.7 libraries and Linux broker packages.',
      content: generateLibrariesMd(),
    },
  ];
}
