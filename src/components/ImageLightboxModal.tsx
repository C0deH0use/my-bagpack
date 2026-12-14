import { useEffect } from 'react';
import type { PackingItem, Person } from '../types';
import { SVG_DRAWINGS } from '../data/svgDrawings';
import { getItemImageUrl } from '../lib/imageUrl';
import { IconClose } from './icons';

interface ImageLightboxModalProps {
  item: PackingItem | null;
  owner: Person | null;
  onClose: () => void;
}

/**
 * Powiększony podgląd grafiki przedmiotu (3/4 ekranu) po kliknięciu w miniaturę na liście.
 */
export function ImageLightboxModal({ item, owner, onClose }: ImageLightboxModalProps) {
  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [item, onClose]);

  if (!item) return null;

  const svg = item.svgKey ? SVG_DRAWINGS[item.svgKey] : undefined;
  const imageStyle = !item.aiImage && owner?.svgFilter ? { filter: owner.svgFilter } : undefined;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center no-print"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Podgląd grafiki: ${item.name}`}
    >
      <div
        className="w-[75vw] h-[75vh] bg-white rounded-3xl shadow-2xl border border-slate-200 p-4 sm:p-6 flex flex-col gap-3 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {owner && (
              <span
                className={`text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-lg border shrink-0 ${owner.color}`}
              >
                {owner.icon} {owner.name}
              </span>
            )}
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-800 truncate">
              {item.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            title="Zamknij podgląd (Esc)"
            aria-label="Zamknij podgląd"
            className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition shrink-0 cursor-pointer"
          >
            <IconClose className="w-4 h-4" />
          </button>
        </div>

        <div
          className="flex-1 min-h-0 bg-slate-50/70 border border-slate-100 rounded-2xl p-4 sm:p-6 flex items-center justify-center overflow-hidden"
          style={imageStyle}
        >
          {item.aiImage ? (
            <img
              src={getItemImageUrl(item.aiImage)}
              alt={item.name}
              draggable={false}
              className="w-full h-full object-contain rounded-xl select-none"
            />
          ) : svg ? (
            <div
              className="w-full h-full max-w-[min(58vw,58vh)] max-h-[min(58vw,58vh)] flex items-center justify-center"
              dangerouslySetInnerHTML={{ __html: svg }}
            />
          ) : (
            <div className="text-[min(28vw,28vh)] leading-none select-none">
              {item.emoji || '📦'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
