import { useEffect, useRef, useState, type RefObject } from 'react';
import { useTranslate } from '../i18n';

const ns = 'http://www.w3.org/2000/svg';

// Compose the full diagram at intrinsic resolution, independent of panning and screen zoom.
function snapshot(canvas: HTMLElement) {
  const output = document.createElementNS(ns, 'svg');
  let width = 560;
  let y = 16;
  const backdrop = document.createElementNS(ns, 'rect');
  backdrop.setAttribute('width', '100%');
  backdrop.setAttribute('height', '100%');
  backdrop.setAttribute('fill', '#fff');
  output.append(backdrop);
  const text = (line: string) => {
    const label = document.createElementNS(ns, 'text');
    label.setAttribute('x', '16');
    label.setAttribute('y', String(y + 17));
    label.setAttribute('font-family', 'monospace');
    label.setAttribute('font-size', '14');
    label.textContent = line;
    width = Math.max(width, line.length * 15 + 32);
    output.append(label);
    y += 24;
  };
  for (const svg of canvas.querySelectorAll('svg')) {
    const box = svg.viewBox.baseVal;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.querySelectorAll('animate, [data-ghost]').forEach(el => el.remove());
    clone.removeAttribute('style');
    clone.setAttribute('x', '16');
    clone.setAttribute('y', String(y));
    clone.setAttribute('width', String(box.width));
    clone.setAttribute('height', String(box.height));
    clone.querySelectorAll<SVGElement>('*').forEach(el => {
      el.style.removeProperty('transition');
      if (el.style.transform) {
        el.setAttribute('transform', el.style.transform.replaceAll('px', ''));
        el.style.removeProperty('transform');
      }
      for (const attr of ['stroke','fill']) {
        const value = el.getAttribute(attr);
        if (value?.startsWith('var(')) el.setAttribute(attr, value.includes('accent') ? '#225efc' : '#455568');
      }
    });
    output.append(clone);
    width = Math.max(width, box.width + 32);
    y += box.height + 12;
  }
  canvas.querySelectorAll('caption,tr,.path-detail,.graph-detail-note').forEach(row => {
    text(row instanceof HTMLTableRowElement ? Array.from(row.cells, cell => cell.innerText).join('    ') : row.textContent ?? '');
  });
  canvas.parentElement?.querySelectorAll('.aux-wrap').forEach(row => text(Array.from(row.querySelectorAll('.aux-label,.aux-cell'), el => el.textContent).join('   ')));
  const height = y + 12;
  output.setAttribute('width', String(width));
  output.setAttribute('height', String(height));
  output.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
  return { width, height, blob: new Blob([new XMLSerializer().serializeToString(output)], { type: 'image/svg+xml;charset=utf-8' }) };
}

async function download(canvas: HTMLElement, format: 'png' | 'svg') {
  const { width, height, blob } = snapshot(canvas);
  const source = URL.createObjectURL(blob);
  let url = source;
  try {
    if (format === 'png') {
      const img = new Image();
      img.src = source;
      await img.decode();
      const buffer = document.createElement('canvas');
      const ratio = Math.min(2, 8192 / Math.max(width, height));
      buffer.width = width * ratio;
      buffer.height = height * ratio;
      buffer.getContext('2d')!.drawImage(img, 0, 0, buffer.width, buffer.height);
      const png = await new Promise<Blob | null>(resolve => buffer.toBlob(resolve));
      if (!png) throw new Error();
      url = URL.createObjectURL(png);
    }
    const link = document.createElement('a');
    link.download = 'DS-Visual.' + format;
    link.href = url;
    link.click();
  } finally {
    setTimeout(() => { URL.revokeObjectURL(url); URL.revokeObjectURL(source); }, 5000);
  }
}

export function CanvasExport({ canvas }: { canvas: RefObject<HTMLDivElement> }) {
  const t = useTranslate();
  const [error, setError] = useState(false);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    function dismiss(e: PointerEvent) {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open]);
  return <div className="export-actions" ref={root}
    onBlur={e => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
    onKeyDown={e => {
      if (e.key === 'Escape' && open) {
        e.preventDefault();
        setOpen(false);
        trigger.current?.focus();
      }
    }}>
    <button ref={trigger} className="tool-icon" type="button" title={t('导出画布')} aria-label={t('导出画布')}
      aria-expanded={open} onClick={() => { setError(false); setOpen(!open); }}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>
      </svg>
    </button>
    {open && <div className="export-options">
    {(['svg','png'] as const).map(format => <button key={format} type="button"
      title={t('导出画布') + ' ' + format.toUpperCase()}
      onClick={() => {
        setOpen(false);
        trigger.current?.focus();
        setError(false);
        if (canvas.current) void download(canvas.current, format).catch(() => setError(true));
      }}>{format.toUpperCase()}</button>)}
    </div>}
    {error && <span className="error" role="alert">{t('图片导出失败')}</span>}
  </div>;
}
