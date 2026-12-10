import { useState } from 'react';
import { PackageSearch } from 'lucide-react';

interface ItemImageProps {
  src?: string;
  alt: string;
  category: string;
  className?: string;
}

export function ItemImage({ src, alt, category, className = 'w-full h-48' }: ItemImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`${className} bg-slate-100 border-b border-slate-200 flex flex-col items-center justify-center gap-2 text-slate-500 p-4`}
        aria-label={alt}
      >
        <PackageSearch className="w-7 h-7 text-slate-400" />
        <span className="text-xs font-medium text-slate-500 text-center">{category}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} object-cover bg-slate-100`}
    />
  );
}
