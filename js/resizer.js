import { store, saveStore } from './common.js';

const COL_MIN = { side: 160, main: 360, exp: 240 };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
let stopResize = null;

export const RESIZER = side => `<div class="col-resizer" data-side="${side}" role="separator" aria-orientation="vertical" title="Kéo để đổi độ rộng (nhấp đúp để đặt lại)"></div>`;

export function stopActiveResize() {
  if (stopResize) stopResize();
}

export function applyCols(layout) {
  if (!layout) return;
  const hasExp = !layout.classList.contains('no-exp');
  const totalW = layout.getBoundingClientRect ? layout.getBoundingClientRect().width : 0;
  const handles = hasExp ? 24 : 12;
  let side = Number.isFinite(store.cols.side) ? store.cols.side : null;
  let exp = hasExp && Number.isFinite(store.cols.exp) ? store.cols.exp : null;
  if (totalW > 0) {
    const avail = totalW - handles - COL_MIN.main;
    if (hasExp) {
      const defSide = side ?? 248;
      const defExp = exp ?? Math.round(totalW * 0.36);
      if (side != null) side = Math.round(clamp(side, COL_MIN.side, Math.max(COL_MIN.side, avail - (exp != null ? COL_MIN.exp : Math.min(defExp, Math.max(COL_MIN.exp, avail - COL_MIN.side))))));
      if (exp != null) {
        const usedSide = side ?? Math.min(defSide, Math.max(COL_MIN.side, avail - COL_MIN.exp));
        exp = Math.round(clamp(exp, COL_MIN.exp, Math.max(COL_MIN.exp, avail - usedSide)));
      }
      if (side != null && exp != null && side + exp > avail) {
        exp = Math.max(COL_MIN.exp, Math.round(avail - side));
        if (side + exp > avail) side = Math.max(COL_MIN.side, Math.round(avail - exp));
      }
    } else if (side != null) {
      side = Math.round(clamp(side, COL_MIN.side, Math.max(COL_MIN.side, avail)));
    }
  }
  if (side != null) layout.style.setProperty('--side-w', side + 'px'); else layout.style.removeProperty('--side-w');
  if (exp != null) layout.style.setProperty('--exp-w', exp + 'px'); else layout.style.removeProperty('--exp-w');
}

export function bindResizers(layout) {
  if (!layout) return;
  applyCols(layout);
  layout.querySelectorAll('.col-resizer').forEach(bar => {
    const which = bar.dataset.side;
    bar.ondblclick = () => {
      if (which === 'left') delete store.cols.side; else delete store.cols.exp;
      saveStore();
      applyCols(layout);
    };
    bar.onpointerdown = e => {
      if (e.button && e.button !== 0) return;
      e.preventDefault();
      if (stopResize) stopResize();
      const hasExp = !layout.classList.contains('no-exp');
      const totalW = layout.getBoundingClientRect().width;
      const sideEl = layout.querySelector('.quiz-side');
      const expEl = layout.querySelector('.quiz-exp');
      const startX = e.clientX;
      const startSide = sideEl.getBoundingClientRect().width;
      const startExp = expEl ? expEl.getBoundingClientRect().width : 0;
      const handles = hasExp ? 24 : 12;
      bar.classList.add('dragging');
      document.body.classList.add('resizing');
      if (bar.setPointerCapture && e.pointerId != null) { try { bar.setPointerCapture(e.pointerId); } catch (_) {} }
      const onMove = ev => {
        const dx = ev.clientX - startX;
        if (which === 'left') {
          const maxSide = Math.max(COL_MIN.side, totalW - handles - COL_MIN.main - startExp);
          const next = Math.round(clamp(startSide + dx, COL_MIN.side, maxSide));
          store.cols.side = next;
          layout.style.setProperty('--side-w', next + 'px');
        } else {
          const maxExp = Math.max(COL_MIN.exp, totalW - handles - COL_MIN.main - startSide);
          const next = Math.round(clamp(startExp - dx, COL_MIN.exp, maxExp));
          store.cols.exp = next;
          layout.style.setProperty('--exp-w', next + 'px');
        }
      };
      const onUp = () => {
        stopResize = null;
        bar.classList.remove('dragging');
        document.body.classList.remove('resizing');
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        saveStore();
      };
      stopResize = onUp;
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    };
  });
}

if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('resize', () => applyCols(document.querySelector('.quiz-layout')));
}
