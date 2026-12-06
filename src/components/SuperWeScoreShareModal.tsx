import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Download, Share2, Copy, Check, Sparkles, Award } from 'lucide-react';
import { renderSuperWeScoreStoryDataUrl } from '../utils/ratingsAndCards';
import { useToast } from './ToastProvider';

interface SuperWeScoreShareModalProps {
  isOpen: boolean;
  playerName: string;
  clubName: string;
  position?: string;
  jersey?: string;
  note: number;
  totalFans: number;
  evolutionDelta: number | null;
  techniqueAvg: number;
  mentalAvg: number;
  impactAvg: number;
  photoUrl?: string;
  isVerifiedPlayer?: boolean;
  onClose: () => void;
}

export function SuperWeScoreShareModal({
  isOpen,
  playerName,
  clubName,
  position,
  jersey,
  note,
  totalFans,
  evolutionDelta,
  techniqueAvg,
  mentalAvg,
  impactAvg,
  photoUrl,
  isVerifiedPlayer = false,
  onClose,
}: SuperWeScoreShareModalProps) {
  const [imageUrl, setImageUrl] = useState<string>('');
  const [isRendering, setIsRendering] = useState(false);
  const [copied, setCopied] = useState(false);
  const { showToast } = useToast();

  const isMotm = note >= 8.0;
  const shareText = `${playerName.toUpperCase()} - ${note.toFixed(1)} / 10 - ${
    isMotm ? 'Homme du match WeScore' : 'Note WeScore'
  } - ${
    totalFans > 0
      ? `Noté par ${totalFans.toLocaleString('fr-FR')} fan${totalFans > 1 ? 's' : ''}`
      : 'Carte officielle WeScore'
  }`;

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setIsRendering(true);
    void renderSuperWeScoreStoryDataUrl({
      playerName,
      clubName,
      position,
      jersey,
      note,
      totalFans,
      evolutionDelta,
      techniqueAvg,
      mentalAvg,
      impactAvg,
      photoUrl,
      isMotm,
      isVerifiedPlayer,
    })
      .then((url) => {
        if (active) setImageUrl(url);
      })
      .finally(() => {
        if (active) setIsRendering(false);
      });

    return () => {
      active = false;
    };
  }, [
    isOpen,
    playerName,
    clubName,
    position,
    jersey,
    note,
    totalFans,
    evolutionDelta,
    techniqueAvg,
    mentalAvg,
    impactAvg,
    photoUrl,
    isMotm,
    isVerifiedPlayer,
  ]);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleDownload = () => {
    if (!imageUrl) return;
    const link = document.createElement('a');
    link.href = imageUrl;
    link.download = `wescore-${playerName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
    link.click();
    showToast({
      title: 'Carte Super WeScore téléchargée !',
      message: 'Prête à être publiée en Story Instagram.',
      type: 'success',
    });
  };

  const handleNativeShare = async () => {
    try {
      if (navigator.share && imageUrl) {
        const res = await fetch(imageUrl);
        const blob = await res.blob();
        const file = new File([blob], `wescore-${playerName}.png`, { type: 'image/png' });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({
            title: `${playerName} · Note WeScore`,
            text: shareText,
            files: [file],
          });
          return;
        }
        await navigator.share({
          title: `${playerName} · Note WeScore`,
          text: shareText,
        });
        return;
      }
      handleDownload();
    } catch {
      handleDownload();
    }
  };

  const handleCopyText = () => {
    void navigator.clipboard?.writeText(shareText);
    setCopied(true);
    showToast({ title: 'Texte Super WeScore copié !', type: 'success' });
    setTimeout(() => setCopied(false), 2200);
  };

  return createPortal(
    <div className="fixed inset-0 z-[95] bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-[#0B1220] border border-amber-400/40 rounded-3xl w-full max-w-md max-h-[92vh] overflow-y-auto p-4 sm:p-5 space-y-4 shadow-2xl text-white">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 rounded-xl bg-amber-400/20 border border-amber-400/50 flex items-center justify-center text-amber-300">
              <Sparkles size={16} />
            </div>
            <div>
              <h3 className="text-sm font-black text-white">Super WeScore Story</h3>
              <p className="text-[11px] text-amber-200/80">
                Carte officielle prête pour Instagram
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-zinc-300"
          >
            <X size={16} />
          </button>
        </div>

        {/* Highlight Banner */}
        <div className="rounded-2xl bg-gradient-to-r from-amber-500/20 via-sky-500/15 to-amber-500/20 border border-amber-400/40 px-3.5 py-2.5 text-center space-y-0.5">
          <p className="text-xs font-black text-amber-200 flex items-center justify-center space-x-1.5">
            <Award size={14} />
            <span>{shareText}</span>
          </p>
        </div>

        {/* Rendered PNG Story Card Preview */}
        <div className="rounded-2xl overflow-hidden border border-white/15 bg-slate-950 flex items-center justify-center min-h-[280px]">
          {isRendering || !imageUrl ? (
            <div className="py-16 text-xs text-zinc-400 animate-pulse">
              Génération de la carte Super WeScore...
            </div>
          ) : (
            <img
              src={imageUrl}
              alt={`Super WeScore ${playerName}`}
              className="w-full h-auto max-h-[52vh] object-contain"
            />
          )}
        </div>

        {/* Share & Download Actions */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleDownload}
            disabled={!imageUrl}
            className="min-h-[46px] rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-bold inline-flex items-center justify-center space-x-1.5 disabled:opacity-50"
          >
            <Download size={15} />
            <span>Télécharger</span>
          </button>
          <button
            type="button"
            onClick={() => void handleNativeShare()}
            disabled={!imageUrl}
            className="min-h-[46px] rounded-xl bg-gradient-to-r from-amber-400 via-amber-500 to-orange-500 text-slate-950 text-xs font-black inline-flex items-center justify-center space-x-1.5 shadow-lg disabled:opacity-50"
          >
            <Share2 size={15} />
            <span>Partager en Story</span>
          </button>
        </div>

        <button
          type="button"
          onClick={handleCopyText}
          className="w-full min-h-[40px] rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 text-xs font-semibold inline-flex items-center justify-center space-x-1.5"
        >
          {copied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
          <span>{copied ? 'Texte copié !' : 'Copier le texte de la note'}</span>
        </button>
      </div>
    </div>,
    document.body
  );
}
