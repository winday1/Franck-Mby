import React, { useState } from 'react';
import { TeamLogo } from './TeamLogo';

export function TikTokVerifiedBadge({
  size = 15,
  className = '',
  title = 'Compte officiel vérifié',
}: {
  size?: number;
  className?: string;
  title?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`inline-block shrink-0 ${className}`}
      aria-label={title}
      role="img"
    >
      <title>{title}</title>
      {/* TikTok-style vivid sky-blue 8-point verified burst */}
      <path
        d="M12 1.75L14.52 3.38L17.48 3.02L18.67 5.75L21.38 6.98L20.98 9.93L22.58 12.48L20.98 15.03L21.38 17.98L18.67 19.21L17.48 21.94L14.52 21.58L12 23.21L9.48 21.58L6.52 21.94L5.33 19.21L2.62 17.98L3.02 15.03L1.42 12.48L3.02 9.93L2.62 6.98L5.33 5.75L6.52 3.02L9.48 3.38L12 1.75Z"
        fill="#20D5EC"
      />
      <path
        d="M8.6 12.4L10.85 14.65L15.65 9.65"
        stroke="#FFFFFF"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'WS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

export function InstagramRingAvatar({
  src,
  alt,
  sizeClass = 'w-14 h-14',
  ringClass = 'p-[2.5px]',
  verified = true,
  badgeSize = 15,
  isClub = false,
  teamLogoFallback,
}: {
  src?: string;
  alt: string;
  sizeClass?: string;
  ringClass?: string;
  verified?: boolean;
  badgeSize?: number;
  isClub?: boolean;
  teamLogoFallback?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const showImg = Boolean(src && !imgFailed);

  return (
    <div className={`relative inline-flex shrink-0 ${sizeClass}`}>
      {/* Instagram-style violet/purple gradient ring */}
      <div
        className={`w-full h-full rounded-full bg-gradient-to-tr from-[#6D28D9] via-[#9333EA] to-[#D946EF] ${ringClass} shadow-sm`}
      >
        <div className="w-full h-full rounded-full bg-white p-[2px]">
          <div className="w-full h-full rounded-full overflow-hidden bg-slate-100 flex items-center justify-center">
            {showImg ? (
              <img
                src={src}
                alt={alt}
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className={`w-full h-full ${
                  isClub ? 'object-contain p-1 bg-white' : 'object-cover object-top'
                }`}
              />
            ) : isClub && teamLogoFallback ? (
              <TeamLogo teamName={teamLogoFallback} size="w-full h-full" />
            ) : (
              <span className="text-xs font-black text-purple-700 select-none">
                {getInitials(alt)}
              </span>
            )}
          </div>
        </div>
      </div>

      {verified && (
        <span className="absolute -bottom-0.5 -right-0.5 rounded-full bg-white p-[1px] shadow-sm leading-none flex items-center justify-center">
          <TikTokVerifiedBadge size={badgeSize} />
        </span>
      )}
    </div>
  );
}
