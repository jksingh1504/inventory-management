import { useEffect, useState } from 'react';
import { Package } from 'lucide-react';
import { getProductImage } from '../lib/db';

interface ProductImageViewProps {
  imageId: string | null;
  alt: string;
  variant?: 'thumb' | 'main';
  className?: string;
}

export function ProductImageView({
  imageId,
  alt,
  variant = 'thumb',
  className = '',
}: ProductImageViewProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;
    setFailed(false);

    if (!imageId) {
      setObjectUrl(null);
      return;
    }

    getProductImage(imageId)
      .then((rec) => {
        if (!active || !rec) {
          if (active) setObjectUrl(null);
          return;
        }
        const blob = variant === 'thumb' ? rec.thumbnailBlob : rec.mainBlob;
        createdUrl = URL.createObjectURL(blob);
        setObjectUrl(createdUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [imageId, variant]);

  if (!imageId || !objectUrl || failed) {
    return (
      <div
        className={`flex items-center justify-center bg-[#F2F4F7] dark:bg-[#1F2630] text-[#6B7280] dark:text-[#9CA3AF] shrink-0 ${className}`}
        aria-hidden="true"
      >
        <Package className={variant === 'main' ? 'w-10 h-10 stroke-[1.5]' : 'w-5 h-5 stroke-[1.6]'} />
      </div>
    );
  }

  return (
    <img
      src={objectUrl}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover bg-[#F2F4F7] dark:bg-[#1F2630] shrink-0 ${className}`}
    />
  );
}
