import React from 'react';
import customLogo from '/assets/aistudio/IMG-20261207-WA5430_60da9abd.jpg';

interface CustomLogoProps {
  className?: string;
  imgClassName?: string;
  width?: string | number;
  height?: string | number;
}

export function CustomLogo({
  className = '',
  imgClassName = 'object-contain',
  width = 'auto',
  height = '36px',
}: CustomLogoProps) {
  return (
    <div
      className={`inline-flex items-center justify-center overflow-hidden ${className}`}
      style={{ width, height }}
    >
      <img
        src={customLogo}
        alt="WeScore Logo"
        referrerPolicy="no-referrer"
        className={`w-full h-full ${imgClassName}`}
      />
    </div>
  );
}
