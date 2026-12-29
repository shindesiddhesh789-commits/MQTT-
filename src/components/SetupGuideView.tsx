import { SUCCESS_CHECKLIST } from '../lib/config';
import { buildCliCommands } from '../lib/firmwareGenerator';
import type { BridgeConfig } from '../lib/types';
import { CopyButton } from './CopyButton';

interface SetupGuideViewProps {
  config: BridgeConfig;
  checkedIds: string[];
  onToggleCheck: (id: string) => void;
}

interface CommandBlockProps {
  title: string;
  description: string;
  command: string;
}

function CommandBlock({ title, description, command }: CommandBlockProps) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
      <div className="flex flex-col gap-2 border-b border-slate-100 bg-slate-50 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          <p className="text-xs text-slate-600">{description}</p>
        </div>
        <CopyButton text={command} label="Copy command" />
      </div>
      <pre className="whitespace-pre-wrap break-all px-4 py-3 font-mono text-xs leading-6 text-slate-800">
        {command}
      </pre>
    </div>
  );
}

const TEST_PROCEDURE = [
  'Start Mosquitto on your Linux laptop.',
  'Start the MQTT subscriber on topic xit/#.',
  'Confirm RA-02 wiring and upload SENSOR_01 firmware after authorization.',
  'Create MASTER_MQTT/secrets.h, confirm wiring, and upload MASTER_MQTT firmware after authorization.',
  'Verify Sensor 01 sends dummy CSV telemetry over LoRa every 5 seconds.',
  'Verify Master receives and decodes packets over LoRa with CRC enabled.',
  'Verify Master connects to your 2.4 GHz Wi-Fi network.',
  'Verify Master publishes MQTT status and QoS 0 JSON messages.',
  'Confirm your laptop terminal displays the received JSON telemetry.',
];

export function SetupGuideView({ config, checkedIds, onToggleCheck }: SetupGuideViewProps) {
  const cmds = buildCliCommands(config);
  const completedCount = SUCCESS_CHECKLIST.filter((item) => checkedIds.includes(item.id)).length;

  return (
    <div className="space-y-8">
      <div className="border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Linux Setup, Build Commands &amp; Test Procedure
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 max-w-3xl">
          Run these commands on your Linux laptop after extracting XIT_MQTT_1SENSOR_TEST.zip to{' '}
          <span className="font-mono text-slate-900">{config.toolchain.projectDir}</span>. Do not
          flash hardware until wiring is confirmed and you explicitly authorize the upload.
        </p>
      </div>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">
          01. Laptop Mosquitto MQTT Broker (Linux)
        </h2>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <CommandBlock
            title="Install Mosquitto"
            description="Installs the local broker and CLI client tools."
            command={cmds.installMosquitto}
          />
          <CommandBlock
            title="Find Laptop Wi-Fi IP"
            description="Copy this IP into MQTT_BROKER_IP in MASTER_MQTT/config.h."
            command={cmds.findIp}
          />
          <CommandBlock
            title="Local Test Broker Config"
            description="Save to /etc/mosquitto/conf.d/xit-test.conf (trusted LAN only)."
            command={cmds.mosquittoConfig}
          />
          <CommandBlock
            title="Start & Subscribe"
            description="Restart broker and listen to all xit/# test topics."
            command={`${cmds.restartMosquitto}\n\n${cmds.subscribe}`}
          />
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">
          02. Independent Compilation (Arduino CLI 1.6.1 · ESP32 Core 3.3.7)
        </h2>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <CommandBlock
            title="Inspect Installed Toolchain"
            description="Verify arduino-cli, ESP32 core 3.3.7, LoRa, and PubSubClient."
            command={cmds.checkToolchain}
          />
          <CommandBlock
            title="Prepare Local Wi-Fi Secrets"
            description="Keep secrets.h outside Git."
            command={`cp ${config.toolchain.projectDir}/MASTER_MQTT/secrets.h.example ${config.toolchain.projectDir}/MASTER_MQTT/secrets.h`}
          />
          <CommandBlock
            title="Compile SENSOR_01"
            description="Independent compile check — does not upload or open serial."
            command={cmds.compileSensor}
          />
          <CommandBlock
            title="Compile MASTER_MQTT"
            description="Independent compile check — requires secrets.h locally."
            command={cmds.compileMaster}
          />
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">
          03. Authorized Hardware Testing Commands
        </h2>
        <div className="grid grid-cols-1 gap-4">
          <CommandBlock
            title="Upload SENSOR_01 & MASTER_MQTT"
            description="Run only after confirming RA-02 3.3V power and GPIO wiring."
            command={`${cmds.uploadSensor}\n\n${cmds.uploadMaster}`}
          />
          <CommandBlock
            title="Open Serial Monitors"
            description="Verify TX sequences on Sensor and non-blocking RX on Master."
            command={`${cmds.monitorSensor}\n${cmds.monitorMaster}`}
          />
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="text-base font-semibold text-slate-900">Simple Test Sequence</h2>
          <ol className="list-decimal pl-5 space-y-2 text-sm text-slate-700">
            {TEST_PROCEDURE.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-base font-semibold text-slate-900">Success Criteria Checklist</h2>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {completedCount}/{SUCCESS_CHECKLIST.length} checked
            </span>
          </div>

          <ul className="divide-y divide-slate-100">
            {SUCCESS_CHECKLIST.map((item) => {
              const checked = checkedIds.includes(item.id);
              return (
                <li key={item.id} className="py-2.5 first:pt-0 last:pb-0">
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onToggleCheck(item.id)}
                      className="mt-1 h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
                    />
                    <span className="space-y-0.5">
                      <span
                        className={`block text-sm font-medium ${
                          checked ? 'text-slate-400 line-through' : 'text-slate-900'
                        }`}
                      >
                        {item.label}
                      </span>
                      <span className="block text-xs text-slate-500">{item.detail}</span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}
