import { useState } from 'react';
import { Package } from 'lucide-react';

interface SafeImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTone?: string;
}

export function SafeImage({ src, alt, className = '', fallbackTone = '#E9ECE9' }: SafeImageProps) {
  const [errored, setErrored] = useState(false);

  if (errored) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 text-[#4B5563] ${className}`}
        style={{ backgroundColor: fallbackTone }}
        role="img"
        aria-label={alt}
      >
        <Package className="h-6 w-6 stroke-[1.5]" />
        <span className="max-w-[80%] text-center text-xs font-medium leading-snug">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setErrored(true)}
      className={className}
    />
  );
}
