import React from 'react';
import { Mic, FolderOpen } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { t } from '../i18n/translations';

export const PermissionCardModal: React.FC = () => {
  const { permissionPrompt, setPermissionPrompt, settings } = useAppStore();
  const lang = settings.language;

  if (!permissionPrompt) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-3xl liquid-glass-strong p-6 space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-[#7C5CFF]/20 flex items-center justify-center">
          {permissionPrompt.kind === 'microphone' ? (
            <Mic className="w-6 h-6 text-[#3DE0FF]" />
          ) : (
            <FolderOpen className="w-6 h-6 text-[#7C5CFF]" />
          )}
        </div>
        <div className="space-y-1.5">
          <h3 className="text-base font-semibold">{t(lang, 'permissionRequired')}</h3>
          <p className="text-xs text-[var(--sf-text-muted)] leading-relaxed">
            {permissionPrompt.kind === 'microphone'
              ? 'SilenceFlow requests microphone access only while you record a voice-over track. Audio stays on your device.'
              : t(lang, 'permissionExplain')}
          </p>
        </div>
        <div className="flex gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => setPermissionPrompt(null)}
            className="flex-1 min-h-[44px] rounded-2xl liquid-glass text-xs font-medium cursor-pointer"
          >
            {t(lang, 'cancel')}
          </button>
          <button
            type="button"
            onClick={() => {
              const fn = permissionPrompt.onContinue;
              setPermissionPrompt(null);
              fn();
            }}
            className="flex-1 min-h-[44px] rounded-2xl bg-[#7C5CFF] text-white text-xs font-medium cursor-pointer"
          >
            {t(lang, 'grantAccess')}
          </button>
        </div>
      </div>
    </div>
  );
};
