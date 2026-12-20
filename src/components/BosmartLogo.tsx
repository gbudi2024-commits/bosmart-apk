import React, { useState } from 'react';
import bosmartLogoImg from '../assets/bosmart-logo.png';

interface BosmartLogoProps {
  className?: string;
}

const REMOTE_LOGO_URL = 'https://lh3.googleusercontent.com/d/1CECWGFH5t1mU8iu-m5uhWkJ8YG7nNfpO';

export const BosmartLogo: React.FC<BosmartLogoProps> = ({ className = 'w-10 h-10' }) => {
  const [stage, setStage] = useState<'local' | 'remote' | 'svg'>('local');

  if (stage !== 'svg') {
    const src = stage === 'local' ? bosmartLogoImg : REMOTE_LOGO_URL;
    return (
      <img
        src={src}
        alt="Logo BOSMART Give Me Five"
        referrerPolicy="no-referrer"
        onError={() => setStage((prev) => (prev === 'local' ? 'remote' : 'svg'))}
        className={`${className} object-contain rounded-lg`}
      />
    );
  }

  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Logo BOSMART"
    >
      <rect width="48" height="48" rx="12" fill="#4F46E5" />
      <path
        d="M14 14C14 12.8954 14.8954 12 16 12H27C30.866 12 34 15.134 34 19C34 21.1328 33.0462 23.0427 31.5425 24.3249C33.619 25.5651 35 27.8358 35 30.4C35 34.0451 32.0451 37 28.4 37H16C14.8954 37 14 36.1046 14 35V14Z"
        fill="white"
        fillOpacity="0.16"
      />
      <path
        d="M17 16H26.2C28.5748 16 30.5 17.9252 30.5 20.3C30.5 22.6748 28.5748 24.6 26.2 24.6H17V16Z"
        stroke="white"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path
        d="M17 24.6H27.4C29.9405 24.6 32 26.6595 32 29.2C32 31.7405 29.9405 33.8 27.4 33.8H17V24.6Z"
        stroke="white"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path
        d="M21 20.3H25.5M21 29.2H26.5"
        stroke="#A5B4FC"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
};
