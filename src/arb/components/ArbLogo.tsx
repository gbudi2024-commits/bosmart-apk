import React from 'react';
import gmfLogo from '../assets/gmf-logo.png';

interface ArbLogoProps {
  className?: string;
}

export const ArbLogo: React.FC<ArbLogoProps> = ({ className = 'w-10 h-10' }) => {
  return (
    <div
      className={`${className} rounded-xl bg-white p-1 border border-slate-200/80 shadow-xs flex items-center justify-center overflow-hidden`}
    >
      <img
        src={gmfLogo}
        alt="Logo ARB & RKAS PBD"
        className="w-full h-full object-contain select-none"
        draggable={false}
      />
    </div>
  );
};
