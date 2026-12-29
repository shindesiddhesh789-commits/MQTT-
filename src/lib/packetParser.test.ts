import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMqttPayload,
  formatSensorCsv,
  generateDummyReading,
  parseSensorPacket,
} from './packetParser';

test('generateDummyReading produces exact initial example packet format', () => {
  const r1 = generateDummyReading('SENSOR_01', 1);
  assert.equal(formatSensorCsv(r1), 'SENSOR_01,1,28.5,62,75');

  const r2 = generateDummyReading('SENSOR_01', 2);
  assert.equal(formatSensorCsv(r2), 'SENSOR_01,2,28.7,61,73');
});

test('parseSensorPacket decodes valid CSV packets strictly', () => {
  const res = parseSensorPacket('SENSOR_01,3,28.9,60,72', 'SENSOR_01');
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.deepEqual(res.reading, {
      deviceId: 'SENSOR_01',
      sequence: 3,
      temperature: 28.9,
      humidity: 60,
      fillLevel: 72,
    });
  }
});

test('parseSensorPacket rejects wrong device id, wrong field count, and out-of-range values', () => {
  assert.equal(parseSensorPacket('', 'SENSOR_01').ok, false);
  assert.equal(parseSensorPacket('SENSOR_02,1,28.5,62,75', 'SENSOR_01').ok, false);
  assert.equal(parseSensorPacket('SENSOR_01,1,28.5,62', 'SENSOR_01').ok, false);
  assert.equal(parseSensorPacket('SENSOR_01,0,28.5,62,75', 'SENSOR_01').ok, false);
  assert.equal(parseSensorPacket('SENSOR_01,1,28.5,105,75', 'SENSOR_01').ok, false);
  assert.equal(parseSensorPacket('SENSOR_01,1,28.5,62,101', 'SENSOR_01').ok, false);
  assert.equal(parseSensorPacket('SENSOR_01,abc,28.5,62,75', 'SENSOR_01').ok, false);
});

test('buildMqttPayload matches exact prompt JSON schema', () => {
  const payload = buildMqttPayload(
    {
      deviceId: 'SENSOR_01',
      sequence: 1,
      temperature: 28.5,
      humidity: 62,
      fillLevel: 75,
    },
    'XIT-MASTER-0101'
  );

  assert.deepEqual(payload, {
    device_id: 'SENSOR_01',
    sequence: 1,
    temperature: 28.5,
    humidity: 62,
    fill_level: 75,
    source: 'LoRa',
    master: 'XIT-MASTER-0101',
  });
});
