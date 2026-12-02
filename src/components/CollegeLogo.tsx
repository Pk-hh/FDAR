import React, { useEffect, useState } from 'react';

export const DEFAULT_COLLEGE_LOGO = '/logo.png';

interface CollegeLogoProps {
  src?: string | null;
  alt?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  variant?: 'badge' | 'bare' | 'circle';
  className?: string;
  imgClassName?: string;
}

const SIZE_CLASSES: Record<NonNullable<CollegeLogoProps['size']>, string> = {
  xs: 'w-5 h-5',
  sm: 'w-8 h-8',
  md: 'w-10 h-10',
  lg: 'w-14 h-14',
  xl: 'w-20 h-20',
};

export const CollegeLogo: React.FC<CollegeLogoProps> = ({
  src,
  alt = 'GIITS Official Crest',
  size = 'md',
  variant = 'badge',
  className = '',
  imgClassName = '',
}) => {
  const resolvedSrc = src && src.trim().length > 0 ? src.trim() : DEFAULT_COLLEGE_LOGO;
  const [currentSrc, setCurrentSrc] = useState<string>(resolvedSrc);
  const [fallbackToSvg, setFallbackToSvg] = useState(false);

  useEffect(() => {
    setCurrentSrc(resolvedSrc);
    setFallbackToSvg(false);
  }, [resolvedSrc]);

  const handleError = () => {
    if (currentSrc !== DEFAULT_COLLEGE_LOGO) {
      setCurrentSrc(DEFAULT_COLLEGE_LOGO);
    } else {
      setFallbackToSvg(true);
    }
  };

  const wrapperStyle =
    variant === 'badge'
      ? 'bg-white rounded-xl p-1 shadow-sm ring-1 ring-slate-200/80'
      : variant === 'circle'
      ? 'bg-white rounded-full p-1 shadow-sm ring-1 ring-slate-200/80'
      : '';

  return (
    <div
      className={`inline-flex items-center justify-center shrink-0 overflow-hidden select-none ${SIZE_CLASSES[size]} ${wrapperStyle} ${className}`}
    >
      {fallbackToSvg ? (
        <svg viewBox="0 0 100 100" className="w-full h-full" aria-label={alt}>
          <rect width="100" height="100" rx="20" fill="#0F172A" />
          <circle cx="50" cy="50" r="38" stroke="#2563EB" strokeWidth="4" fill="none" />
          <path d="M50 24 L76 38 L50 52 L24 38 Z" fill="#2563EB" />
          <path
            d="M35 48 L35 65 C35 72 65 72 65 65 L65 48"
            stroke="#FFFFFF"
            strokeWidth="4"
            strokeLinecap="round"
            fill="none"
          />
          <path d="M72 45 L72 62" stroke="#F59E0B" strokeWidth="3" strokeLinecap="round" />
          <circle cx="72" cy="65" r="2.5" fill="#F59E0B" />
        </svg>
      ) : (
        <img
          src={currentSrc}
          alt={alt}
          onError={handleError}
          loading="eager"
          decoding="async"
          className={`w-full h-full object-contain ${imgClassName}`}
        />
      )}
    </div>
  );
};
