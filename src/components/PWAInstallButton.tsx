import React, { useState } from 'react';
import { Download, Smartphone, CheckCircle2, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return (
      <div className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold">
        <CheckCircle2 size={13} />
        <span>Application WeScore installée</span>
      </div>
    );
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`flex items-center justify-center space-x-2 rounded-xl bg-gradient-to-r from-[#0284C7] to-[#38BDF8] text-white font-bold shadow-sm hover:opacity-95 transition-all ${
          compact ? 'px-3 py-1.5 text-[11px]' : 'w-full py-3 px-4 text-xs'
        }`}
      >
        <Download size={15} />
        <span>Installer l&apos;application WeScore (Notifications arrière-plan)</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`flex items-center justify-center space-x-2 rounded-xl border border-sky-200 bg-sky-50 text-[#0284C7] font-bold hover:bg-sky-100 transition-colors ${
            compact ? 'px-3 py-1.5 text-[11px]' : 'w-full py-3 px-4 text-xs'
          }`}
        >
          <Smartphone size={15} />
          <span>Installer WeScore sur iPhone / iPad (Requis pour Push iOS)</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm rounded-3xl bg-white border border-slate-200 p-5 shadow-2xl space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-slate-900">
                  Installer WeScore sur iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1.5 rounded-full bg-slate-100 text-slate-500"
                >
                  <X size={16} />
                </button>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Pour recevoir les alertes de buts et les messages WhatsApp WeScore même quand l&apos;app est fermée sur iOS :
              </p>
              <ol className="text-xs text-slate-800 space-y-2 list-decimal pl-4 font-medium">
                <li>Appuyez sur le bouton <strong>Partager</strong> en bas de Safari.</li>
                <li>Faites défiler et choisissez <strong>Sur l&apos;écran d&apos;accueil</strong>.</li>
                <li>Ouvrez WeScore depuis votre écran d&apos;accueil puis autorisez les alertes.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2.5 rounded-xl bg-[#0284C7] text-white text-xs font-bold"
              >
                Compris
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
