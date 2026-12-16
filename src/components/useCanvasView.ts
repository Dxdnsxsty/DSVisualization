import { useCallback, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';

export function useCanvasView(enabled: boolean, fullscreen: boolean) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const drag = useRef<{ id: number; x: number; y: number }>();
  const offset = useRef({ x: 0, y: 0 });
  const change = useCallback((delta: number) => {
    setZoom(z => Math.min(3, Math.max(.5, z + delta)));
  }, []);
  const reset = useCallback(() => {
    setZoom(1);
    canvasRef.current?.scrollTo(0, 0);
    offset.current = { x: 0, y: 0 };
    viewportRef.current?.style.removeProperty('--pan');
  }, []);
  useLayoutEffect(reset, [fullscreen, reset]);
  useLayoutEffect(() => {
    const view = viewportRef.current;
    if (!enabled || !view) return;
    const wheel = (event: WheelEvent) => {
      if (!event.shiftKey || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      change((event.deltaY || event.deltaX) < 0 ? .25 : -.25);
    };
    view.addEventListener('wheel', wheel, { passive: false });
    return () => view.removeEventListener('wheel', wheel);
  }, [change, enabled]);

  const pan = useCallback((dx: number, dy: number) => {
    const view = viewportRef.current!;
    const canvas = canvasRef.current!;
    if (!fullscreen) {
      canvas.scrollBy(-dx, -dy);
      return;
    }
    const clamp = (n: number, size: number) => {
      const limit = size * Math.max(0, zoom - 1) / 2;
      return Math.max(-limit, Math.min(limit, n));
    };
    const x = clamp(offset.current.x + dx, view.clientWidth);
    const y = clamp(offset.current.y + dy, view.clientHeight);
    offset.current = { x, y };
    view.style.setProperty('--pan', `${x}px ${y}px`);
  }, [fullscreen, zoom]);
  const lastZoom = useRef(1);
  useLayoutEffect(() => {
    const canvas = canvasRef.current!;
    const ratio = zoom / lastZoom.current;
    lastZoom.current = zoom;
    if (fullscreen) pan(0, 0);
    else if (zoom <= 1) canvas.scrollTo(0, 0);
    else canvas.scrollBy((canvas.scrollLeft + canvas.clientWidth / 2) * (ratio - 1),
      (canvas.scrollTop + canvas.clientHeight / 2) * (ratio - 1));
  }, [fullscreen, zoom, pan]);
  const interactive = (target: EventTarget) => (target as Element).closest('button,[role="button"],input,select,a,table');
  const handlers = enabled ? {
    onDoubleClick(e: React.MouseEvent) { if (!interactive(e.target)) reset(); },
    onPointerDown(e: PointerEvent<HTMLDivElement>) {
      if (!e.isPrimary || e.button !== 0 || interactive(e.target) || (fullscreen && zoom <= 1)) return;
      if (!fullscreen && (e.pointerType === 'touch' || !canvasRef.current?.contains(e.target as Node))) return;
      const canvas = canvasRef.current!;
      if (!fullscreen && canvas.scrollWidth <= canvas.clientWidth && canvas.scrollHeight <= canvas.clientHeight) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    },
    onPointerMove(e: PointerEvent<HTMLDivElement>) {
      const start = drag.current;
      if (!start || start.id !== e.pointerId || !e.buttons) return;
      pan(e.clientX - start.x, e.clientY - start.y);
      start.x = e.clientX;
      start.y = e.clientY;
    },
    onLostPointerCapture() { drag.current = undefined; },
  } : {};
  return { viewportRef, canvasRef, handlers, zoom, change, reset };
}
