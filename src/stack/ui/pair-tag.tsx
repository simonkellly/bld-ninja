import { forwardRef } from 'react';
import type { TagAnchor } from '../render/scene';

/**
 * The pair to do, floating above the waiting block as real text so it stays
 * crisp and upright whatever the camera does. A ring around the tag burns
 * down with the block's fuse. Positioned every frame by `updatePairTag`,
 * outside React, so it moves with the scene without re-rendering.
 */
export const PairTag = forwardRef<HTMLDivElement>(function PairTag(_, ref) {
  return (
    <div ref={ref} className="pointer-events-none absolute left-0 top-0 opacity-0 will-change-transform" aria-live="polite">
      <div data-body className="relative -translate-x-1/2 -translate-y-[calc(100%+22px)]">
        <div data-pill className="stack-font relative flex h-[54px] min-w-[92px] items-center justify-center rounded-[18px] bg-white px-4 shadow-[0_5px_0_rgba(43,27,107,0.3),0_12px_26px_rgba(43,27,107,0.25)] transition-colors duration-150">
          <svg className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
            <rect data-track x="2.5" y="2.5" width="calc(100% - 5px)" height="calc(100% - 5px)" rx="16" fill="none" stroke="#efeaff" strokeWidth="5" />
            <rect data-fuse x="2.5" y="2.5" width="calc(100% - 5px)" height="calc(100% - 5px)" rx="16" fill="none" stroke="#ff4f9a" strokeWidth="5" strokeLinecap="round" pathLength={100} strokeDasharray="100 100" />
          </svg>
          <span data-text className="relative text-[30px] font-black tracking-[0.04em] text-[#2b1b6b]" />
        </div>
        <div className="absolute left-1/2 top-full -mt-[1px] h-0 w-0 -translate-x-1/2 border-x-[8px] border-t-[9px] border-x-transparent border-t-white" />
      </div>
    </div>
  );
});

export function updatePairTag(el: HTMLDivElement | null, anchor: TagAnchor) {
  if (!el) return;
  if (!anchor) {
    el.style.opacity = '0';
    return;
  }
  const shake = anchor.wrongAge < 0.4 ? Math.sin(anchor.wrongAge * 70) * 7 * (1 - anchor.wrongAge / 0.4) : 0;
  el.style.opacity = anchor.ghost ? '0.92' : '1';
  el.style.transform = `translate3d(${anchor.x + shake}px, ${anchor.y}px, 0)`;
  const text = el.querySelector<HTMLElement>('[data-text]')!;
  if (text.textContent !== anchor.text) text.textContent = anchor.text;
  const pill = el.querySelector<HTMLElement>('[data-pill]')!;
  const wrong = anchor.wrongAge < 0.6;
  pill.style.backgroundColor = wrong ? '#ff3d6e' : '#ffffff';
  text.style.color = wrong ? '#ffffff' : '#2b1b6b';
  const fuse = el.querySelector<SVGRectElement>('[data-fuse]')!;
  fuse.style.strokeDashoffset = `${100 - anchor.fuse * 100}`;
  fuse.style.stroke = anchor.ghost ? '#2fdc7a' : anchor.fuse < 0.25 ? '#ffa41b' : '#ff4f9a';
  fuse.style.opacity = anchor.fuse > 0 ? '1' : '0';
}
