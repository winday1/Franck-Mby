import React, { useState, useEffect } from 'react';
import { Trophy } from 'lucide-react';
import { getLeagueLogoAsync } from '../utils/logo';
import { getSportEmoji } from '../types';

interface LeagueLogoProps {
  leagueName: string;
  sport?: string;
  size?: string; // e.g. "w-6 h-6"
  className?: string;
}

export function LeagueLogo({ leagueName, sport, size = 'w-6 h-6', className = '' }: LeagueLogoProps) {
  const [logoUrl, setLogoUrl] = useState<string>('');
  const [error, setError] = useState<boolean>(false);
  const [triedApiFallback, setTriedApiFallback] = useState<boolean>(false);

  useEffect(() => {
    let isMounted = true;
    setLogoUrl('');
    setError(false);
    setTriedApiFallback(false);

    if (!leagueName || leagueName.trim().toLowerCase() === 'compétition') {
      return;
    }

    getLeagueLogoAsync(leagueName, { sport })
      .then((url) => {
        if (isMounted && url) {
          setLogoUrl(url);
        } else if (isMounted) {
          setError(true);
        }
      })
      .catch(() => {
        if (isMounted) setError(true);
      });

    return () => {
      isMounted = false;
    };
  }, [leagueName, sport]);

  const handleImageError = () => {
    if (!triedApiFallback) {
      setTriedApiFallback(true);
      getLeagueLogoAsync(leagueName, { sport, skipPrimaryMap: true })
        .then((fallbackUrl) => {
          if (fallbackUrl && fallbackUrl !== logoUrl) {
            setLogoUrl(fallbackUrl);
          } else {
            setError(true);
          }
        })
        .catch(() => setError(true));
    } else {
      setError(true);
    }
  };

  if (error || !logoUrl) {
    return (
      <div
        title={leagueName || 'Compétition'}
        className={`${size} rounded-lg bg-zinc-900/95 border border-zinc-700/80 flex items-center justify-center flex-shrink-0 text-[11px] shadow ${className}`}
      >
        {sport ? <span>{getSportEmoji(sport)}</span> : <Trophy size={14} className="text-[#FF7A00]" />}
      </div>
    );
  }

  return (
    <div
      title={leagueName}
      className={`${size} rounded-lg bg-white/95 border border-white/80 flex items-center justify-center p-0.5 flex-shrink-0 overflow-hidden shadow-md ${className}`}
    >
      <img
        src={logoUrl}
        alt={leagueName}
        referrerPolicy="no-referrer"
        className="w-full h-full object-contain"
        onError={handleImageError}
      />
    </div>
  );
}
