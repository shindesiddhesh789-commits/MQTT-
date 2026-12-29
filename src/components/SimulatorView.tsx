import { ArrowRight, Play, RotateCcw, Send, ShieldAlert, Square, Wifi, WifiOff } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  formatMqttJson,
  formatSensorCsv,
  generateDummyReading,
  parseSensorPacket,
} from '../lib/packetParser';
import type { BridgeConfig } from '../lib/types';

interface SimulatorViewProps {
  config: BridgeConfig;
}

interface LogLine {
  id: number;
  text: string;
  tone: 'default' | 'ok' | 'warn' | 'error';
}

export function SimulatorView({ config }: SimulatorViewProps) {
  const [mqttConnected, setMqttConnected] = useState(true);
  const [autoRunning, setAutoRunning] = useState(false);
  const [sequence, setSequence] = useState(0);
  const [loraReceivedCount, setLoraReceivedCount] = useState(0);
  const [mqttForwardedCount, setMqttForwardedCount] = useState(0);
  const [crcDroppedCount, setCrcDroppedCount] = useState(0);
  const [activeStage, setActiveStage] = useState<number | null>(null);

  const [serialLog, setSerialLog] = useState<LogLine[]>([
    { id: 1, text: '=== XIT 1-SENSOR TEST: MASTER_MQTT (SIMULATED PREVIEW) ===', tone: 'default' },
    { id: 2, text: `LoRa ready @ ${config.lora.frequencyHz} Hz, SF${config.lora.spreadingFactor}, CRC=ON`, tone: 'ok' },
    { id: 3, text: '[STATUS] WIFI_CONNECTED', tone: 'ok' },
    { id: 4, text: '[STATUS] MQTT_CONNECTED', tone: 'ok' },
  ]);

  const [brokerLog, setBrokerLog] = useState<LogLine[]>([
    { id: 1, text: `${config.mqtt.statusTopic} WIFI_CONNECTED`, tone: 'ok' },
    { id: 2, text: `${config.mqtt.statusTopic} MQTT_CONNECTED`, tone: 'ok' },
  ]);

  const nextLogId = useRef(10);
  const sequenceRef = useRef(0);
  const mqttConnectedRef = useRef(true);
  const serialContainerRef = useRef<HTMLDivElement>(null);
  const brokerContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    mqttConnectedRef.current = mqttConnected;
  }, [mqttConnected]);

  useEffect(() => {
    if (serialContainerRef.current) {
      serialContainerRef.current.scrollTop = serialContainerRef.current.scrollHeight;
    }
  }, [serialLog]);

  useEffect(() => {
    if (brokerContainerRef.current) {
      brokerContainerRef.current.scrollTop = brokerContainerRef.current.scrollHeight;
    }
  }, [brokerLog]);

  const appendSerial = useCallback((text: string, tone: LogLine['tone'] = 'default') => {
    const id = nextLogId.current++;
    setSerialLog((prev) => [...prev.slice(-29), { id, text, tone }]);
  }, []);

  const appendBroker = useCallback((text: string, tone: LogLine['tone'] = 'default') => {
    const id = nextLogId.current++;
    setBrokerLog((prev) => [...prev.slice(-29), { id, text, tone }]);
  }, []);

  const triggerPacket = useCallback(() => {
    const nextSeq = sequenceRef.current + 1;
    sequenceRef.current = nextSeq;
    setSequence(nextSeq);

    const reading = generateDummyReading(config.lora.sensorId, nextSeq);
    const csv = formatSensorCsv(reading);

    setActiveStage(1);
    window.setTimeout(() => setActiveStage(2), 160);
    window.setTimeout(() => setActiveStage(3), 320);

    appendSerial(`[LORA RX] bytes=${csv.length} rssi=-64 snr=8.2 raw="${csv}"`);

    const parsed = parseSensorPacket(csv, config.lora.sensorId);
    if (!parsed.ok) {
      appendSerial(`[PARSE] Dropped invalid packet: ${parsed.error}`, 'error');
      return;
    }

    setLoraReceivedCount((c) => c + 1);
    appendSerial(
      `[PARSE OK] id=${parsed.reading.deviceId} seq=${parsed.reading.sequence} temp=${parsed.reading.temperature.toFixed(1)} hum=${parsed.reading.humidity} fill=${parsed.reading.fillLevel}`,
      'ok'
    );

    if (mqttConnectedRef.current) {
      const compactJson = JSON.stringify({
        device_id: parsed.reading.deviceId,
        sequence: parsed.reading.sequence,
        temperature: parsed.reading.temperature,
        humidity: parsed.reading.humidity,
        fill_level: parsed.reading.fillLevel,
        source: 'LoRa',
        master: config.mqtt.clientId,
      });
      setMqttForwardedCount((c) => c + 1);
      window.setTimeout(() => setActiveStage(4), 480);
      appendSerial(`[MQTT TX] ${config.mqtt.telemetryTopic} -> ${compactJson}`, 'ok');
      appendBroker(
        `${config.mqtt.telemetryTopic}\n${formatMqttJson(parsed.reading, config.mqtt.clientId)}`,
        'ok'
      );
    } else {
      appendSerial(
        `[MQTT] Offline — skipped publish for seq=${parsed.reading.sequence} (LoRa RX OK)`,
        'warn'
      );
    }

    window.setTimeout(() => setActiveStage(null), 900);
  }, [appendBroker, appendSerial, config.lora.sensorId, config.mqtt.clientId, config.mqtt.telemetryTopic]);

  const handleBadCrc = () => {
    setCrcDroppedCount((c) => c + 1);
    setActiveStage(2);
    appendSerial('[LORA IRQ] PayloadCrcError — corrupted frame discarded by SX1278 CRC check.', 'error');
    window.setTimeout(() => setActiveStage(null), 700);
  };

  const handleToggleMqtt = () => {
    setMqttConnected((prev) => {
      const next = !prev;
      if (!next) {
        appendSerial('[STATUS] MQTT_DISCONNECTED', 'warn');
        appendSerial('[MQTT] Broker unreachable. LoRa RX continues without blocking.', 'warn');
        appendBroker(`${config.mqtt.statusTopic} MQTT_DISCONNECTED (simulated)`, 'warn');
      } else {
        appendSerial('[STATUS] MQTT_CONNECTED', 'ok');
        appendBroker(`${config.mqtt.statusTopic} MQTT_CONNECTED`, 'ok');
      }
      return next;
    });
  };

  const handleReset = () => {
    setAutoRunning(false);
    sequenceRef.current = 0;
    setSequence(0);
    setLoraReceivedCount(0);
    setMqttForwardedCount(0);
    setCrcDroppedCount(0);
    setMqttConnected(true);
    setActiveStage(null);
    setSerialLog([
      { id: nextLogId.current++, text: '=== XIT 1-SENSOR TEST: MASTER_MQTT (SIMULATED PREVIEW) ===', tone: 'default' },
      { id: nextLogId.current++, text: `LoRa ready @ ${config.lora.frequencyHz} Hz, SF${config.lora.spreadingFactor}, CRC=ON`, tone: 'ok' },
      { id: nextLogId.current++, text: '[STATUS] WIFI_CONNECTED', tone: 'ok' },
      { id: nextLogId.current++, text: '[STATUS] MQTT_CONNECTED', tone: 'ok' },
    ]);
    setBrokerLog([
      { id: nextLogId.current++, text: `${config.mqtt.statusTopic} WIFI_CONNECTED`, tone: 'ok' },
      { id: nextLogId.current++, text: `${config.mqtt.statusTopic} MQTT_CONNECTED`, tone: 'ok' },
    ]);
  };

  useEffect(() => {
    if (!autoRunning) return;
    const timer = window.setInterval(() => {
      triggerPacket();
    }, config.lora.txIntervalMs);
    return () => window.clearInterval(timer);
  }, [autoRunning, config.lora.txIntervalMs, triggerPacket]);

  const stages = [
    {
      index: 1,
      title: config.lora.sensorId,
      subtitle: 'ESP32-C3 LoRa TX',
      detail: `CSV every ${config.lora.txIntervalMs / 1000} s`,
    },
    {
      index: 2,
      title: 'RA-02 SX1278',
      subtitle: `${(config.lora.frequencyHz / 1_000_000).toFixed(0)} MHz · SF${config.lora.spreadingFactor}`,
      detail: 'Hardware CRC enabled',
    },
    {
      index: 3,
      title: 'MASTER_MQTT',
      subtitle: 'Non-blocking RX',
      detail: mqttConnected ? 'Wi-Fi + MQTT online' : 'LoRa RX active (MQTT down)',
    },
    {
      index: 4,
      title: 'Mosquitto Broker',
      subtitle: `${config.mqtt.brokerIp}:${config.mqtt.port}`,
      detail: mqttConnected ? 'QoS 0 · retain=false' : 'Disconnected',
    },
  ];

  const toneClass = (tone: LogLine['tone']) => {
    if (tone === 'ok') return 'text-teal-800';
    if (tone === 'warn') return 'text-amber-800';
    if (tone === 'error') return 'text-red-700';
    return 'text-slate-700';
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Simulated Bridge Flow Preview
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 max-w-3xl">
          Browser preview of the packet parsing, JSON formatting, and non-blocking MQTT disconnect
          behavior implemented in the sketches. These are simulated packets, not real hardware
          telemetry.
        </p>
      </div>

      <section
        aria-label="Bridge pipeline diagram"
        className="rounded-lg border border-slate-200 bg-white p-5 space-y-5"
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr] md:items-center">
          {stages.map((stage, idx) => {
            const isHighlighted = activeStage === stage.index;
            const isBrokerDown = stage.index === 4 && !mqttConnected;
            return (
              <div key={stage.index} className="contents">
                <div
                  className={`rounded-md border px-4 py-3 transition-colors ${
                    isBrokerDown
                      ? 'border-red-300 bg-red-50/70'
                      : isHighlighted
                        ? 'border-teal-600 bg-teal-50/60'
                        : 'border-slate-200 bg-slate-50/70'
                  }`}
                >
                  <div className="font-mono text-xs font-semibold text-slate-900 truncate">
                    {stage.title}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-600">{stage.subtitle}</div>
                  <div
                    className={`mt-1 text-[11px] font-medium ${
                      isBrokerDown ? 'text-red-700' : 'text-slate-500'
                    }`}
                  >
                    {stage.detail}
                  </div>
                </div>

                {idx < stages.length - 1 && (
                  <div className="hidden md:flex justify-center text-slate-400" aria-hidden="true">
                    <ArrowRight className="h-4 w-4" />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={triggerPacket}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Send Test Packet</span>
            </button>

            <button
              type="button"
              onClick={() => setAutoRunning((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              {autoRunning ? (
                <>
                  <Square className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Stop Auto</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Start Auto ({config.lora.txIntervalMs / 1000}s)</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleToggleMqtt}
              aria-pressed={!mqttConnected}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                mqttConnected
                  ? 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                  : 'border-red-300 bg-red-50 text-red-800 hover:bg-red-100'
              }`}
            >
              {mqttConnected ? (
                <>
                  <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Disconnect MQTT</span>
                </>
              ) : (
                <>
                  <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Reconnect MQTT</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleBadCrc}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Inject Bad CRC</span>
            </button>

            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 tabular-nums">
            <span>Last seq: <strong className="text-slate-900 font-mono">{sequence}</strong></span>
            <span>LoRa RX: <strong className="text-slate-900 font-mono">{loraReceivedCount}</strong></span>
            <span>MQTT TX: <strong className="text-slate-900 font-mono">{mqttForwardedCount}</strong></span>
            <span>CRC drops: <strong className="text-slate-900 font-mono">{crcDroppedCount}</strong></span>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
            <h2 className="font-mono text-xs font-semibold text-slate-900">
              MASTER_MQTT Serial Monitor (115200 baud)
            </h2>
            <span className="text-xs text-slate-500">Preview</span>
          </div>
          <div
            ref={serialContainerRef}
            data-testid="serial-log"
            className="code-scroll h-[320px] overflow-auto p-4 font-mono text-[12px] leading-5 space-y-1.5"
          >
            {serialLog.map((line) => (
              <div key={line.id} className={`whitespace-pre-wrap break-all ${toneClass(line.tone)}`}>
                {line.text}
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
            <h2 className="font-mono text-xs font-semibold text-slate-900 truncate">
              mosquitto_sub -h {config.mqtt.brokerIp} -p {config.mqtt.port} -t &apos;xit/#&apos; -v
            </h2>
            <span className={`text-xs font-medium shrink-0 ml-2 ${mqttConnected ? 'text-teal-700' : 'text-red-700'}`}>
              {mqttConnected ? 'Connected' : 'Disconnected'}
            </span>
          </div>
          <div
            ref={brokerContainerRef}
            data-testid="broker-log"
            className="code-scroll h-[320px] overflow-auto p-4 font-mono text-[12px] leading-5 space-y-2"
          >
            {brokerLog.map((line) => (
              <pre key={line.id} className={`whitespace-pre-wrap break-all ${toneClass(line.tone)}`}>
                {line.text}
              </pre>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
