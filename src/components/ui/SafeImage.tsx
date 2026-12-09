import { useEffect, useState } from 'react';
import { Utensils } from 'lucide-react';

interface SafeImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export function SafeImage({ src, alt, className = '', fallbackLabel }: SafeImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#F5F5F5] text-[#777777] border border-[#E5E5E5] select-none ${className}`}
        role="img"
        aria-label={alt}
      >
        <Utensils className="w-6 h-6 text-[#777777] mb-1.5" strokeWidth={1.5} />
        <span className="text-xs font-medium text-[#777777] px-3 text-center line-clamp-1">
          {fallbackLabel || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
