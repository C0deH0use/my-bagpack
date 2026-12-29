import { useEffect, useState } from 'react';
import {
  getEmojiValue,
  getGraphicKind,
  resolveGraphicImageUrl,
} from '../domain/services/graphicService';
import { IconImageOff } from './icons';

interface ItemGraphicProps {
  src: string;
  alt?: string;
  svgFilter?: string;
  className?: string;
  emojiClassName?: string;
}

/**
 * Ujednolicony komponent wyświetlający dowolny wariant graficzny:
 * obrazy z pliku (/items/...), lokalne base64 (local:...), wektory (svg:...) oraz emoji (emoji:...).
 */
export function ItemGraphic({
  src,
  alt = '',
  svgFilter,
  className = 'w-full h-full object-contain',
  emojiClassName = 'text-3xl select-none',
}: ItemGraphicProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  const kind = getGraphicKind(src);

  if (kind === 'emoji') {
    return (
      <span className={`flex items-center justify-center leading-none ${emojiClassName}`}>
        {getEmojiValue(src)}
      </span>
    );
  }

  const resolvedUrl = resolveGraphicImageUrl(src);
  if (!resolvedUrl || imgFailed) {
    return (
      <span
        className="w-full h-full flex items-center justify-center rounded-lg bg-slate-100/80 text-slate-400 select-none"
        title="Brak grafiki"
        role="img"
        aria-label={alt ? `${alt} — brak grafiki` : 'Brak grafiki'}
      >
        <IconImageOff className="w-1/2 h-1/2 max-w-6 max-h-6 min-w-3.5 min-h-3.5" />
      </span>
    );
  }

  return (
    <img
      src={resolvedUrl}
      alt={alt}
      draggable={false}
      onError={() => setImgFailed(true)}
      style={kind === 'svg' && svgFilter ? { filter: svgFilter } : undefined}
      className={className}
    />
  );
}
