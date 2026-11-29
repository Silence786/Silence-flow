import { create } from 'zustand';
import {
  Composition,
  EasingType,
  EffectInstance,
  Keyframe,
  KeyframeStore,
  Layer,
  LoopMode,
  MaskItem,
  Project,
  TimelineMarker,
} from '../types/editor';
import { uid } from '../engine/projectMigration';
import { sortKeyframes } from '../engine/keyframeEvaluator';
import {
  beginHistoryTransaction as beginTx,
  commitHistoryTransaction as commitTx,
  createHistoryState,
  formatPropertyLabel,
  HistoryCategory,
  HistoryEntry,
  HistoryState,
  jumpToHistoryTarget,
  recordHistoryEntry,
  redoHistory,
  undoHistory,
} from '../engine/historyManager';

export type DockTab =
  | 'add'
  | 'layer'
  | 'effects'
  | 'keyframes'
  | 'masks'
  | 'text'
  | 'audio'
  | 'blend'
  | 'more';

export type CanvasTool = 'select' | 'penAdd' | 'penCorner' | 'penCurve' | 'penDelete';

export interface HistoryMutationMeta {
  label?: string;
  category?: HistoryCategory;
  coalesceKey?: string;
  coalesceWindowMs?: number;
}

interface EditorState {
  project: Project | null;
  history: HistoryState<Project>;
  past: HistoryEntry<Project>[];
  future: HistoryEntry<Project>[];
  historyOpen: boolean;
  selectedLayerId: string | null;
  selectedMaskId: string | null;
  selectedEffectId: string | null;
  selectedPropertyPath: string;
  currentTime: number;
  isPlaying: boolean;
  loopPlayback: boolean;
  activeDock: DockTab | null;
  activeTool: CanvasTool;
  stopwatchArmed: Record<string, boolean>;
  layerClipboard: Layer | null;
  effectClipboard: EffectInstance | null;
  animationClipboard: { keyframes: KeyframeStore; loopMode: LoopMode } | null;
  graphEditorOpen: boolean;
  exportOpen: boolean;
  magicTouchOpen: boolean;
  fontManagerOpen: boolean;
  mediaLibraryOpen: boolean;
  dirty: boolean;

  openProject: (project: Project) => void;
  closeProject: () => void;
  getActiveComp: () => Composition | null;
  getSelectedLayer: () => Layer | null;

  pushUndoSnapshot: (label?: string, category?: HistoryCategory) => void;
  beginHistoryTransaction: (label: string, category?: HistoryCategory) => void;
  commitHistoryTransaction: () => void;
  undo: () => HistoryEntry<Project> | null;
  redo: () => HistoryEntry<Project> | null;
  jumpToHistory: (side: 'past' | 'future', index: number) => string | null;
  clearHistory: () => void;
  setHistoryOpen: (open: boolean) => void;
  mutateProject: (
    fn: (draft: Project) => void,
    recordHistory?: boolean,
    meta?: HistoryMutationMeta
  ) => void;

  setCurrentTime: (t: number) => void;
  setPlaying: (playing: boolean) => void;
  toggleLoopPlayback: () => void;
  selectLayer: (id: string | null) => void;
  selectMask: (id: string | null) => void;
  selectEffect: (id: string | null) => void;
  setSelectedPropertyPath: (path: string) => void;
  setActiveDock: (tab: DockTab | null) => void;
  setActiveTool: (tool: CanvasTool) => void;

  addLayer: (layer: Layer) => void;
  updateLayer: (
    layerId: string,
    updater: (layer: Layer) => void,
    recordHistory?: boolean,
    meta?: HistoryMutationMeta
  ) => void;
  deleteLayer: (layerId: string) => void;
  duplicateLayer: (layerId: string) => void;
  moveLayerOrder: (layerId: string, direction: 'up' | 'down') => void;
  splitLayerAtPlayhead: (layerId: string) => void;

  toggleStopwatch: (layerId: string, propPath: string, currentValue: number) => void;
  setAnimatedProperty: (
    layerId: string,
    propPath: string,
    value: number,
    recordHistory?: boolean,
    coalesce?: boolean
  ) => void;
  addOrUpdateKeyframe: (
    layerId: string,
    propPath: string,
    time: number,
    value: number,
    easing?: EasingType
  ) => void;
  deleteKeyframe: (layerId: string, propPath: string, kfId: string) => void;

  copyLayer: (layerId: string) => void;
  pasteLayer: () => boolean;
  copyEffect: (effect: EffectInstance) => void;
  pasteEffectToLayer: (layerId: string) => boolean;
  copyAnimation: (layerId: string) => void;
  pasteAnimationToLayer: (layerId: string) => boolean;

  addMarker: (marker: Omit<TimelineMarker, 'id'>) => void;
  deleteMarker: (markerId: string) => void;
  addMask: (layerId: string, mask: MaskItem) => void;

  setGraphEditorOpen: (open: boolean) => void;
  setExportOpen: (open: boolean) => void;
  setMagicTouchOpen: (open: boolean) => void;
  setFontManagerOpen: (open: boolean) => void;
  setMediaLibraryOpen: (open: boolean) => void;
  markSaved: () => void;
}

const MAX_UNDO_STEPS = 120;

function cloneProject(p: Project): Project {
  return structuredClone(p);
}

function projectsStructurallyEqual(a: Project, b: Project): boolean {
  const { updatedAt: _ua, ...restA } = a;
  const { updatedAt: _ub, ...restB } = b;
  return JSON.stringify(restA) === JSON.stringify(restB);
}

export const useEditorStore = create<EditorState>((set, get) => ({
  project: null,
  history: createHistoryState<Project>(MAX_UNDO_STEPS),
  past: [],
  future: [],
  historyOpen: false,
  selectedLayerId: null,
  selectedMaskId: null,
  selectedEffectId: null,
  selectedPropertyPath: 'transform.x',
  currentTime: 0,
  isPlaying: false,
  loopPlayback: true,
  activeDock: null,
  activeTool: 'select',
  stopwatchArmed: {},
  layerClipboard: null,
  effectClipboard: null,
  animationClipboard: null,
  graphEditorOpen: false,
  exportOpen: false,
  magicTouchOpen: false,
  fontManagerOpen: false,
  mediaLibraryOpen: false,
  dirty: false,

  openProject: (project) => {
    const firstLayer = project.compositions[0]?.layers[project.compositions[0].layers.length - 1]?.id ?? null;
    const history = createHistoryState<Project>(MAX_UNDO_STEPS);
    set({
      project: cloneProject(project),
      history,
      past: history.past,
      future: history.future,
      historyOpen: false,
      selectedLayerId: firstLayer,
      selectedMaskId: null,
      selectedEffectId: null,
      currentTime: 0,
      isPlaying: false,
      activeDock: null,
      dirty: false,
    });
  },

  closeProject: () => {
    const history = createHistoryState<Project>(MAX_UNDO_STEPS);
    set({
      project: null,
      history,
      past: history.past,
      future: history.future,
      historyOpen: false,
      selectedLayerId: null,
      isPlaying: false,
      activeDock: null,
    });
  },

  getActiveComp: () => {
    const p = get().project;
    if (!p) return null;
    return p.compositions.find((c) => c.id === p.activeCompositionId) ?? p.compositions[0] ?? null;
  },

  getSelectedLayer: () => {
    const comp = get().getActiveComp();
    const id = get().selectedLayerId;
    if (!comp || !id) return null;
    return comp.layers.find((l) => l.id === id) ?? null;
  },

  pushUndoSnapshot: (label = 'Edit project', category = 'project') => {
    const cur = get().project;
    if (!cur) return;
    set((s) => {
      const history = recordHistoryEntry(s.history, cloneProject(cur), label, category);
      return {
        history,
        past: history.past,
        future: history.future,
      };
    });
  },

  beginHistoryTransaction: (label, category = 'project') => {
    const cur = get().project;
    if (!cur) return;
    set((s) => {
      const history = beginTx(s.history, cloneProject(cur), label, category);
      return { history };
    });
  },

  commitHistoryTransaction: () => {
    const cur = get().project;
    if (!cur) return;
    set((s) => {
      const history = commitTx(s.history, cur, projectsStructurallyEqual);
      return {
        history,
        past: history.past,
        future: history.future,
      };
    });
  },

  undo: () => {
    const { history, project } = get();
    if (!project) return null;
    const res = undoHistory(history, project, cloneProject);
    if (!res.restored) return null;
    set({
      project: res.restored,
      history: res.state,
      past: res.state.past,
      future: res.state.future,
      dirty: true,
    });
    return res.entry;
  },

  redo: () => {
    const { history, project } = get();
    if (!project) return null;
    const res = redoHistory(history, project, cloneProject);
    if (!res.restored) return null;
    set({
      project: res.restored,
      history: res.state,
      past: res.state.past,
      future: res.state.future,
      dirty: true,
    });
    return res.entry;
  },

  jumpToHistory: (side, index) => {
    const { history, project } = get();
    if (!project) return null;
    const res = jumpToHistoryTarget(history, side, index, project, cloneProject);
    if (!res.restored) return null;
    set({
      project: res.restored,
      history: res.state,
      past: res.state.past,
      future: res.state.future,
      dirty: true,
    });
    return res.label;
  },

  clearHistory: () => {
    const history = createHistoryState<Project>(MAX_UNDO_STEPS);
    set({ history, past: history.past, future: history.future });
  },

  setHistoryOpen: (historyOpen) => set({ historyOpen }),

  mutateProject: (fn, recordHistory = true, meta) => {
    const cur = get().project;
    if (!cur) return;
    const prevSnap = recordHistory ? cloneProject(cur) : null;
    const draft = cloneProject(cur);
    fn(draft);
    draft.updatedAt = Date.now();
    set((s) => {
      const history = prevSnap
        ? recordHistoryEntry(
            s.history,
            prevSnap,
            meta?.label ?? 'Edit project',
            meta?.category ?? 'project',
            {
              coalesceKey: meta?.coalesceKey,
              coalesceWindowMs: meta?.coalesceWindowMs,
            }
          )
        : s.history;
      return {
        project: draft,
        history,
        past: history.past,
        future: history.future,
        dirty: true,
      };
    });
  },

  setCurrentTime: (t) => {
    const comp = get().getActiveComp();
    const max = comp ? comp.duration : 10;
    set({ currentTime: Math.max(0, Math.min(max, Number(t.toFixed(3)))) });
  },

  setPlaying: (isPlaying) => set({ isPlaying }),
  toggleLoopPlayback: () => set((s) => ({ loopPlayback: !s.loopPlayback })),
  selectLayer: (id) => set({ selectedLayerId: id, selectedMaskId: null, selectedEffectId: null }),
  selectMask: (id) => set({ selectedMaskId: id }),
  selectEffect: (id) => set({ selectedEffectId: id }),
  setSelectedPropertyPath: (selectedPropertyPath) => set({ selectedPropertyPath }),
  setActiveDock: (tab) => set((s) => ({ activeDock: s.activeDock === tab ? null : tab })),
  setActiveTool: (activeTool) => set({ activeTool }),

  addLayer: (layer) => {
    get().mutateProject(
      (draft) => {
        const comp = draft.compositions.find((c) => c.id === draft.activeCompositionId) ?? draft.compositions[0];
        if (comp) comp.layers.push(layer);
      },
      true,
      { label: `Add layer: ${layer.name}`, category: 'layer' }
    );
    set({ selectedLayerId: layer.id });
  },

  updateLayer: (layerId, updater, recordHistory = true, meta) => {
    get().mutateProject(
      (draft) => {
        const comp = draft.compositions.find((c) => c.id === draft.activeCompositionId) ?? draft.compositions[0];
        const target = comp?.layers.find((l) => l.id === layerId);
        if (target) updater(target);
      },
      recordHistory,
      { label: meta?.label ?? 'Update layer', category: meta?.category ?? 'layer', coalesceKey: meta?.coalesceKey }
    );
  },

  deleteLayer: (layerId) => {
    const layerName = get().getActiveComp()?.layers.find((l) => l.id === layerId)?.name ?? 'Layer';
    get().mutateProject(
      (draft) => {
        const comp = draft.compositions.find((c) => c.id === draft.activeCompositionId) ?? draft.compositions[0];
        if (comp) comp.layers = comp.layers.filter((l) => l.id !== layerId);
      },
      true,
      { label: `Delete layer: ${layerName}`, category: 'layer' }
    );
    if (get().selectedLayerId === layerId) {
      const comp = get().getActiveComp();
      set({ selectedLayerId: comp?.layers[comp.layers.length - 1]?.id ?? null });
    }
  },

  duplicateLayer: (layerId) => {
    const comp = get().getActiveComp();
    const orig = comp?.layers.find((l) => l.id === layerId);
    if (!orig) return;
    const copy: Layer = {
      ...structuredClone(orig),
      id: uid('lyr'),
      name: `${orig.name} Copy`,
      transform: { ...orig.transform, x: orig.transform.x + 24, y: orig.transform.y + 24 },
    };
    get().addLayer(copy);
  },

  moveLayerOrder: (layerId, direction) => {
    get().mutateProject(
      (draft) => {
        const comp = draft.compositions.find((c) => c.id === draft.activeCompositionId) ?? draft.compositions[0];
        if (!comp) return;
        const idx = comp.layers.findIndex((l) => l.id === layerId);
        if (idx === -1) return;
        const swapIdx = direction === 'up' ? idx + 1 : idx - 1;
        if (swapIdx < 0 || swapIdx >= comp.layers.length) return;
        const [item] = comp.layers.splice(idx, 1);
        comp.layers.splice(swapIdx, 0, item);
      },
      true,
      { label: `Move layer ${direction}`, category: 'layer' }
    );
  },

  splitLayerAtPlayhead: (layerId) => {
    const t = get().currentTime;
    get().mutateProject(
      (draft) => {
        const comp = draft.compositions.find((c) => c.id === draft.activeCompositionId) ?? draft.compositions[0];
        if (!comp) return;
        const idx = comp.layers.findIndex((l) => l.id === layerId);
        if (idx === -1) return;
        const layer = comp.layers[idx];
        if (t <= layer.inTime + 0.05 || t >= layer.outTime - 0.05) return;

        const rightHalf: Layer = {
          ...structuredClone(layer),
          id: uid('lyr'),
          name: `${layer.name} (Split)`,
          inTime: Number(t.toFixed(3)),
          startOffset: Number((layer.startOffset + (t - layer.inTime)).toFixed(3)),
        };
        layer.outTime = Number(t.toFixed(3));
        comp.layers.splice(idx + 1, 0, rightHalf);
      },
      true,
      { label: `Split layer @ ${t.toFixed(2)}s`, category: 'timeline' }
    );
  },

  toggleStopwatch: (layerId, propPath, currentValue) => {
    const key = `${layerId}:${propPath}`;
    const armed = Boolean(get().stopwatchArmed[key]);
    const t = get().currentTime;
    set((s) => ({
      stopwatchArmed: { ...s.stopwatchArmed, [key]: !armed },
      selectedPropertyPath: propPath,
    }));
    if (!armed) {
      get().addOrUpdateKeyframe(layerId, propPath, t, currentValue, 'easeInOut');
    }
  },

  setAnimatedProperty: (layerId, propPath, value, recordHistory = true, coalesce = false) => {
    const key = `${layerId}:${propPath}`;
    const armed = Boolean(get().stopwatchArmed[key]);
    const layer = get().getActiveComp()?.layers.find((l) => l.id === layerId);
    const hasKfs = Boolean(layer?.keyframes[propPath]?.length);
    const t = get().currentTime;
    const isKeyframeEdit = armed || hasKfs;
    const propLabel = formatPropertyLabel(propPath);

    get().updateLayer(
      layerId,
      (l) => {
        if (propPath === 'transform.x') l.transform.x = value;
        else if (propPath === 'transform.y') l.transform.y = value;
        else if (propPath === 'transform.scaleX') {
          l.transform.scaleX = value;
          if (l.transform.linkScale) l.transform.scaleY = value;
        } else if (propPath === 'transform.scaleY') {
          l.transform.scaleY = value;
          if (l.transform.linkScale) l.transform.scaleX = value;
        } else if (propPath === 'transform.rotation') l.transform.rotation = value;
        else if (propPath === 'opacity') l.opacity = value;
        else if (propPath === 'shape.trimEnd' && l.shape) l.shape.trimEnd = value;
        else if (propPath === 'shape.trimStart' && l.shape) l.shape.trimStart = value;

        if (armed || hasKfs) {
          const list = l.keyframes[propPath] ? [...l.keyframes[propPath]] : [];
          const existingIdx = list.findIndex((k) => Math.abs(k.time - t) < 0.03);
          if (existingIdx >= 0) {
            list[existingIdx] = { ...list[existingIdx], value };
          } else {
            list.push({ id: uid('kf'), time: t, value, easing: 'easeInOut' });
          }
          l.keyframes[propPath] = sortKeyframes(list);
        }
      },
      recordHistory,
      {
        label: isKeyframeEdit ? `Keyframe ${propLabel} @ ${t.toFixed(2)}s` : `Adjust ${propLabel}`,
        category: isKeyframeEdit ? 'keyframe' : 'layer',
        coalesceKey: coalesce ? `prop:${layerId}:${propPath}` : undefined,
      }
    );
  },

  addOrUpdateKeyframe: (layerId, propPath, time, value, easing = 'easeInOut') => {
    const propLabel = formatPropertyLabel(propPath);
    get().updateLayer(
      layerId,
      (l) => {
        const list = l.keyframes[propPath] ? [...l.keyframes[propPath]] : [];
        const existingIdx = list.findIndex((k) => Math.abs(k.time - time) < 0.03);
        if (existingIdx >= 0) {
          list[existingIdx] = { ...list[existingIdx], value, easing };
        } else {
          list.push({ id: uid('kf'), time: Number(time.toFixed(3)), value, easing });
        }
        l.keyframes[propPath] = sortKeyframes(list);
      },
      true,
      { label: `Set keyframe · ${propLabel} @ ${time.toFixed(2)}s`, category: 'keyframe' }
    );
  },

  deleteKeyframe: (layerId, propPath, kfId) => {
    const propLabel = formatPropertyLabel(propPath);
    get().updateLayer(
      layerId,
      (l) => {
        const list = l.keyframes[propPath] ?? [];
        l.keyframes[propPath] = list.filter((k) => k.id !== kfId);
      },
      true,
      { label: `Delete keyframe · ${propLabel}`, category: 'keyframe' }
    );
  },

  copyLayer: (layerId) => {
    const l = get().getActiveComp()?.layers.find((x) => x.id === layerId);
    if (l) set({ layerClipboard: structuredClone(l) });
  },

  pasteLayer: () => {
    const clip = get().layerClipboard;
    if (!clip) return false;
    const copy: Layer = {
      ...structuredClone(clip),
      id: uid('lyr'),
      name: `${clip.name} Paste`,
    };
    get().addLayer(copy);
    return true;
  },

  copyEffect: (effect) => set({ effectClipboard: structuredClone(effect) }),

  pasteEffectToLayer: (layerId) => {
    const clip = get().effectClipboard;
    if (!clip) return false;
    get().updateLayer(
      layerId,
      (l) => {
        l.effects.push({ ...structuredClone(clip), id: uid('fx') });
      },
      true,
      { label: `Paste effect: ${clip.presetName}`, category: 'effect' }
    );
    return true;
  },

  copyAnimation: (layerId) => {
    const l = get().getActiveComp()?.layers.find((x) => x.id === layerId);
    if (l) {
      set({
        animationClipboard: {
          keyframes: structuredClone(l.keyframes),
          loopMode: l.loopMode,
        },
      });
    }
  },

  pasteAnimationToLayer: (layerId) => {
    const clip = get().animationClipboard;
    if (!clip || Object.keys(clip.keyframes).length === 0) return false;
    get().updateLayer(
      layerId,
      (l) => {
        const cloned: KeyframeStore = {};
        for (const [path, list] of Object.entries(clip.keyframes)) {
          cloned[path] = list.map((k: Keyframe) => ({ ...k, id: uid('kf') }));
        }
        l.keyframes = { ...l.keyframes, ...cloned };
        l.loopMode = clip.loopMode;
      },
      true,
      { label: 'Paste keyframes & loop mode', category: 'keyframe' }
    );
    return true;
  },

  addMarker: (marker) => {
    get().mutateProject(
      (draft) => {
        const comp = draft.compositions.find((c) => c.id === draft.activeCompositionId) ?? draft.compositions[0];
        if (comp) comp.markers.push({ ...marker, id: uid('mk') });
      },
      true,
      { label: `Add marker: ${marker.label}`, category: 'timeline' }
    );
  },

  deleteMarker: (markerId) => {
    get().mutateProject(
      (draft) => {
        const comp = draft.compositions.find((c) => c.id === draft.activeCompositionId) ?? draft.compositions[0];
        if (comp) comp.markers = comp.markers.filter((m) => m.id !== markerId);
      },
      true,
      { label: 'Delete marker', category: 'timeline' }
    );
  },

  addMask: (layerId, mask) => {
    get().updateLayer(
      layerId,
      (l) => {
        l.masks.push(mask);
      },
      true,
      { label: `Add mask: ${mask.name}`, category: 'layer' }
    );
    set({ selectedMaskId: mask.id });
  },

  setGraphEditorOpen: (graphEditorOpen) => set({ graphEditorOpen }),
  setExportOpen: (exportOpen) => set({ exportOpen }),
  setMagicTouchOpen: (magicTouchOpen) => set({ magicTouchOpen }),
  setFontManagerOpen: (fontManagerOpen) => set({ fontManagerOpen }),
  setMediaLibraryOpen: (mediaLibraryOpen) => set({ mediaLibraryOpen }),
  markSaved: () => set({ dirty: false }),
}));
