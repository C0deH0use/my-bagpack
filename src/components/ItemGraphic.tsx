import {
  getEmojiValue,
  getGraphicKind,
  resolveGraphicImageUrl,
} from '../domain/services/graphicService';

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
  const kind = getGraphicKind(src);

  if (kind === 'emoji') {
    return (
      <span className={`flex items-center justify-center leading-none ${emojiClassName}`}>
        {getEmojiValue(src)}
      </span>
    );
  }

  const resolvedUrl = resolveGraphicImageUrl(src);
  if (!resolvedUrl) {
    return (
      <span className={`flex items-center justify-center leading-none ${emojiClassName}`}>
        📦
      </span>
    );
  }

  return (
    <img
      src={resolvedUrl}
      alt={alt}
      draggable={false}
      style={kind === 'svg' && svgFilter ? { filter: svgFilter } : undefined}
      className={className}
    />
  );
}
