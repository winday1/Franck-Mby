import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  AlertTriangle,
  Globe,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  Radio,
  RefreshCw,
  Tv,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';

interface LiveStreamPlayerProps {
  streamUrl: string;
  title: string;
  subtitle?: string;
  qualityBadge?: string;
  epgTitle?: string;
  onClose?: () => void;
}

interface QualityOption {
  index: number;
  label: string;
}

interface AudioOption {
  id: number;
  label: string;
}

export function LiveStreamPlayer({
  streamUrl,
  title,
  subtitle,
  qualityBadge,
  epgTitle,
  onClose,
}: LiveStreamPlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);

  const [useCorsProxy, setUseCorsProxy] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isBuffering, setIsBuffering] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [qualities, setQualities] = useState<QualityOption[]>([]);
  const [selectedQuality, setSelectedQuality] = useState<number>(-1);
  const [audioTracks, setAudioTracks] = useState<AudioOption[]>([]);
  const [selectedAudioTrack, setSelectedAudioTrack] = useState<number>(-1);

  const isDirectVideoFile = useMemo(() => {
    const lower = streamUrl.toLowerCase().split('?')[0];
    return lower.endsWith('.mp4') || lower.endsWith('.webm') || lower.endsWith('.ogg');
  }, [streamUrl]);

  const effectivePlaybackUrl = useMemo(() => {
    if (!streamUrl) return '';
    if (isDirectVideoFile || !useCorsProxy) return streamUrl;
    return `/api/streams/hls-proxy?url=${encodeURIComponent(streamUrl)}`;
  }, [streamUrl, useCorsProxy, isDirectVideoFile]);

  // Reset proxy state when changing channel
  useEffect(() => {
    setUseCorsProxy(false);
    setErrorMessage(null);
    setQualities([]);
    setSelectedQuality(-1);
    setAudioTracks([]);
    setSelectedAudioTrack(-1);
  }, [streamUrl]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !effectivePlaybackUrl) return;

    let destroyed = false;
    setIsBuffering(true);
    setErrorMessage(null);

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const attemptAutoPlay = () => {
      video
        .play()
        .then(() => {
          if (!destroyed) setIsPlaying(true);
        })
        .catch(() => {
          // If unmuted autoplay is blocked, try muted start so live picture appears immediately
          video.muted = true;
          setIsMuted(true);
          video
            .play()
            .then(() => {
              if (!destroyed) setIsPlaying(true);
            })
            .catch(() => {
              if (!destroyed) setIsPlaying(false);
            });
        });
    };

    if (!isDirectVideoFile && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
        backBufferLength: 30,
        maxBufferLength: 24,
      });
      hlsRef.current = hls;

      hls.loadSource(effectivePlaybackUrl);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, (_evt, data) => {
        if (destroyed) return;
        setIsBuffering(false);
        const levels: QualityOption[] = (data.levels || []).map((lvl, idx) => ({
          index: idx,
          label: lvl.height ? `${lvl.height}p` : `Flux ${idx + 1}`,
        }));
        setQualities(levels);
        setSelectedQuality(-1);

        if (hls.audioTracks && hls.audioTracks.length > 1) {
          setAudioTracks(
            hls.audioTracks.map((tr, idx) => ({
              id: idx,
              label: tr.name || tr.lang || `Audio ${idx + 1}`,
            }))
          );
          setSelectedAudioTrack(hls.audioTrack);
        }
        attemptAutoPlay();
      });

      hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, () => {
        if (destroyed || !hls.audioTracks || hls.audioTracks.length <= 1) return;
        setAudioTracks(
          hls.audioTracks.map((tr, idx) => ({
            id: idx,
            label: tr.name || tr.lang || `Audio ${idx + 1}`,
          }))
        );
        setSelectedAudioTrack(hls.audioTrack);
      });

      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (destroyed || !data.fatal) return;

        // Seamless automatic fallback to CORS proxy on first network failure
        if (!useCorsProxy && data.type === Hls.ErrorTypes.NETWORK_ERROR) {
          hls.destroy();
          hlsRef.current = null;
          setUseCorsProxy(true);
          return;
        }

        if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          hls.recoverMediaError();
          return;
        }

        setIsBuffering(false);
        setErrorMessage(
          'Impossible de charger ce flux vidéo. Vérifiez que le lien est actif ou activez le relais CORS.'
        );
      });

      return () => {
        destroyed = true;
        hls.destroy();
        hlsRef.current = null;
      };
    }

    // Native HLS (Safari/iOS) or MP4 direct
    video.src = effectivePlaybackUrl;
    const onLoaded = () => {
      if (destroyed) return;
      setIsBuffering(false);
      attemptAutoPlay();
    };
    const onError = () => {
      if (destroyed) return;
      if (!isDirectVideoFile && !useCorsProxy) {
        setUseCorsProxy(true);
        return;
      }
      setIsBuffering(false);
      setErrorMessage('Ce flux n’est pas compatible ou est temporairement hors ligne.');
    };
    video.addEventListener('loadedmetadata', onLoaded);
    video.addEventListener('error', onError);

    return () => {
      destroyed = true;
      video.removeEventListener('loadedmetadata', onLoaded);
      video.removeEventListener('error', onError);
      video.removeAttribute('src');
      video.load();
    };
  }, [effectivePlaybackUrl, isDirectVideoFile, useCorsProxy, reloadNonce]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      void video.play().then(() => setIsPlaying(true)).catch(() => {});
    } else {
      video.pause();
      setIsPlaying(false);
    }
  }, []);

  const toggleMute = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setIsMuted(video.muted);
  }, []);

  const jumpToLiveEdge = useCallback(() => {
    const video = videoRef.current;
    const hls = hlsRef.current;
    if (!video) return;
    if (hls && typeof hls.liveSyncPosition === 'number' && hls.liveSyncPosition > 0) {
      video.currentTime = hls.liveSyncPosition;
    } else if (Number.isFinite(video.duration) && video.duration > 0) {
      video.currentTime = Math.max(0, video.duration - 2);
    }
    if (video.paused) {
      void video.play().catch(() => {});
    }
  }, []);

  const handleQualityChange = (levelIdx: number) => {
    setSelectedQuality(levelIdx);
    if (hlsRef.current) {
      hlsRef.current.currentLevel = levelIdx;
    }
  };

  const handleAudioChange = (trackIdx: number) => {
    setSelectedAudioTrack(trackIdx);
    if (hlsRef.current) {
      hlsRef.current.audioTrack = trackIdx;
    }
  };

  const togglePictureInPicture = async () => {
    const video = videoRef.current;
    if (!video || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await video.requestPictureInPicture();
      }
    } catch {
      // Ignore unsupported browser state
    }
  };

  const toggleFullscreen = async () => {
    const container = containerRef.current;
    if (!container) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await container.requestFullscreen();
      }
    } catch {
      // Ignore fullscreen denial
    }
  };

  return (
    <div
      ref={containerRef}
      className="rounded-2xl overflow-hidden bg-[#09090B] border border-zinc-800 shadow-2xl"
    >
      {/* Top Bar */}
      <div className="px-3.5 py-2.5 bg-[#121216] border-b border-zinc-800/90 flex items-center justify-between gap-2">
        <div className="flex items-center space-x-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-sky-500/15 border border-sky-400/40 text-[#38BDF8] flex items-center justify-center shrink-0">
            <Tv size={15} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center space-x-1.5 min-w-0">
              <p className="text-xs font-black text-white truncate">{title}</p>
              {qualityBadge && (
                <span className="px-1.5 py-0.5 rounded bg-[#0284C7]/25 border border-[#38BDF8]/40 text-[#7DD3FC] text-[9px] font-black shrink-0">
                  {qualityBadge}
                </span>
              )}
            </div>
            {(epgTitle || subtitle) && (
              <p className="text-[11px] text-zinc-400 truncate">
                {epgTitle ? `À l'antenne : ${epgTitle}` : subtitle}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center space-x-1.5 shrink-0">
          {!isDirectVideoFile && (
            <button
              type="button"
              onClick={() => setUseCorsProxy((prev) => !prev)}
              title="Basculer le relais CORS serveur"
              className={`min-h-[36px] px-2.5 rounded-xl text-[10px] font-bold border inline-flex items-center space-x-1 whitespace-nowrap transition-colors ${
                useCorsProxy
                  ? 'bg-[#0284C7]/25 border-[#38BDF8]/60 text-[#7DD3FC]'
                  : 'bg-zinc-900 border-zinc-700 text-zinc-300'
              }`}
            >
              <Globe size={12} />
              <span>{useCorsProxy ? 'Relais ON' : 'Direct'}</span>
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer le lecteur"
              className="min-h-[36px] min-w-[36px] rounded-xl bg-zinc-900 border border-zinc-700 text-zinc-400 hover:text-white flex items-center justify-center"
            >
              <X size={15} />
            </button>
          )}
        </div>
      </div>

      {/* Video Viewport */}
      <div className="relative aspect-video w-full bg-black flex items-center justify-center">
        <video
          ref={videoRef}
          playsInline
          onPlaying={() => {
            setIsBuffering(false);
            setIsPlaying(true);
          }}
          onWaiting={() => setIsBuffering(true)}
          onPause={() => setIsPlaying(false)}
          onClick={togglePlay}
          className="w-full h-full object-contain cursor-pointer"
        />

        {isBuffering && !errorMessage && (
          <div className="absolute inset-0 bg-black/55 flex flex-col items-center justify-center space-y-2 pointer-events-none">
            <RefreshCw size={26} className="text-[#38BDF8] animate-spin" />
            <span className="text-xs font-bold text-zinc-200">
              Chargement du flux en direct...
            </span>
          </div>
        )}

        {errorMessage && (
          <div className="absolute inset-0 bg-zinc-950/92 p-5 flex flex-col items-center justify-center text-center space-y-3">
            <AlertTriangle size={28} className="text-amber-400" />
            <p className="text-xs font-semibold text-zinc-200 max-w-sm leading-relaxed">
              {errorMessage}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setErrorMessage(null);
                  setReloadNonce((n) => n + 1);
                }}
                className="min-h-[44px] px-4 rounded-xl bg-[#0284C7] text-white text-xs font-bold inline-flex items-center space-x-1.5 whitespace-nowrap"
              >
                <RefreshCw size={14} />
                <span>Réessayer</span>
              </button>
              {!isDirectVideoFile && !useCorsProxy && (
                <button
                  type="button"
                  onClick={() => {
                    setErrorMessage(null);
                    setUseCorsProxy(true);
                  }}
                  className="min-h-[44px] px-4 rounded-xl bg-zinc-800 border border-zinc-700 text-[#7DD3FC] text-xs font-bold inline-flex items-center space-x-1.5 whitespace-nowrap"
                >
                  <Globe size={14} />
                  <span>Activer Relais CORS</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Controls Bar */}
      <div className="px-3 py-2 bg-[#121216] border-t border-zinc-800/90 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center space-x-1.5">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? 'Pause' : 'Lecture'}
            className="min-h-[40px] min-w-[40px] rounded-xl bg-zinc-900 border border-zinc-700 text-white hover:border-[#38BDF8] flex items-center justify-center transition-colors"
          >
            {isPlaying ? <Pause size={15} /> : <Play size={15} />}
          </button>

          <button
            type="button"
            onClick={toggleMute}
            aria-label={isMuted ? 'Activer le son' : 'Couper le son'}
            className="min-h-[40px] min-w-[40px] rounded-xl bg-zinc-900 border border-zinc-700 text-white hover:border-[#38BDF8] flex items-center justify-center transition-colors"
          >
            {isMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>

          <button
            type="button"
            onClick={jumpToLiveEdge}
            className="min-h-[40px] px-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-[11px] font-black inline-flex items-center space-x-1 whitespace-nowrap"
          >
            <Radio size={12} />
            <span>Direct</span>
          </button>
        </div>

        <div className="flex items-center space-x-1.5">
          {qualities.length > 0 && (
            <select
              aria-label="Qualité vidéo"
              value={selectedQuality}
              onChange={(e) => handleQualityChange(Number(e.target.value))}
              className="min-h-[40px] px-2 rounded-xl bg-zinc-900 border border-zinc-700 text-[11px] font-bold text-zinc-200 outline-none focus:border-[#38BDF8]"
            >
              <option value={-1}>Qualité Auto</option>
              {qualities.map((q) => (
                <option key={q.index} value={q.index}>
                  {q.label}
                </option>
              ))}
            </select>
          )}

          {audioTracks.length > 1 && (
            <select
              aria-label="Piste audio"
              value={selectedAudioTrack}
              onChange={(e) => handleAudioChange(Number(e.target.value))}
              className="min-h-[40px] px-2 rounded-xl bg-zinc-900 border border-zinc-700 text-[11px] font-bold text-zinc-200 outline-none focus:border-[#38BDF8]"
            >
              {audioTracks.map((tr) => (
                <option key={tr.id} value={tr.id}>
                  {tr.label}
                </option>
              ))}
            </select>
          )}

          {typeof document !== 'undefined' && document.pictureInPictureEnabled && (
            <button
              type="button"
              onClick={() => void togglePictureInPicture()}
              aria-label="Mode mini-lecteur"
              className="min-h-[40px] min-w-[40px] rounded-xl bg-zinc-900 border border-zinc-700 text-zinc-300 hover:text-white flex items-center justify-center"
            >
              <PictureInPicture2 size={15} />
            </button>
          )}

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label={isFullscreen ? 'Quitter plein écran' : 'Plein écran'}
            className="min-h-[40px] min-w-[40px] rounded-xl bg-zinc-900 border border-zinc-700 text-zinc-300 hover:text-white flex items-center justify-center"
          >
            {isFullscreen ? <Minimize size={15} /> : <Maximize size={15} />}
          </button>
        </div>
      </div>
    </div>
  );
}
