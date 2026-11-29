import React, { useRef } from 'react';
import {
  Activity,
  Cloud,
  Download,
  FileCode2,
  Grid3X3,
  Maximize2,
  Settings,
  Type,
} from 'lucide-react';
import { useEditorStore } from '../../../store/useEditorStore';
import { useAppStore } from '../../../store/useAppStore';
import { serializeProjectFile } from '../../../engine/projectMigration';
import { parseXmlToProject } from '../../../engine/xmlImporter';
import { saveProjectToDb, listProjects } from '../../../services/indexedDb';
import { uploadProjectToCloud } from '../../../services/firebase';
import { t } from '../../../i18n/translations';

export const MoreToolsSheet: React.FC = () => {
  const {
    project,
    getActiveComp,
    openProject,
    mutateProject,
    setGraphEditorOpen,
    setFontManagerOpen,
    setExportOpen,
    setActiveDock,
  } = useEditorStore();
  const { settings, updateSettings, setProjects, user, setSettingsOpen, showToast } = useAppStore();
  const xmlInputRef = useRef<HTMLInputElement>(null);
  const lang = settings.language;
  const comp = getActiveComp();

  if (!project || !comp) return null;

  const handleExportProjectJson = () => {
    const json = serializeProjectFile(project);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name.replace(/[^a-z0-9_-]/gi, '_')}.sflow.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Project file exported', 'success');
  };

  const handleCloudSync = async () => {
    if (!user) {
      showToast('Sign in from Settings to upload to cloud', 'info');
      return;
    }
    try {
      await uploadProjectToCloud(user.uid, project);
      showToast('Synced project to Firebase Cloud', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cloud sync failed', 'error');
    }
  };

  const handleImportXmlProject = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const imported = parseXmlToProject(text, file.name);
      await saveProjectToDb(imported);
      setProjects(await listProjects());
      openProject(imported);
      setActiveDock(null);
      showToast(`Imported XML "${imported.name}"`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to import XML', 'error');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-4">
      <input
        ref={xmlInputRef}
        type="file"
        accept=".xml"
        onChange={handleImportXmlProject}
        className="hidden"
      />
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => updateSettings({ showGrid: !settings.showGrid })}
          className={`min-h-[44px] px-3 rounded-2xl text-xs font-medium flex items-center gap-2 cursor-pointer ${
            settings.showGrid ? 'bg-[#7C5CFF] text-white' : 'bg-black/15 dark:bg-white/5'
          }`}
        >
          <Grid3X3 className="w-4 h-4" />
          <span>{t(lang, 'gridOverlay')}</span>
        </button>

        <button
          type="button"
          onClick={() => updateSettings({ showSafeZones: !settings.showSafeZones })}
          className={`min-h-[44px] px-3 rounded-2xl text-xs font-medium flex items-center gap-2 cursor-pointer ${
            settings.showSafeZones ? 'bg-[#3DE0FF] text-black' : 'bg-black/15 dark:bg-white/5'
          }`}
        >
          <Maximize2 className="w-4 h-4" />
          <span>{t(lang, 'safeZones')}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveDock(null);
            setGraphEditorOpen(true);
          }}
          className="min-h-[44px] px-3 rounded-2xl bg-black/15 dark:bg-white/5 text-xs font-medium flex items-center gap-2 cursor-pointer"
        >
          <Activity className="w-4 h-4 text-[#3DE0FF]" />
          <span>{t(lang, 'graphEditor')}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveDock(null);
            setFontManagerOpen(true);
          }}
          className="min-h-[44px] px-3 rounded-2xl bg-black/15 dark:bg-white/5 text-xs font-medium flex items-center gap-2 cursor-pointer"
        >
          <Type className="w-4 h-4 text-amber-400" />
          <span>{t(lang, 'fontManager')}</span>
        </button>

        <button
          type="button"
          onClick={() => xmlInputRef.current?.click()}
          className="min-h-[44px] px-3 rounded-2xl bg-black/15 dark:bg-white/5 text-xs font-medium flex items-center gap-2 cursor-pointer"
        >
          <FileCode2 className="w-4 h-4 text-[#3DE0FF]" />
          <span>Import XML</span>
        </button>

        <button
          type="button"
          onClick={handleExportProjectJson}
          className="min-h-[44px] px-3 rounded-2xl bg-black/15 dark:bg-white/5 text-xs font-medium flex items-center gap-2 cursor-pointer"
        >
          <Download className="w-4 h-4 text-[#7C5CFF]" />
          <span>Export .sflow.json</span>
        </button>

        <button
          type="button"
          onClick={handleCloudSync}
          className="min-h-[44px] px-3 rounded-2xl bg-black/15 dark:bg-white/5 text-xs font-medium flex items-center gap-2 cursor-pointer"
        >
          <Cloud className="w-4 h-4 text-[#3DE0FF]" />
          <span>{t(lang, 'uploadToCloud')}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveDock(null);
            setSettingsOpen(true);
          }}
          className="min-h-[44px] px-3 rounded-2xl bg-black/15 dark:bg-white/5 text-xs font-medium flex items-center gap-2 cursor-pointer"
        >
          <Settings className="w-4 h-4" />
          <span>{t(lang, 'settings')}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveDock(null);
            setExportOpen(true);
          }}
          className="min-h-[44px] px-3 rounded-2xl bg-[#7C5CFF] text-white text-xs font-medium flex items-center gap-2 cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span>{t(lang, 'export')} Video</span>
        </button>
      </div>

      {/* Composition Duration & Background */}
      <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[var(--sf-border)] text-xs">
        <label className="space-y-1">
          <span className="text-[var(--sf-text-muted)]">Comp Duration ({comp.duration}s)</span>
          <input
            type="range"
            min={1}
            max={60}
            step={0.5}
            value={comp.duration}
            onChange={(e) =>
              mutateProject((draft) => {
                const c = draft.compositions.find((x) => x.id === comp.id);
                if (c) c.duration = Number(e.target.value);
              })
            }
            className="w-full accent-[#7C5CFF]"
          />
        </label>
        <label className="flex items-center justify-between px-3 rounded-2xl bg-black/15 dark:bg-white/5">
          <span>Comp Background</span>
          <input
            type="color"
            value={comp.background === 'transparent' ? '#07070A' : comp.background}
            onChange={(e) =>
              mutateProject((draft) => {
                const c = draft.compositions.find((x) => x.id === comp.id);
                if (c) c.background = e.target.value;
              })
            }
            className="w-8 h-8 rounded bg-transparent border-0"
          />
        </label>
      </div>
    </div>
  );
};
