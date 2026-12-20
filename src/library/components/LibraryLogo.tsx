import React from 'react';
import cendekiaLogo from '../assets/cendekia-logo.png';

interface LibraryLogoProps {
  className?: string;
}

export const LibraryLogo: React.FC<LibraryLogoProps> = ({
  className = 'w-10 h-10',
}) => {
  return (
    <div
      className={`${className} rounded-xl bg-white p-1 border border-slate-200/80 shadow-xs flex items-center justify-center overflow-hidden`}
    >
      <img
        src={cendekiaLogo}
        alt="Logo Cendekia Library"
        className="w-full h-full object-contain select-none"
        draggable={false}
      />
    </div>
  );
};

