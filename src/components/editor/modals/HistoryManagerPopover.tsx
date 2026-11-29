import React from 'react';
import {
  Clock,
  Diamond,
  FolderKanban,
  History,
  Layers,
  Redo2,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { useEditorStore } from '../../../store/useEditorStore';
import { useAppStore } from '../../../store/useAppStore';
import { HistoryCategory } from '../../../engine/historyManager';

function categoryIcon(cat: HistoryCategory) {
  switch (cat) {
    case 'keyframe':
      return <Diamond className="w-3.5 h-3.5 text-[#3DE0FF]" />;
    case 'effect':
      return <Sparkles className="w-3.5 h-3.5 text-[#7C5CFF]" />;
    case 'layer':
      return <Layers className="w-3.5 h-3.5 text-emerald-400" />;
    case 'timeline':
      return <Clock className="w-3.5 h-3.5 text-amber-400" />;
    default:
      return <FolderKanban className="w-3.5 h-3.5 text-[var(--sf-text-muted)]" />;
  }
}

function formatClock(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(
    d.getSeconds()
  ).padStart(2, '0')}`;
}

export const HistoryManagerPopover: React.FC = () => {
  const {
    historyOpen,
    setHistoryOpen,
    past,
    future,
    undo,
    redo,
    jumpToHistory,
    clearHistory,
  } = useEditorStore();
  const { showToast } = useAppStore();

  if (!historyOpen) return null;

  const latestPast = past[past.length - 1];
  const nextFuture = future[0];

  const handleUndo = () => {
    const entry = undo();
    if (entry) showToast(`Undid: ${entry.label}`, 'info');
  };

  const handleRedo = () => {
    const entry = redo();
    if (entry) showToast(`Redid: ${entry.label}`, 'info');
  };

  return (
    <div
      role="dialog"
      aria-label="Global Edit History"
      data-testid="history-manager-panel"
      className="fixed top-14 right-2 sm:right-4 z-40 w-[min(92vw,360px)] rounded-3xl liquid-glass-strong border border-[var(--sf-border)] shadow-[0_20px_60px_rgba(0,0,0,0.7)] overflow-hidden flex flex-col max-h-[68vh]"
    >
      <div className="px-4 py-3 border-b border-[var(--sf-border)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <History className="w-4 h-4 text-[#3DE0FF] shrink-0" />
          <div className="min-w-0">
            <h2 className="text-xs sm:text-sm font-semibold truncate">Edit History</h2>
            <p className="text-[10px] font-mono-num text-[var(--sf-text-muted)]">
              {past.length} undo · {future.length} redo
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {(past.length > 0 || future.length > 0) && (
            <button
              type="button"
              onClick={() => {
                clearHistory();
                showToast('History cleared', 'info');
              }}
              aria-label="Clear history"
              className="min-h-[34px] px-2.5 rounded-xl bg-white/5 hover:bg-rose-500/15 text-[11px] text-[var(--sf-text-muted)] hover:text-rose-300 flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              <span>Clear</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setHistoryOpen(false)}
            aria-label="Close history"
            className="min-w-[34px] min-h-[34px] rounded-xl flex items-center justify-center hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Quick Undo / Redo Action Strip */}
      <div className="px-3 py-2 border-b border-[var(--sf-border)] grid grid-cols-2 gap-2 bg-black/15">
        <button
          type="button"
          onClick={handleUndo}
          disabled={!latestPast}
          className="min-h-[38px] px-2.5 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-35 text-xs font-medium flex items-center gap-1.5 cursor-pointer min-w-0"
        >
          <Undo2 className="w-3.5 h-3.5 text-[#3DE0FF] shrink-0" />
          <span className="truncate">{latestPast ? `Undo: ${latestPast.label}` : 'Nothing to undo'}</span>
        </button>
        <button
          type="button"
          onClick={handleRedo}
          disabled={!nextFuture}
          className="min-h-[38px] px-2.5 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-35 text-xs font-medium flex items-center gap-1.5 cursor-pointer min-w-0"
        >
          <Redo2 className="w-3.5 h-3.5 text-[#7C5CFF] shrink-0" />
          <span className="truncate">{nextFuture ? `Redo: ${nextFuture.label}` : 'Nothing to redo'}</span>
        </button>
      </div>

      {/* History Timeline Stack */}
      <div className="p-2.5 overflow-y-auto space-y-1">
        {past.length === 0 && future.length === 0 ? (
          <p className="text-xs text-[var(--sf-text-muted)] text-center py-6 px-3">
            No edits recorded yet. Keyframe changes, effect adjustments, and layer edits appear here.
          </p>
        ) : (
          <>
            {/* Redoable Future Steps (newest redo at bottom, furthest future at top) */}
            {[...future].reverse().map((entry, revIdx) => {
              const origIdx = future.length - 1 - revIdx;
              return (
                <button
                  key={`f_${entry.id}_${origIdx}`}
                  type="button"
                  onClick={() => {
                    const label = jumpToHistory('future', origIdx);
                    if (label) showToast(`Redid to: ${label}`, 'info');
                  }}
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-white/[0.03] hover:bg-white/10 opacity-55 hover:opacity-95 flex items-center justify-between gap-2 text-left transition-opacity cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {categoryIcon(entry.category)}
                    <span className="text-xs truncate">{entry.label}</span>
                  </div>
                  <span className="text-[10px] font-mono-num text-[var(--sf-text-muted)] shrink-0">
                    Redo
                  </span>
                </button>
              );
            })}

            {/* Current Active Marker */}
            <div className="px-3 py-1.5 rounded-xl bg-[#7C5CFF]/20 border border-[#7C5CFF]/40 flex items-center justify-between text-xs font-medium text-white">
              <span>Current State</span>
              <span className="text-[10px] font-mono-num text-[#3DE0FF]">Active</span>
            </div>

            {/* Undoable Past Steps (most recent first) */}
            {[...past].reverse().map((entry, revIdx) => {
              const origIdx = past.length - 1 - revIdx;
              return (
                <button
                  key={`p_${entry.id}_${origIdx}`}
                  type="button"
                  onClick={() => {
                    const label = jumpToHistory('past', origIdx);
                    if (label) showToast(`Reverted: ${label}`, 'info');
                  }}
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-black/20 hover:bg-white/10 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {categoryIcon(entry.category)}
                    <span className="text-xs truncate">{entry.label}</span>
                  </div>
                  <span className="text-[10px] font-mono-num text-[var(--sf-text-muted)] shrink-0">
                    {formatClock(entry.timestamp)}
                  </span>
                </button>
              );
            })}
          </>
        )}
      </div>
    </div>
  );
};
