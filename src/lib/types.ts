export interface PinConfig {
  sck: number;
  miso: number;
  mosi: number;
  nss: number;
  rst: number;
  dio0: number;
}

export interface LoraConfig {
  frequencyHz: number;
  spreadingFactor: number;
  signalBandwidthHz: number;
  codingRateDenom: number;
  syncWordHex: string;
  txPowerDbm: number;
  txIntervalMs: number;
  sensorId: string;
}

export interface MqttConfig {
  brokerIp: string;
  port: number;
  clientId: string;
  telemetryTopic: string;
  statusTopic: string;
  reconnectIntervalMs: number;
  wifiReconnectIntervalMs: number;
}

export interface ToolchainConfig {
  fqbn: string;
  sensorPort: string;
  masterPort: string;
  projectDir: string;
}

export interface BridgeConfig {
  pinsConfirmed: boolean;
  pins: PinConfig;
  lora: LoraConfig;
  mqtt: MqttConfig;
  toolchain: ToolchainConfig;
}

export interface GeneratedFile {
  path: string;
  name: string;
  folder: string;
  language: 'cpp' | 'markdown' | 'text';
  summary: string;
  content: string;
}

export interface ValidationIssue {
  field: string;
  severity: 'error' | 'warning';
  message: string;
}

export interface SensorReading {
  deviceId: string;
  sequence: number;
  temperature: number;
  humidity: number;
  fillLevel: number;
}

export interface MqttPayload {
  device_id: string;
  sequence: number;
  temperature: number;
  humidity: number;
  fill_level: number;
  source: 'LoRa';
  master: string;
}

export interface ChecklistItem {
  id: string;
  label: string;
  detail: string;
}
