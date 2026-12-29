import type { BridgeConfig, ChecklistItem, ValidationIssue } from './types';

export const DEFAULT_CONFIG: BridgeConfig = {
  pinsConfirmed: false,
  pins: {
    sck: 4,
    miso: 5,
    mosi: 6,
    nss: 7,
    rst: 3,
    dio0: 2,
  },
  lora: {
    frequencyHz: 433_000_000,
    spreadingFactor: 7,
    signalBandwidthHz: 125_000,
    codingRateDenom: 5,
    syncWordHex: '0x12',
    txPowerDbm: 14,
    txIntervalMs: 5000,
    sensorId: 'SENSOR_01',
  },
  mqtt: {
    brokerIp: '192.168.1.100',
    port: 1883,
    clientId: 'XIT-MASTER-0101',
    telemetryTopic: 'xit/test/telemetry/SENSOR_01',
    statusTopic: 'xit/test/master/status',
    reconnectIntervalMs: 5000,
    wifiReconnectIntervalMs: 10000,
  },
  toolchain: {
    fqbn: 'esp32:esp32:esp32c3',
    sensorPort: '/dev/ttyACM0',
    masterPort: '/dev/ttyACM1',
    projectDir: '~/Documents/XIT_MQTT_1SENSOR_TEST',
  },
};

export const SUCCESS_CHECKLIST: ChecklistItem[] = [
  {
    id: 'sensor-tx',
    label: 'Sensor 01 transmits over LoRa',
    detail: 'USB serial on SENSOR_01 prints TX OK and incrementing sequence numbers every 5 s.',
  },
  {
    id: 'master-rx',
    label: 'Master receives valid LoRa packets',
    detail: 'USB serial on MASTER_MQTT prints parsed fields with CRC validation enabled.',
  },
  {
    id: 'wifi-connect',
    label: 'Master connects to 2.4 GHz Wi-Fi',
    detail: 'Serial monitor displays the assigned local IP and sends WIFI_CONNECTED status.',
  },
  {
    id: 'mqtt-connect',
    label: 'Master connects to laptop Mosquitto broker',
    detail: 'Serial monitor confirms MQTT connection on port 1883 without blocking LoRa.',
  },
  {
    id: 'status-rx',
    label: 'Laptop receives MQTT status messages',
    detail: 'mosquitto_sub displays WIFI_CONNECTED and MQTT_CONNECTED on xit/test/master/status.',
  },
  {
    id: 'telemetry-rx',
    label: 'Laptop receives Sensor 01 JSON telemetry',
    detail: 'mosquitto_sub displays JSON matching device_id, sequence, temperature, humidity, fill_level.',
  },
  {
    id: 'seq-increment',
    label: 'Sequence numbers increase monotonically',
    detail: 'Confirm consecutive sequence values (1, 2, 3...) match between Sensor and laptop.',
  },
  {
    id: 'disconnect-resilience',
    label: 'MQTT disconnect does not stop LoRa reception',
    detail: 'Stop Mosquitto temporarily and confirm Master serial continues printing incoming LoRa packets.',
  },
];

const ESP32C3_STRAPPING_PINS = new Set([2, 8, 9]);
const ESP32C3_USB_PINS = new Set([18, 19]);
const ESP32C3_FLASH_PINS = new Set([12, 13, 14, 15, 16, 17]);

function isValidIpv4OrHost(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(trimmed);
  if (ipv4Match) {
    return ipv4Match.slice(1).every((octet) => {
      const n = Number(octet);
      return n >= 0 && n <= 255;
    });
  }
  return /^[a-zA-Z0-9]([a-zA-Z0-9.-]*[a-zA-Z0-9])?$/.test(trimmed);
}

export function validateBridgeConfig(config: BridgeConfig): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (!config.pinsConfirmed) {
    issues.push({
      field: 'pinsConfirmed',
      severity: 'warning',
      message:
        'Pin assignments are unverified placeholders. Confirm SCK, MISO, MOSI, NSS, RST, and DIO0 against your existing XIT wiring before flashing.',
    });
  }

  const pinEntries: Array<[keyof BridgeConfig['pins'], string, number]> = [
    ['sck', 'SCK', config.pins.sck],
    ['miso', 'MISO', config.pins.miso],
    ['mosi', 'MOSI', config.pins.mosi],
    ['nss', 'NSS / CS', config.pins.nss],
    ['rst', 'RESET', config.pins.rst],
    ['dio0', 'DIO0', config.pins.dio0],
  ];

  const seen = new Map<number, string>();
  for (const [key, label, value] of pinEntries) {
    if (!Number.isInteger(value) || value < 0 || value > 21) {
      issues.push({
        field: `pins.${key}`,
        severity: 'error',
        message: `${label} must be a valid ESP32-C3 GPIO between 0 and 21.`,
      });
      continue;
    }

    if (seen.has(value)) {
      issues.push({
        field: `pins.${key}`,
        severity: 'error',
        message: `GPIO ${value} is assigned to both ${seen.get(value)} and ${label}.`,
      });
    } else {
      seen.set(value, label);
    }

    if (ESP32C3_FLASH_PINS.has(value)) {
      issues.push({
        field: `pins.${key}`,
        severity: 'error',
        message: `GPIO ${value} (${label}) is typically reserved for internal SPI flash on ESP32-C3 modules.`,
      });
    } else if (ESP32C3_USB_PINS.has(value)) {
      issues.push({
        field: `pins.${key}`,
        severity: 'warning',
        message: `GPIO ${value} (${label}) shares the native USB D-/D+ lines on ESP32-C3.`,
      });
    } else if (ESP32C3_STRAPPING_PINS.has(value)) {
      issues.push({
        field: `pins.${key}`,
        severity: 'warning',
        message: `GPIO ${value} (${label}) is an ESP32-C3 strapping pin. Verify boot behavior with your RA-02 board.`,
      });
    }
  }

  if (config.lora.frequencyHz < 410_000_000 || config.lora.frequencyHz > 525_000_000) {
    issues.push({
      field: 'lora.frequencyHz',
      severity: 'warning',
      message: 'Ai-Thinker RA-02 (SX1278) is specified for 410–525 MHz (commonly 433 MHz). Confirm module band.',
    });
  }

  if (config.lora.spreadingFactor < 6 || config.lora.spreadingFactor > 12) {
    issues.push({
      field: 'lora.spreadingFactor',
      severity: 'error',
      message: 'LoRa spreading factor must be between 6 and 12.',
    });
  }

  if (!/^0x[0-9a-fA-F]{1,2}$/.test(config.lora.syncWordHex.trim())) {
    issues.push({
      field: 'lora.syncWordHex',
      severity: 'error',
      message: 'Sync word must be a hex byte such as 0x12 or 0x34.',
    });
  }

  if (config.lora.txIntervalMs < 1000) {
    issues.push({
      field: 'lora.txIntervalMs',
      severity: 'warning',
      message: 'Intervals below 1000 ms may exceed local ISM duty-cycle limits.',
    });
  }

  if (!isValidIpv4OrHost(config.mqtt.brokerIp)) {
    issues.push({
      field: 'mqtt.brokerIp',
      severity: 'error',
      message: 'Enter a valid local IPv4 address or hostname for the Mosquitto broker.',
    });
  }

  if (!Number.isInteger(config.mqtt.port) || config.mqtt.port < 1 || config.mqtt.port > 65535) {
    issues.push({
      field: 'mqtt.port',
      severity: 'error',
      message: 'MQTT port must be between 1 and 65535.',
    });
  }

  if (!config.lora.sensorId.trim() || config.lora.sensorId.includes(',')) {
    issues.push({
      field: 'lora.sensorId',
      severity: 'error',
      message: 'Sensor ID must be non-empty and cannot contain commas.',
    });
  }

  if (!config.mqtt.clientId.trim()) {
    issues.push({
      field: 'mqtt.clientId',
      severity: 'error',
      message: 'MQTT client ID is required.',
    });
  }

  return issues;
}
