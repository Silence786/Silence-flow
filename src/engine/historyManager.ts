export type HistoryCategory = 'keyframe' | 'effect' | 'layer' | 'timeline' | 'project';

export interface HistoryEntry<T> {
  id: string;
  label: string;
  category: HistoryCategory;
  timestamp: number;
  coalesceKey?: string;
  snapshot: T;
}

export interface HistoryTransaction<T> {
  label: string;
  category: HistoryCategory;
  beforeSnapshot: T;
  startedAt: number;
}

export interface HistoryState<T> {
  past: HistoryEntry<T>[];
  future: HistoryEntry<T>[];
  maxSteps: number;
  activeTransaction: HistoryTransaction<T> | null;
}

const DEFAULT_COALESCE_WINDOW_MS = 900;

function makeHistoryId(): string {
  return `hist_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;
}

export function createHistoryState<T>(maxSteps = 120): HistoryState<T> {
  return {
    past: [],
    future: [],
    maxSteps: Math.max(10, maxSteps),
    activeTransaction: null,
  };
}

export function formatPropertyLabel(propPath: string): string {
  switch (propPath) {
    case 'transform.x':
      return 'Position X';
    case 'transform.y':
      return 'Position Y';
    case 'transform.scaleX':
      return 'Scale X';
    case 'transform.scaleY':
      return 'Scale Y';
    case 'transform.rotation':
      return 'Rotation';
    case 'opacity':
      return 'Opacity';
    case 'shape.trimEnd':
      return 'Trim End';
    case 'shape.trimStart':
      return 'Trim Start';
    default:
      return propPath;
  }
}

export function recordHistoryEntry<T>(
  state: HistoryState<T>,
  beforeSnapshot: T,
  label: string,
  category: HistoryCategory = 'project',
  opts?: {
    coalesceKey?: string;
    coalesceWindowMs?: number;
    now?: number;
  }
): HistoryState<T> {
  const now = opts?.now ?? Date.now();
  const windowMs = opts?.coalesceWindowMs ?? DEFAULT_COALESCE_WINDOW_MS;
  const coalesceKey = opts?.coalesceKey;

  if (coalesceKey && state.past.length > 0) {
    const top = state.past[state.past.length - 1];
    if (top.coalesceKey === coalesceKey && now - top.timestamp <= windowMs) {
      const updatedTop: HistoryEntry<T> = {
        ...top,
        label,
        category,
        timestamp: now,
      };
      return {
        ...state,
        past: [...state.past.slice(0, -1), updatedTop],
        future: [],
      };
    }
  }

  const entry: HistoryEntry<T> = {
    id: makeHistoryId(),
    label,
    category,
    timestamp: now,
    coalesceKey,
    snapshot: beforeSnapshot,
  };

  return {
    ...state,
    past: [...state.past.slice(-(state.maxSteps - 1)), entry],
    future: [],
  };
}

export function beginHistoryTransaction<T>(
  state: HistoryState<T>,
  beforeSnapshot: T,
  label: string,
  category: HistoryCategory = 'project',
  now = Date.now()
): HistoryState<T> {
  if (state.activeTransaction) {
    return {
      ...state,
      activeTransaction: {
        ...state.activeTransaction,
        label,
        category,
      },
    };
  }
  return {
    ...state,
    activeTransaction: {
      label,
      category,
      beforeSnapshot,
      startedAt: now,
    },
  };
}

export function commitHistoryTransaction<T>(
  state: HistoryState<T>,
  currentSnapshot: T,
  isEqual?: (a: T, b: T) => boolean,
  now = Date.now()
): HistoryState<T> {
  const tx = state.activeTransaction;
  if (!tx) return state;

  if (isEqual && isEqual(tx.beforeSnapshot, currentSnapshot)) {
    return {
      ...state,
      activeTransaction: null,
    };
  }

  const next = recordHistoryEntry(
    { ...state, activeTransaction: null },
    tx.beforeSnapshot,
    tx.label,
    tx.category,
    { now }
  );
  return next;
}

export function cancelHistoryTransaction<T>(
  state: HistoryState<T>
): { state: HistoryState<T>; restored: T | null } {
  if (!state.activeTransaction) {
    return { state, restored: null };
  }
  const restored = state.activeTransaction.beforeSnapshot;
  return {
    state: { ...state, activeTransaction: null },
    restored,
  };
}

export function undoHistory<T>(
  state: HistoryState<T>,
  currentSnapshot: T,
  cloneFn: (val: T) => T,
  now = Date.now()
): { state: HistoryState<T>; restored: T | null; entry: HistoryEntry<T> | null } {
  if (state.activeTransaction) {
    const restored = cloneFn(state.activeTransaction.beforeSnapshot);
    const redoEntry: HistoryEntry<T> = {
      id: makeHistoryId(),
      label: state.activeTransaction.label,
      category: state.activeTransaction.category,
      timestamp: now,
      snapshot: cloneFn(currentSnapshot),
    };
    return {
      state: {
        ...state,
        activeTransaction: null,
        future: [redoEntry, ...state.future.slice(0, state.maxSteps - 1)],
      },
      restored,
      entry: redoEntry,
    };
  }

  if (state.past.length === 0) {
    return { state, restored: null, entry: null };
  }

  const target = state.past[state.past.length - 1];
  const redoEntry: HistoryEntry<T> = {
    id: target.id,
    label: target.label,
    category: target.category,
    timestamp: now,
    snapshot: cloneFn(currentSnapshot),
  };

  return {
    state: {
      ...state,
      past: state.past.slice(0, -1),
      future: [redoEntry, ...state.future.slice(0, state.maxSteps - 1)],
    },
    restored: cloneFn(target.snapshot),
    entry: target,
  };
}

export function redoHistory<T>(
  state: HistoryState<T>,
  currentSnapshot: T,
  cloneFn: (val: T) => T,
  now = Date.now()
): { state: HistoryState<T>; restored: T | null; entry: HistoryEntry<T> | null } {
  if (state.future.length === 0) {
    return { state, restored: null, entry: null };
  }

  const target = state.future[0];
  const undoEntry: HistoryEntry<T> = {
    id: target.id,
    label: target.label,
    category: target.category,
    timestamp: now,
    snapshot: cloneFn(currentSnapshot),
  };

  return {
    state: {
      ...state,
      activeTransaction: null,
      past: [...state.past.slice(-(state.maxSteps - 1)), undoEntry],
      future: state.future.slice(1),
    },
    restored: cloneFn(target.snapshot),
    entry: target,
  };
}

export function jumpToHistoryTarget<T>(
  state: HistoryState<T>,
  side: 'past' | 'future',
  index: number,
  currentSnapshot: T,
  cloneFn: (val: T) => T,
  now = Date.now()
): { state: HistoryState<T>; restored: T | null; label: string | null } {
  let workingState = state.activeTransaction
    ? { ...state, activeTransaction: null }
    : state;
  let workingCurrent = cloneFn(currentSnapshot);

  if (side === 'past') {
    if (index < 0 || index >= workingState.past.length) {
      return { state, restored: null, label: null };
    }
    const stepsBack = workingState.past.length - index;
    let lastLabel: string | null = null;
    for (let i = 0; i < stepsBack; i++) {
      const res = undoHistory(workingState, workingCurrent, cloneFn, now);
      if (!res.restored) break;
      workingState = res.state;
      workingCurrent = res.restored;
      lastLabel = res.entry?.label ?? lastLabel;
    }
    return { state: workingState, restored: workingCurrent, label: lastLabel };
  } else {
    if (index < 0 || index >= workingState.future.length) {
      return { state, restored: null, label: null };
    }
    const stepsForward = index + 1;
    let lastLabel: string | null = null;
    for (let i = 0; i < stepsForward; i++) {
      const res = redoHistory(workingState, workingCurrent, cloneFn, now);
      if (!res.restored) break;
      workingState = res.state;
      workingCurrent = res.restored;
      lastLabel = res.entry?.label ?? lastLabel;
    }
    return { state: workingState, restored: workingCurrent, label: lastLabel };
  }
}
