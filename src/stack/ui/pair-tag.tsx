import { forwardRef } from 'react';
import type { TagAnchor } from '../render/scene';

export const PairTag = forwardRef<HTMLDivElement>(function PairTag(_, ref) {
  return (
    <div ref={ref} className="pointer-events-none invisible absolute left-0 top-0 will-change-transform" aria-live="polite">
      <div className="relative -translate-x-1/2 -translate-y-[calc(100%+22px)]">
        <div data-pill className="stack-font stack-surface relative flex h-[54px] min-w-[94px] items-center justify-center rounded-[18px] bg-white px-4 transition-colors duration-150">
          <svg className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
            <rect x="2.5" y="2.5" width="calc(100% - 5px)" height="calc(100% - 5px)" rx="16" fill="none" stroke="#eef1ff" strokeWidth="4" />
            <rect data-fuse x="2.5" y="2.5" width="calc(100% - 5px)" height="calc(100% - 5px)" rx="16" fill="none" stroke="#ff3d9e" strokeWidth="4" strokeLinecap="round" pathLength={100} strokeDasharray="100 100" />
          </svg>
          <span data-text className="relative text-[30px] font-black tracking-[0.04em] text-[#18205b]" />
        </div>
        <div className="absolute left-1/2 top-full -mt-[1px] h-0 w-0 -translate-x-1/2 border-x-[8px] border-t-[9px] border-x-transparent border-t-white" />
      </div>
    </div>
  );
});

type TagParts = { text: HTMLElement; pill: HTMLElement; fuse: SVGRectElement };

const partsCache = new WeakMap<HTMLDivElement, TagParts>();

function partsOf(el: HTMLDivElement) {
  let parts = partsCache.get(el);
  if (!parts) {
    parts = {
      text: el.querySelector<HTMLElement>('[data-text]')!,
      pill: el.querySelector<HTMLElement>('[data-pill]')!,
      fuse: el.querySelector<SVGRectElement>('[data-fuse]')!,
    };
    partsCache.set(el, parts);
  }
  return parts;
}

export function updatePairTag(el: HTMLDivElement | null, anchor: TagAnchor, label: (caseKey: string) => string) {
  if (!el) return;
  if (!anchor) {
    el.style.visibility = 'hidden';
    return;
  }
  el.style.visibility = 'visible';
  const { text, pill, fuse } = partsOf(el);
  const shake = anchor.wrongAge < 0.4 ? Math.sin(anchor.wrongAge * 70) * 7 * (1 - anchor.wrongAge / 0.4) : 0;
  el.style.opacity = anchor.ghost ? '0.92' : '1';
  el.style.transform = `translate3d(${anchor.x + shake}px, ${anchor.y}px, 0)`;
  const shown = label(anchor.caseKey);
  if (text.textContent !== shown) text.textContent = shown;
  const wrong = anchor.wrongAge < 0.6;
  pill.style.backgroundColor = wrong ? '#ff3d9e' : '#ffffff';
  text.style.color = wrong ? '#ffffff' : '#18205b';
  fuse.style.strokeDashoffset = `${100 - anchor.fuse * 100}`;
  fuse.style.stroke = anchor.ghost ? '#2fdc7a' : anchor.fuse < 0.25 ? '#ff9f1a' : '#ff3d9e';
  fuse.style.opacity = anchor.fuse > 0 ? '1' : '0';
}
