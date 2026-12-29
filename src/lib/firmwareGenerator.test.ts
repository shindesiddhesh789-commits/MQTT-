import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CONFIG, validateBridgeConfig } from './config';
import { generateProjectFiles } from './firmwareGenerator';

test('generateProjectFiles outputs all required standalone files', () => {
  const files = generateProjectFiles(DEFAULT_CONFIG);
  const paths = files.map((f) => f.path);

  assert.ok(paths.includes('SENSOR_01/SENSOR_01.ino'));
  assert.ok(paths.includes('SENSOR_01/config.h'));
  assert.ok(paths.includes('MASTER_MQTT/MASTER_MQTT.ino'));
  assert.ok(paths.includes('MASTER_MQTT/config.h'));
  assert.ok(paths.includes('MASTER_MQTT/secrets.h.example'));
  assert.ok(paths.includes('.gitignore'));
  assert.ok(paths.includes('README.md'));
  assert.ok(paths.includes('libraries.md'));
});

test('SENSOR_01 firmware never imports WiFi or MQTT libraries and enables CRC', () => {
  const files = generateProjectFiles(DEFAULT_CONFIG);
  const sensorIno = files.find((f) => f.path === 'SENSOR_01/SENSOR_01.ino')!;

  assert.equal(sensorIno.content.includes('WiFi.h'), false);
  assert.equal(sensorIno.content.includes('PubSubClient.h'), false);
  assert.ok(sensorIno.content.includes('LoRa.enableCrc()'));
  assert.ok(sensorIno.content.includes('SPI.begin('));
});

test('MASTER_MQTT separates secrets, enables CRC, uses QoS 0 retain=false, and handles non-blocking reconnect', () => {
  const files = generateProjectFiles(DEFAULT_CONFIG);
  const masterIno = files.find((f) => f.path === 'MASTER_MQTT/MASTER_MQTT.ino')!;
  const masterConfig = files.find((f) => f.path === 'MASTER_MQTT/config.h')!;
  const gitignore = files.find((f) => f.path === '.gitignore')!;

  assert.ok(masterIno.content.includes('#include "secrets.h"'));
  assert.ok(masterIno.content.includes('LoRa.enableCrc()'));
  assert.ok(masterIno.content.includes('g_mqttClient.publish(MQTT_TOPIC, json, false)'));
  assert.ok(masterIno.content.includes('g_mqttClient.publish(MQTT_STATUS_TOPIC, statusText, false)'));
  assert.ok(masterIno.content.includes('WIFI_CONNECTED'));
  assert.ok(masterIno.content.includes('MQTT_CONNECTED'));
  assert.ok(masterIno.content.includes('MQTT_DISCONNECTED'));
  assert.equal(masterConfig.content.includes('WIFI_PASSWORD'), false);
  assert.ok(gitignore.content.includes('MASTER_MQTT/secrets.h'));
  assert.ok(masterConfig.content.includes('UNVERIFIED PLACEHOLDER PINS'));
});

test('custom config propagates into generated headers and clears unverified notice only when confirmed', () => {
  const custom = {
    ...DEFAULT_CONFIG,
    pinsConfirmed: true,
    pins: { ...DEFAULT_CONFIG.pins, nss: 10 },
    mqtt: { ...DEFAULT_CONFIG.mqtt, brokerIp: '192.168.1.42' },
  };
  const files = generateProjectFiles(custom);
  const sensorConfig = files.find((f) => f.path === 'SENSOR_01/config.h')!;
  const masterConfig = files.find((f) => f.path === 'MASTER_MQTT/config.h')!;

  assert.ok(sensorConfig.content.includes('#define LORA_NSS_PIN  10'));
  assert.ok(sensorConfig.content.includes('USER CONFIRMED'));
  assert.ok(masterConfig.content.includes('#define MQTT_BROKER_IP "192.168.1.42"'));
  assert.ok(masterConfig.content.includes('#define LORA_NSS_PIN  10'));
});

test('validateBridgeConfig catches duplicate GPIO pins, flash pins, and invalid broker IP', () => {
  const broken = {
    ...DEFAULT_CONFIG,
    pins: { ...DEFAULT_CONFIG.pins, sck: 5, miso: 5, dio0: 14 },
    mqtt: { ...DEFAULT_CONFIG.mqtt, brokerIp: '999.1.1.1' },
  };
  const issues = validateBridgeConfig(broken);
  const messages = issues.map((i) => i.message).join(' | ');

  assert.ok(messages.includes('assigned to both'));
  assert.ok(messages.includes('internal SPI flash'));
  assert.ok(messages.includes('valid local IPv4'));
});
