import React, { useState, useEffect } from 'react';
import { getTeamLogoAsync, getInitials } from '../utils/logo';

interface TeamLogoProps {
  teamName: string;
  size?: string; // e.g. "w-8 h-8"
}

export function TeamLogo({ teamName, size = 'w-9 h-9' }: TeamLogoProps) {
  const [logoUrl, setLogoUrl] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<boolean>(false);

  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    setError(false);

    getTeamLogoAsync(teamName)
      .then((url) => {
        if (isMounted) {
          if (url) {
            setLogoUrl(url);
          } else {
            setError(true);
          }
          setLoading(false);
        }
      })
      .catch(() => {
        if (isMounted) {
          setError(true);
          setLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [teamName]);

  if (loading || error || !logoUrl) {
    return (
      <div
        className={`${size} rounded-full bg-gradient-to-tr from-[#FF2D00] to-[#FF7A00] flex items-center justify-center text-white font-black text-[10px] shadow-md flex-shrink-0`}
      >
        {getInitials(teamName)}
      </div>
    );
  }

  return (
    <div className={`${size} rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center p-1 flex-shrink-0 overflow-hidden shadow`}>
      <img
        src={logoUrl}
        alt={teamName}
        className="w-full h-full object-contain"
        onError={() => setError(true)}
      />
    </div>
  );
}
