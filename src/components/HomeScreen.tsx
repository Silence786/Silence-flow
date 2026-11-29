import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Cloud,
  CloudDownload,
  Copy,
  Download,
  Edit3,
  FolderUp,
  MoreVertical,
  Plus,
  Settings,
  Sparkles,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { useEditorStore } from '../store/useEditorStore';
import { t } from '../i18n/translations';
import { Project } from '../types/editor';
import {
  createProject,
  createSampleStudioProject,
  migrateAndParseProjectFile,
  serializeProjectFile,
} from '../engine/projectMigration';
import { parseXmlToProject } from '../engine/xmlImporter';
import {
  deleteProjectFromDb,
  listProjects,
  saveProjectToDb,
} from '../services/indexedDb';
import {
  CloudProjectMeta,
  listCloudProjects,
  restoreProjectFromCloud,
  uploadProjectToCloud,
} from '../services/firebase';
import { SILENCE_ICON_IMAGE } from '../utils/sampleMedia';
import { PWAInstallButton } from './PWAInstallButton';

const ASPECT_PRESETS = [
  { id: '9:16', label: '9:16 Reel', w: 1080, h: 1920 },
  { id: '16:9', label: '16:9 Wide', w: 1920, h: 1080 },
  { id: '1:1', label: '1:1 Square', w: 1080, h: 1080 },
  { id: '4:5', label: '4:5 Portrait', w: 1080, h: 1350 },
  { id: '4:3', label: '4:3 Classic', w: 1440, h: 1080 },
  { id: 'custom', label: 'Custom', w: 1080, h: 1920 },
];

export const HomeScreen: React.FC = () => {
  const {
    projects,
    setProjects,
    settings,
    user,
    isGuest,
    remoteFlags,
    setScreen,
    setSettingsOpen,
    showToast,
  } = useAppStore();
  const { openProject } = useEditorStore();
  const lang = settings.language;

  const [newOpen, setNewOpen] = useState(false);
  const [name, setName] = useState('');
  const [presetId, setPresetId] = useState('9:16');
  const [width, setWidth] = useState(settings.defaultWidth);
  const [height, setHeight] = useState(settings.defaultHeight);
  const [fps, setFps] = useState<24 | 30 | 60>(settings.defaultFps);
  const [background, setBackground] = useState('#07070A');

  const [menuProject, setMenuProject] = useState<Project | null>(null);
  const [renameTarget, setRenameTarget] = useState<Project | null>(null);
  const [renameText, setRenameText] = useState('');
  const [cloudList, setCloudList] = useState<CloudProjectMeta[]>([]);
  const [cloudModalOpen, setCloudModalOpen] = useState(false);

  const importRef = useRef<HTMLInputElement>(null);
  const longPressTimer = useRef<number | null>(null);

  useEffect(() => {
    listProjects().then(setProjects).catch(() => {});
  }, [setProjects]);

  const handleOpenProject = (proj: Project) => {
    openProject(proj);
    setScreen('editor');
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    const proj = createProject({
      name: name.trim() || `Motion ${projects.length + 1}`,
      width: Math.max(64, Math.min(4096, width)),
      height: Math.max(64, Math.min(4096, height)),
      fps,
      background,
    });
    await saveProjectToDb(proj);
    const updated = await listProjects();
    setProjects(updated);
    setNewOpen(false);
    setName('');
    handleOpenProject(proj);
  };

  const handleLoadSample = async () => {
    const sample = createSampleStudioProject();
    await saveProjectToDb(sample);
    const updated = await listProjects();
    setProjects(updated);
    handleOpenProject(sample);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const isXml =
        file.name.toLowerCase().endsWith('.xml') || text.trimStart().startsWith('<');
      const proj = isXml
        ? parseXmlToProject(text, file.name)
        : migrateAndParseProjectFile(text);
      await saveProjectToDb(proj);
      setProjects(await listProjects());
      showToast(`Imported "${proj.name}"${isXml ? ' (XML)' : ''}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid project file', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleDuplicate = async (proj: Project) => {
    const copy: Project = {
      ...structuredClone(proj),
      id: `proj_${Date.now().toString(36)}`,
      name: `${proj.name} Copy`,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    await saveProjectToDb(copy);
    setProjects(await listProjects());
    setMenuProject(null);
    showToast('Project duplicated', 'success');
  };

  const handleDelete = async (proj: Project) => {
    await deleteProjectFromDb(proj.id);
    setProjects(await listProjects());
    setMenuProject(null);
    showToast('Project deleted', 'info');
  };

  const handleExportFile = (proj: Project) => {
    const json = serializeProjectFile(proj);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${proj.name.replace(/[^a-z0-9_-]/gi, '_')}.sflow.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMenuProject(null);
    showToast('Exported project file', 'success');
  };

  const handleUploadCloud = async (proj: Project) => {
    if (!user) {
      showToast('Sign in to upload projects to cloud', 'error');
      return;
    }
    try {
      await uploadProjectToCloud(user.uid, proj);
      const updated = { ...proj, cloudSyncedAt: Date.now() };
      await saveProjectToDb(updated);
      setProjects(await listProjects());
      setMenuProject(null);
      showToast('Uploaded to cloud backup', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cloud upload failed', 'error');
    }
  };

  const openCloudRestore = async () => {
    if (!user) {
      setScreen('auth');
      return;
    }
    try {
      const list = await listCloudProjects(user.uid);
      setCloudList(list);
      setCloudModalOpen(true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to list cloud backups', 'error');
    }
  };

  const handleRestoreCloud = async (id: string) => {
    if (!user) return;
    try {
      const proj = await restoreProjectFromCloud(user.uid, id);
      await saveProjectToDb(proj);
      setProjects(await listProjects());
      setCloudModalOpen(false);
      showToast(`Restored "${proj.name}"`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Restore failed', 'error');
    }
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameTarget || !renameText.trim()) return;
    await saveProjectToDb({ ...renameTarget, name: renameText.trim() });
    setProjects(await listProjects());
    setRenameTarget(null);
    showToast('Project renamed', 'success');
  };

  return (
    <div className="min-h-screen w-full bg-[var(--sf-bg)] text-[var(--sf-text)] pb-28 pt-safe">
      {/* Top Glass Header */}
      <header className="sticky top-0 z-30 px-4 sm:px-6 py-3 liquid-glass border-x-0 border-t-0">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={SILENCE_ICON_IMAGE}
              alt="SilenceFlow"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-cover bg-black border border-white/15 shrink-0"
            />
            <span className="text-base sm:text-lg font-semibold tracking-tight whitespace-nowrap shrink-0">
              SilenceFlow
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />

            <input
              ref={importRef}
              type="file"
              accept=".json,.sflow,.sflow.json,.xml"
              onChange={handleImportFile}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => importRef.current?.click()}
              aria-label={`${t(lang, 'importProject')} (.json, .xml)`}
              className="min-h-[44px] px-3 rounded-2xl liquid-glass text-xs font-medium flex items-center gap-2 hover:border-[#7C5CFF]/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FolderUp className="w-4 h-4 text-[#7C5CFF]" />
              <span className="hidden sm:inline">{t(lang, 'importProject')}</span>
            </button>

            {user && (
              <button
                type="button"
                onClick={openCloudRestore}
                aria-label={t(lang, 'restoreFromCloud')}
                className="min-h-[44px] px-3 rounded-2xl liquid-glass text-xs font-medium flex items-center gap-2 hover:border-[#3DE0FF]/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <CloudDownload className="w-4 h-4 text-[#3DE0FF]" />
                <span className="hidden md:inline">{t(lang, 'restoreFromCloud')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label={t(lang, 'settings')}
              className="min-w-[44px] min-h-[44px] rounded-2xl liquid-glass flex items-center justify-center hover:border-[#7C5CFF]/50 transition-colors cursor-pointer"
            >
              <Settings className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setScreen('auth')}
              aria-label="Account profile"
              className="min-w-[44px] min-h-[44px] rounded-2xl liquid-glass flex items-center justify-center overflow-hidden cursor-pointer"
            >
              {user?.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'User'}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full object-cover"
                />
              ) : (
                <UserIcon className="w-4 h-4 text-[#3DE0FF]" />
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {remoteFlags.bannerEnabled && remoteFlags.bannerText && (
          <div className="rounded-2xl liquid-glass px-4 py-3 text-xs flex items-center justify-between gap-3">
            <span>{remoteFlags.bannerText}</span>
          </div>
        )}

        <div className="flex items-baseline justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight">{t(lang, 'projects')}</h1>
            <p className="text-xs text-[var(--sf-text-muted)] mt-0.5">
              {user ? `Signed in as ${user.displayName || user.email}` : isGuest ? t(lang, 'guestNotice') : ''}
            </p>
          </div>
          {projects.length > 0 && (
            <button
              type="button"
              onClick={handleLoadSample}
              className="min-h-[44px] px-3.5 rounded-2xl liquid-glass text-xs font-medium flex items-center gap-2 hover:border-[#3DE0FF]/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-[#3DE0FF]" />
              <span>{t(lang, 'createSampleProject')}</span>
            </button>
          )}
        </div>

        {projects.length === 0 ? (
          <div className="rounded-3xl liquid-glass p-8 sm:p-12 text-center max-w-lg mx-auto my-8 space-y-5">
            <div className="w-16 h-16 rounded-full mx-auto overflow-hidden bg-black border border-white/15">
              <img
                src={SILENCE_ICON_IMAGE}
                alt="SilenceFlow"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-semibold">{t(lang, 'noProjectsYet')}</h2>
              <p className="text-sm text-[var(--sf-text-muted)]">{t(lang, 'noProjectsSub')}</p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <button
                type="button"
                onClick={() => setNewOpen(true)}
                className="min-h-[44px] px-5 rounded-2xl bg-[#7C5CFF] hover:bg-[#6D4AF5] text-white text-sm font-medium flex items-center justify-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{t(lang, 'newProject')}</span>
              </button>
              <button
                type="button"
                onClick={handleLoadSample}
                className="min-h-[44px] px-5 rounded-2xl liquid-glass text-sm font-medium flex items-center justify-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-[#3DE0FF]" />
                <span>{t(lang, 'createSampleProject')}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {projects.map((proj) => {
              const comp = proj.compositions[0];
              const lastEdited = new Date(proj.updatedAt).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
              });
              return (
                <div
                  key={proj.id}
                  onPointerDown={() => {
                    longPressTimer.current = window.setTimeout(() => setMenuProject(proj), 550);
                  }}
                  onPointerUp={() => {
                    if (longPressTimer.current) clearTimeout(longPressTimer.current);
                  }}
                  onPointerLeave={() => {
                    if (longPressTimer.current) clearTimeout(longPressTimer.current);
                  }}
                  className="rounded-3xl liquid-glass overflow-hidden flex flex-col group transition-transform hover:-translate-y-0.5"
                >
                  <button
                    type="button"
                    onClick={() => handleOpenProject(proj)}
                    className="relative aspect-video w-full bg-[#0C0D14] overflow-hidden text-left cursor-pointer"
                  >
                    {proj.thumbnailDataUrl ? (
                      <img
                        src={proj.thumbnailDataUrl}
                        alt={proj.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div
                        className="w-full h-full flex items-center justify-center"
                        style={{
                          background: `radial-gradient(circle at 30% 30%, rgba(124,92,255,0.28), ${comp?.background || '#07070A'})`,
                        }}
                      >
                        <span className="text-xs font-mono-num text-white/60">
                          {comp?.width ?? 1080}×{comp?.height ?? 1920}
                        </span>
                      </div>
                    )}
                    <div className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/75 to-transparent" />
                    <span className="absolute bottom-2.5 right-3 text-xs font-mono-num text-white/90">
                      {(comp?.duration ?? 6).toFixed(1)}s
                    </span>
                  </button>

                  <div className="p-4 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenProject(proj)}
                      className="min-w-0 text-left flex-1 cursor-pointer"
                    >
                      <h3 className="text-sm font-semibold truncate">{proj.name}</h3>
                      <p className="text-xs text-[var(--sf-text-muted)] font-mono-num truncate mt-0.5">
                        {comp?.width ?? 1080}×{comp?.height ?? 1920} · {comp?.fps ?? 30} fps · {lastEdited}
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setMenuProject(proj)}
                      aria-label={`Options for ${proj.name}`}
                      className="min-w-[44px] min-h-[44px] rounded-2xl flex items-center justify-center hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                    >
                      <MoreVertical className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Floating Glass New Project Button */}
      <div className="fixed bottom-6 right-6 z-30 pb-safe">
        <button
          type="button"
          onClick={() => setNewOpen(true)}
          className="min-h-[52px] px-5 rounded-full bg-[#7C5CFF] hover:bg-[#6D4AF5] text-white text-sm font-semibold shadow-[0_12px_36px_rgba(124,92,255,0.45)] flex items-center gap-2.5 transition-transform active:scale-95 cursor-pointer"
        >
          <Plus className="w-5 h-5" />
          <span>{t(lang, 'newProject')}</span>
        </button>
      </div>

      {/* New Project Modal */}
      <AnimatePresence>
        {newOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <motion.form
              onSubmit={handleCreateProject}
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 360, damping: 30 }}
              className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl liquid-glass-strong p-6 space-y-5"
            >
              <h2 className="text-lg font-semibold">{t(lang, 'newProject')}</h2>

              <label className="block space-y-1.5">
                <span className="text-xs text-[var(--sf-text-muted)]">{t(lang, 'projectName')}</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Midnight Cut"
                  className="w-full min-h-[44px] px-3.5 rounded-2xl bg-black/15 dark:bg-white/5 border border-[var(--sf-border)] text-sm focus:outline-none focus:border-[#7C5CFF]"
                />
              </label>

              <div className="space-y-1.5">
                <span className="text-xs text-[var(--sf-text-muted)]">{t(lang, 'aspectPreset')}</span>
                <div className="grid grid-cols-3 gap-2">
                  {ASPECT_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setPresetId(p.id);
                        if (p.id !== 'custom') {
                          setWidth(p.w);
                          setHeight(p.h);
                        }
                      }}
                      className={`min-h-[44px] px-2 rounded-2xl text-xs font-medium border transition-colors cursor-pointer ${
                        presetId === p.id
                          ? 'bg-[#7C5CFF]/25 border-[#7C5CFF] text-white'
                          : 'bg-black/10 dark:bg-white/5 border-[var(--sf-border)] text-[var(--sf-text-muted)]'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs text-[var(--sf-text-muted)]">{t(lang, 'width')}</span>
                  <input
                    type="number"
                    min={64}
                    max={4096}
                    value={width}
                    onChange={(e) => {
                      setPresetId('custom');
                      setWidth(Number(e.target.value));
                    }}
                    className="w-full min-h-[44px] px-3 rounded-2xl bg-black/15 dark:bg-white/5 border border-[var(--sf-border)] text-sm font-mono-num"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs text-[var(--sf-text-muted)]">{t(lang, 'height')}</span>
                  <input
                    type="number"
                    min={64}
                    max={4096}
                    value={height}
                    onChange={(e) => {
                      setPresetId('custom');
                      setHeight(Number(e.target.value));
                    }}
                    className="w-full min-h-[44px] px-3 rounded-2xl bg-black/15 dark:bg-white/5 border border-[var(--sf-border)] text-sm font-mono-num"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3 items-end">
                <div className="space-y-1.5">
                  <span className="text-xs text-[var(--sf-text-muted)]">{t(lang, 'fps')}</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([24, 30, 60] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setFps(f)}
                        className={`min-h-[44px] rounded-xl text-xs font-mono-num cursor-pointer ${
                          fps === f
                            ? 'bg-[#7C5CFF] text-white'
                            : 'bg-black/10 dark:bg-white/5 text-[var(--sf-text-muted)]'
                        }`}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="block space-y-1.5">
                  <span className="text-xs text-[var(--sf-text-muted)]">{t(lang, 'background')}</span>
                  <div className="flex items-center gap-2 min-h-[44px] px-3 rounded-2xl bg-black/15 dark:bg-white/5 border border-[var(--sf-border)]">
                    <input
                      type="color"
                      value={background === 'transparent' ? '#07070A' : background}
                      onChange={(e) => setBackground(e.target.value)}
                      className="w-7 h-7 rounded-lg bg-transparent border-0 cursor-pointer"
                    />
                    <span className="text-xs font-mono-num uppercase">{background}</span>
                  </div>
                </label>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setNewOpen(false)}
                  className="flex-1 min-h-[46px] rounded-2xl liquid-glass text-sm font-medium cursor-pointer"
                >
                  {t(lang, 'cancel')}
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[46px] rounded-2xl bg-[#7C5CFF] hover:bg-[#6D4AF5] text-white text-sm font-medium cursor-pointer"
                >
                  {t(lang, 'create')}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Project Action Sheet (Long-press or menu icon) */}
      <AnimatePresence>
        {menuProject && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setMenuProject(null)}
            className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <motion.div
              onClick={(e) => e.stopPropagation()}
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl liquid-glass-strong p-5 space-y-2"
            >
              <h3 className="text-sm font-semibold px-2 pb-2 border-b border-[var(--sf-border)] truncate">
                {menuProject.name}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setRenameTarget(menuProject);
                  setRenameText(menuProject.name);
                  setMenuProject(null);
                }}
                className="w-full min-h-[44px] px-3 rounded-2xl flex items-center gap-3 text-sm hover:bg-white/10 cursor-pointer"
              >
                <Edit3 className="w-4 h-4 text-[#3DE0FF]" />
                <span>{t(lang, 'rename')}</span>
              </button>
              <button
                type="button"
                onClick={() => handleDuplicate(menuProject)}
                className="w-full min-h-[44px] px-3 rounded-2xl flex items-center gap-3 text-sm hover:bg-white/10 cursor-pointer"
              >
                <Copy className="w-4 h-4 text-[#7C5CFF]" />
                <span>{t(lang, 'duplicate')}</span>
              </button>
              <button
                type="button"
                onClick={() => handleExportFile(menuProject)}
                className="w-full min-h-[44px] px-3 rounded-2xl flex items-center gap-3 text-sm hover:bg-white/10 cursor-pointer"
              >
                <Download className="w-4 h-4 text-[#3DE0FF]" />
                <span>{t(lang, 'exportProjectFile')}</span>
              </button>
              <button
                type="button"
                onClick={() => handleUploadCloud(menuProject)}
                className="w-full min-h-[44px] px-3 rounded-2xl flex items-center gap-3 text-sm hover:bg-white/10 cursor-pointer"
              >
                <Cloud className="w-4 h-4 text-[#7C5CFF]" />
                <span>{t(lang, 'uploadToCloud')}</span>
              </button>
              <button
                type="button"
                onClick={() => handleDelete(menuProject)}
                className="w-full min-h-[44px] px-3 rounded-2xl flex items-center gap-3 text-sm text-rose-400 hover:bg-rose-500/10 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>{t(lang, 'delete')}</span>
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Rename Modal */}
      {renameTarget && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleRenameSubmit}
            className="w-full max-w-sm rounded-3xl liquid-glass-strong p-5 space-y-4"
          >
            <h3 className="text-base font-semibold">{t(lang, 'rename')}</h3>
            <input
              type="text"
              value={renameText}
              onChange={(e) => setRenameText(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-2xl bg-black/15 dark:bg-white/5 border border-[var(--sf-border)] text-sm"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="flex-1 min-h-[44px] rounded-2xl liquid-glass text-sm cursor-pointer"
              >
                {t(lang, 'cancel')}
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[44px] rounded-2xl bg-[#7C5CFF] text-white text-sm font-medium cursor-pointer"
              >
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Restore from Cloud Modal */}
      {cloudModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl liquid-glass-strong p-5 space-y-4 max-h-[75vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">{t(lang, 'restoreFromCloud')}</h3>
              <button
                type="button"
                onClick={() => setCloudModalOpen(false)}
                className="min-h-[44px] px-3 text-xs text-[var(--sf-text-muted)] cursor-pointer"
              >
                Close
              </button>
            </div>
            {cloudList.length === 0 ? (
              <p className="text-sm text-[var(--sf-text-muted)] py-6 text-center">
                No cloud backups found for this account yet.
              </p>
            ) : (
              <div className="space-y-2">
                {cloudList.map((cp) => (
                  <div
                    key={cp.id}
                    className="rounded-2xl bg-black/15 dark:bg-white/5 p-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{cp.name}</p>
                      <p className="text-xs text-[var(--sf-text-muted)] font-mono-num">
                        {cp.width}×{cp.height} · {cp.fps} fps
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRestoreCloud(cp.id)}
                      className="min-h-[44px] px-3.5 rounded-xl bg-[#7C5CFF] text-white text-xs font-medium shrink-0 cursor-pointer"
                    >
                      Restore
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
