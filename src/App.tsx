import { useEffect, useMemo, useState } from 'react';
import { ConfigView } from './components/ConfigView';
import { FilesView } from './components/FilesView';
import { SetupGuideView } from './components/SetupGuideView';
import { SimulatorView } from './components/SimulatorView';
import { TopBar, type WorkbenchTab } from './components/TopBar';
import { DEFAULT_CONFIG, validateBridgeConfig } from './lib/config';
import { downloadProjectZip } from './lib/exportZip';
import { generateProjectFiles } from './lib/firmwareGenerator';
import type { BridgeConfig } from './lib/types';

const CONFIG_STORAGE_KEY = 'xit-bridge-config-v1';
const CHECKLIST_STORAGE_KEY = 'xit-bridge-checklist-v1';

function loadStoredConfig(): BridgeConfig {
  try {
    const raw = window.localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw) as Partial<BridgeConfig>;
    return {
      pinsConfirmed: Boolean(parsed.pinsConfirmed),
      pins: { ...DEFAULT_CONFIG.pins, ...(parsed.pins ?? {}) },
      lora: { ...DEFAULT_CONFIG.lora, ...(parsed.lora ?? {}) },
      mqtt: { ...DEFAULT_CONFIG.mqtt, ...(parsed.mqtt ?? {}) },
      toolchain: { ...DEFAULT_CONFIG.toolchain, ...(parsed.toolchain ?? {}) },
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

function loadStoredChecklist(): string[] {
  try {
    const raw = window.localStorage.getItem(CHECKLIST_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkbenchTab>('files');
  const [config, setConfig] = useState<BridgeConfig>(loadStoredConfig);
  const [selectedPath, setSelectedPath] = useState<string>('SENSOR_01/SENSOR_01.ino');
  const [checkedIds, setCheckedIds] = useState<string[]>(loadStoredChecklist);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
    } catch {
      // Ignore storage quota or privacy-mode errors.
    }
  }, [config]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(checkedIds));
    } catch {
      // Ignore storage quota or privacy-mode errors.
    }
  }, [checkedIds]);

  const files = useMemo(() => generateProjectFiles(config), [config]);
  const issues = useMemo(() => validateBridgeConfig(config), [config]);
  const errorCount = useMemo(
    () => issues.filter((i) => i.severity === 'error').length,
    [issues]
  );

  const handleDownloadZip = async () => {
    setDownloadError(null);
    setIsDownloading(true);
    try {
      await downloadProjectZip(files, 'XIT_MQTT_1SENSOR_TEST');
    } catch (err) {
      setDownloadError(
        err instanceof Error ? err.message : 'Unable to create ZIP archive.'
      );
    } finally {
      setIsDownloading(false);
    }
  };

  const handleToggleCheck = (id: string) => {
    setCheckedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectTab = (tab: WorkbenchTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <TopBar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onDownloadZip={handleDownloadZip}
        isDownloading={isDownloading}
      />

      <main className="mx-auto max-w-[1440px] px-4 py-6 md:px-6 md:py-8">
        {downloadError && (
          <div
            role="alert"
            className="mb-5 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800"
          >
            {downloadError}
          </div>
        )}

        {activeTab === 'files' && (
          <FilesView
            files={files}
            selectedPath={selectedPath}
            onSelectPath={setSelectedPath}
            config={config}
            errorCount={errorCount}
            onOpenConfig={() => setActiveTab('config')}
          />
        )}

        {activeTab === 'config' && (
          <ConfigView config={config} issues={issues} onChange={setConfig} />
        )}

        {activeTab === 'simulator' && <SimulatorView config={config} />}

        {activeTab === 'guide' && (
          <SetupGuideView
            config={config}
            checkedIds={checkedIds}
            onToggleCheck={handleToggleCheck}
          />
        )}
      </main>

      <footer className="mt-8 border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-2 px-4 py-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between md:px-6">
          <span>XIT_MQTT_1SENSOR_TEST · Standalone test firmware only</span>
          <span>Production firmware, AES-CCM keys, and NVS remain untouched</span>
        </div>
      </footer>
    </div>
  );
}
