import type { MqttPayload, SensorReading } from './types';

export function generateDummyReading(deviceId: string, sequence: number): SensorReading {
  const step = Math.max(0, sequence - 1);
  const temperature = Number((28.5 + (step % 15) * 0.2).toFixed(1));
  const humidity = Math.max(35, 62 - (step % 12));
  const fillLevel = Math.max(10, 75 - ((step * 2) % 40));

  return {
    deviceId,
    sequence,
    temperature,
    humidity,
    fillLevel,
  };
}

export function formatSensorCsv(reading: SensorReading): string {
  return [
    reading.deviceId,
    String(reading.sequence),
    reading.temperature.toFixed(1),
    String(reading.humidity),
    String(reading.fillLevel),
  ].join(',');
}

export function parseSensorPacket(
  raw: string,
  expectedDeviceId: string
): { ok: true; reading: SensorReading } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: 'Empty payload' };
  }

  const parts = trimmed.split(',');
  if (parts.length !== 5) {
    return { ok: false, error: `Expected 5 CSV fields, got ${parts.length}` };
  }

  const [deviceId, seqStr, tempStr, humStr, fillStr] = parts.map((p) => p.trim());
  if (!deviceId || deviceId !== expectedDeviceId) {
    return { ok: false, error: `Unexpected device_id '${deviceId || 'empty'}'` };
  }

  if (!/^\d+$/.test(seqStr)) {
    return { ok: false, error: `Invalid sequence '${seqStr}'` };
  }
  const sequence = Number(seqStr);
  if (!Number.isSafeInteger(sequence) || sequence < 1) {
    return { ok: false, error: `Sequence out of range: '${seqStr}'` };
  }

  if (!/^-?\d+(\.\d+)?$/.test(tempStr)) {
    return { ok: false, error: `Invalid temperature '${tempStr}'` };
  }
  const temperature = Number(tempStr);

  if (!/^\d+$/.test(humStr)) {
    return { ok: false, error: `Invalid humidity '${humStr}'` };
  }
  const humidity = Number(humStr);
  if (humidity < 0 || humidity > 100) {
    return { ok: false, error: `Humidity out of range: ${humidity}` };
  }

  if (!/^\d+$/.test(fillStr)) {
    return { ok: false, error: `Invalid fill_level '${fillStr}'` };
  }
  const fillLevel = Number(fillStr);
  if (fillLevel < 0 || fillLevel > 100) {
    return { ok: false, error: `Fill level out of range: ${fillLevel}` };
  }

  return {
    ok: true,
    reading: {
      deviceId,
      sequence,
      temperature,
      humidity,
      fillLevel,
    },
  };
}

export function buildMqttPayload(reading: SensorReading, masterId: string): MqttPayload {
  return {
    device_id: reading.deviceId,
    sequence: reading.sequence,
    temperature: reading.temperature,
    humidity: reading.humidity,
    fill_level: reading.fillLevel,
    source: 'LoRa',
    master: masterId,
  };
}

export function formatMqttJson(reading: SensorReading, masterId: string): string {
  return JSON.stringify(buildMqttPayload(reading, masterId), null, 2);
}
