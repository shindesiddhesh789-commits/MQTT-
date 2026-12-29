import { Download, FileCode2, FileText, FolderOpen } from 'lucide-react';
import { downloadSingleFile } from '../lib/exportZip';
import type { BridgeConfig, GeneratedFile } from '../lib/types';
import { CopyButton } from './CopyButton';

interface FilesViewProps {
  files: GeneratedFile[];
  selectedPath: string;
  onSelectPath: (path: string) => void;
  config: BridgeConfig;
  errorCount: number;
  onOpenConfig: () => void;
}

const FOLDER_ORDER = ['SENSOR_01', 'MASTER_MQTT', 'root'] as const;

export function FilesView({
  files,
  selectedPath,
  onSelectPath,
  config,
  errorCount,
  onOpenConfig,
}: FilesViewProps) {
  const activeFile = files.find((f) => f.path === selectedPath) ?? files[0];
  const lines = activeFile.content.split('\n');

  const grouped = FOLDER_ORDER.map((folder) => ({
    folder,
    label: folder === 'root' ? 'Project Root' : `${folder}/`,
    items: files.filter((f) => f.folder === folder),
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-5 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            XIT 1-Sensor LoRa to MQTT Test Project
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 max-w-3xl">
            Standalone Arduino sketches for one ESP32-C3 sensor and one ESP32-C3 master bridging
            RA-02 SX1278 LoRa packets to a local Linux Mosquitto broker. Production firmware and
            keys are untouched.
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>Target: {config.toolchain.fqbn}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              Frequency: {(config.lora.frequencyHz / 1_000_000).toFixed(0)} MHz
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              Broker: {config.mqtt.brokerIp}:{config.mqtt.port}
            </span>
            <span aria-hidden="true">·</span>
            <span className={config.pinsConfirmed ? 'text-teal-700 font-medium' : 'text-amber-700 font-medium'}>
              {config.pinsConfirmed ? 'GPIO pins marked confirmed' : 'GPIO pins unverified — confirm before flash'}
            </span>
          </div>
        </div>

        {(errorCount > 0 || !config.pinsConfirmed) && (
          <button
            type="button"
            onClick={onOpenConfig}
            className="self-start md:self-auto rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            {errorCount > 0 ? `Fix ${errorCount} config issue${errorCount > 1 ? 's' : ''}` : 'Confirm GPIO pins'}
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)] items-start">
        <aside
          aria-label="Project file explorer"
          className="rounded-lg border border-slate-200 bg-white p-3"
        >
          <div className="flex items-center gap-2 px-2 pb-2.5 text-xs font-semibold text-slate-900 border-b border-slate-100">
            <FolderOpen className="h-4 w-4 text-slate-500 shrink-0" aria-hidden="true" />
            <span className="truncate font-mono">XIT_MQTT_1SENSOR_TEST/</span>
          </div>

          <div className="mt-2.5 space-y-4">
            {grouped.map((group) => (
              <div key={group.folder}>
                <div className="px-2 pb-1 text-xs font-medium text-slate-500">{group.label}</div>
                <ul className="space-y-0.5">
                  {group.items.map((file) => {
                    const isSelected = file.path === activeFile.path;
                    const Icon = file.language === 'cpp' ? FileCode2 : FileText;
                    return (
                      <li key={file.path}>
                        <button
                          type="button"
                          onClick={() => onSelectPath(file.path)}
                          aria-current={isSelected ? 'true' : undefined}
                          className={`flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs font-mono transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                            isSelected
                              ? 'bg-slate-900 text-white'
                              : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                          }`}
                        >
                          <Icon
                            className={`h-3.5 w-3.5 shrink-0 ${isSelected ? 'text-slate-300' : 'text-slate-400'}`}
                            aria-hidden="true"
                          />
                          <span className="truncate">{file.name}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>

          <div className="mt-4 border-t border-slate-100 pt-3 px-2 text-xs text-slate-500 space-y-1">
            <div>Not compiled in browser sandbox.</div>
            <div>No hardware flashed or accessed.</div>
          </div>
        </aside>

        <section
          aria-label={`File viewer: ${activeFile.path}`}
          className="rounded-lg border border-slate-200 bg-white overflow-hidden min-w-0"
        >
          <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <h2 className="truncate font-mono text-sm font-semibold text-slate-900">
                XIT_MQTT_1SENSOR_TEST/{activeFile.path}
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">{activeFile.summary}</p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <CopyButton
                text={activeFile.content}
                label="Copy file"
                ariaLabel={`Copy ${activeFile.path}`}
              />
              <button
                type="button"
                onClick={() => downloadSingleFile(activeFile)}
                aria-label={`Download ${activeFile.path}`}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
              >
                <Download className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                <span>Download</span>
              </button>
            </div>
          </div>

          <div className="code-scroll max-h-[680px] overflow-auto bg-white">
            <table className="w-full border-collapse font-mono text-[12.5px] leading-[22px]">
              <tbody>
                {lines.map((line, index) => (
                  <tr key={index} className="hover:bg-slate-50">
                    <td
                      aria-hidden="true"
                      className="select-none border-r border-slate-100 bg-slate-50/70 px-3 text-right align-top text-slate-400 tabular-nums w-12"
                    >
                      {index + 1}
                    </td>
                    <td className="whitespace-pre px-4 align-top text-slate-800">
                      {line.length > 0 ? line : ' '}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
