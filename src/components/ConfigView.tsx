import { AlertTriangle, RotateCcw } from 'lucide-react';
import { DEFAULT_CONFIG } from '../lib/config';
import type { BridgeConfig, ValidationIssue } from '../lib/types';

interface ConfigViewProps {
  config: BridgeConfig;
  issues: ValidationIssue[];
  onChange: (next: BridgeConfig) => void;
}

const PIN_FIELDS: Array<{ key: keyof BridgeConfig['pins']; label: string; ra02Pin: string }> = [
  { key: 'sck', label: 'SCK', ra02Pin: 'RA-02 Pin 12 (SCK)' },
  { key: 'miso', label: 'MISO', ra02Pin: 'RA-02 Pin 13 (MISO)' },
  { key: 'mosi', label: 'MOSI', ra02Pin: 'RA-02 Pin 14 (MOSI)' },
  { key: 'nss', label: 'NSS / CS', ra02Pin: 'RA-02 Pin 15 (NSS)' },
  { key: 'rst', label: 'RESET', ra02Pin: 'RA-02 Pin 4 (RST)' },
  { key: 'dio0', label: 'DIO0', ra02Pin: 'RA-02 Pin 5 (DIO0)' },
];

export function ConfigView({ config, issues, onChange }: ConfigViewProps) {
  const updatePin = (key: keyof BridgeConfig['pins'], raw: string) => {
    const parsed = Number.parseInt(raw, 10);
    onChange({
      ...config,
      pins: {
        ...config.pins,
        [key]: Number.isNaN(parsed) ? 0 : parsed,
      },
    });
  };

  const updateLora = <K extends keyof BridgeConfig['lora']>(
    key: K,
    value: BridgeConfig['lora'][K]
  ) => {
    onChange({
      ...config,
      lora: {
        ...config.lora,
        [key]: value,
      },
    });
  };

  const updateMqtt = <K extends keyof BridgeConfig['mqtt']>(
    key: K,
    value: BridgeConfig['mqtt'][K]
  ) => {
    onChange({
      ...config,
      mqtt: {
        ...config.mqtt,
        [key]: value,
      },
    });
  };

  const updateToolchain = <K extends keyof BridgeConfig['toolchain']>(
    key: K,
    value: BridgeConfig['toolchain'][K]
  ) => {
    onChange({
      ...config,
      toolchain: {
        ...config.toolchain,
        [key]: value,
      },
    });
  };

  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Hardware &amp; Broker Configuration
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 max-w-2xl">
            Every change immediately updates all generated sketches, config.h headers, README
            commands, and the downloadable ZIP archive.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onChange(DEFAULT_CONFIG)}
          className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-md border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Reset defaults</span>
        </button>
      </div>

      {issues.length > 0 && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-lg border border-amber-200 bg-amber-50/70 px-4 py-3 text-sm text-amber-950"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 text-amber-700 shrink-0" aria-hidden="true" />
            <div className="space-y-1">
              <div className="font-semibold text-xs text-amber-900">
                {errors.length > 0
                  ? `${errors.length} error${errors.length > 1 ? 's' : ''} and ${warnings.length} notice${warnings.length !== 1 ? 's' : ''}`
                  : `${warnings.length} verification notice${warnings.length !== 1 ? 's' : ''}`}
              </div>
              <ul className="list-disc pl-4 space-y-0.5 text-xs text-amber-900">
                {issues.map((issue, idx) => (
                  <li key={`${issue.field}-${idx}`}>
                    {issue.severity === 'error' ? 'Error: ' : 'Notice: '}
                    {issue.message}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              ESP32-C3 to RA-02 Pinout
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              This workbench cannot read your local XIT repository. Confirm these pins against your
              existing ESP32-C3 + Ai-Thinker RA-02 wiring before uploading.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            {PIN_FIELDS.map(({ key, label, ra02Pin }) => (
              <div key={key} className="space-y-1.5">
                <label
                  htmlFor={`pin-${key}`}
                  className="block text-xs font-medium text-slate-700"
                >
                  {label}
                </label>
                <input
                  id={`pin-${key}`}
                  type="number"
                  min={0}
                  max={21}
                  value={config.pins[key]}
                  onChange={(e) => updatePin(key, e.target.value)}
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none"
                />
                <div className="text-[11px] text-slate-500">{ra02Pin}</div>
              </div>
            ))}
          </div>

          <div className="border-t border-slate-100 pt-4">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={config.pinsConfirmed}
                onChange={(e) => onChange({ ...config, pinsConfirmed: e.target.checked })}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
              />
              <span className="text-xs text-slate-700">
                I have verified these GPIO pin assignments and 3.3V power supply against my XIT
                hardware wiring.
              </span>
            </label>
          </div>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">LoRa Radio Parameters</h2>
            <p className="mt-1 text-xs text-slate-600">
              Written identically to both SENSOR_01/config.h and MASTER_MQTT/config.h with hardware
              CRC enabled.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="lora-sensor-id" className="block text-xs font-medium text-slate-700">
                Sensor Device ID
              </label>
              <input
                id="lora-sensor-id"
                type="text"
                value={config.lora.sensorId}
                onChange={(e) => updateLora('sensorId', e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="lora-frequency" className="block text-xs font-medium text-slate-700">
                Frequency (Hz)
              </label>
              <select
                id="lora-frequency"
                value={config.lora.frequencyHz}
                onChange={(e) => updateLora('frequencyHz', Number(e.target.value))}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                <option value={433_000_000}>433000000 (433 MHz)</option>
                <option value={434_000_000}>434000000 (434 MHz)</option>
                <option value={470_000_000}>470000000 (470 MHz)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="lora-sf" className="block text-xs font-medium text-slate-700">
                Spreading Factor
              </label>
              <select
                id="lora-sf"
                value={config.lora.spreadingFactor}
                onChange={(e) => updateLora('spreadingFactor', Number(e.target.value))}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                {[7, 8, 9, 10, 11, 12].map((sf) => (
                  <option key={sf} value={sf}>
                    SF{sf}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="lora-bw" className="block text-xs font-medium text-slate-700">
                Bandwidth (Hz)
              </label>
              <select
                id="lora-bw"
                value={config.lora.signalBandwidthHz}
                onChange={(e) => updateLora('signalBandwidthHz', Number(e.target.value))}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none"
              >
                <option value={125_000}>125000 (125 kHz)</option>
                <option value={250_000}>250000 (250 kHz)</option>
                <option value={500_000}>500000 (500 kHz)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="lora-sync" className="block text-xs font-medium text-slate-700">
                Sync Word (hex)
              </label>
              <input
                id="lora-sync"
                type="text"
                value={config.lora.syncWordHex}
                onChange={(e) => updateLora('syncWordHex', e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="lora-interval" className="block text-xs font-medium text-slate-700">
                TX Interval (ms)
              </label>
              <input
                id="lora-interval"
                type="number"
                min={1000}
                step={500}
                value={config.lora.txIntervalMs}
                onChange={(e) => updateLora('txIntervalMs', Number(e.target.value))}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">MQTT Broker &amp; Topics</h2>
            <p className="mt-1 text-xs text-slate-600">
              Wi-Fi SSID and password are kept strictly in MASTER_MQTT/secrets.h.example and never
              stored in config.h.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="mqtt-ip" className="block text-xs font-medium text-slate-700">
                Laptop Broker IP
              </label>
              <input
                id="mqtt-ip"
                type="text"
                value={config.mqtt.brokerIp}
                onChange={(e) => updateMqtt('brokerIp', e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="mqtt-port" className="block text-xs font-medium text-slate-700">
                Broker Port
              </label>
              <input
                id="mqtt-port"
                type="number"
                min={1}
                max={65535}
                value={config.mqtt.port}
                onChange={(e) => updateMqtt('port', Number(e.target.value))}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="mqtt-client-id" className="block text-xs font-medium text-slate-700">
                MQTT Client ID
              </label>
              <input
                id="mqtt-client-id"
                type="text"
                value={config.mqtt.clientId}
                onChange={(e) => updateMqtt('clientId', e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="mqtt-topic" className="block text-xs font-medium text-slate-700">
                Telemetry Topic (QoS 0, retain=false)
              </label>
              <input
                id="mqtt-topic"
                type="text"
                value={config.mqtt.telemetryTopic}
                onChange={(e) => updateMqtt('telemetryTopic', e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="mqtt-status-topic" className="block text-xs font-medium text-slate-700">
                Status Topic
              </label>
              <input
                id="mqtt-status-topic"
                type="text"
                value={config.mqtt.statusTopic}
                onChange={(e) => updateMqtt('statusTopic', e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Arduino CLI Paths &amp; Ports
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Used strictly for generating copy-ready commands in README.md and Setup Guide.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="tc-dir" className="block text-xs font-medium text-slate-700">
                Project Directory
              </label>
              <input
                id="tc-dir"
                type="text"
                value={config.toolchain.projectDir}
                onChange={(e) => updateToolchain('projectDir', e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="tc-fqbn" className="block text-xs font-medium text-slate-700">
                ESP32-C3 FQBN
              </label>
              <input
                id="tc-fqbn"
                type="text"
                value={config.toolchain.fqbn}
                onChange={(e) => updateToolchain('fqbn', e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="tc-sensor-port" className="block text-xs font-medium text-slate-700">
                Sensor Serial Port
              </label>
              <input
                id="tc-sensor-port"
                type="text"
                value={config.toolchain.sensorPort}
                onChange={(e) => updateToolchain('sensorPort', e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="tc-master-port" className="block text-xs font-medium text-slate-700">
                Master Serial Port
              </label>
              <input
                id="tc-master-port"
                type="text"
                value={config.toolchain.masterPort}
                onChange={(e) => updateToolchain('masterPort', e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
