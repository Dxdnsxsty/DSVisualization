import { useLayoutEffect, useRef, type RefObject } from 'react';
import type { Scene } from '../engine/types';

export function useStageMotion(canvas: RefObject<HTMLDivElement>, scene: Scene, step: number | undefined, speed: number) {
  const last = useRef<{ step: number; positions: Map<string, number>; values: string[]; links: Map<Element, string> }>();
  useLayoutEffect(() => {
    const root = canvas.current;
    if (!root || step === undefined) return;
    const prev = last.current;
    const seeking = root.closest('.workbench, .compare-pane')?.querySelector('.progress:active');
    const adjacent = prev && Math.abs(prev.step - step) === 1 && !seeking;
    const duration = adjacent && !matchMedia('(prefers-reduced-motion: reduce)').matches
      ? Math.min(340, 600 / speed) : 0;
    root.style.setProperty('--move-time', duration + 'ms');
    root.style.setProperty('--color-time', Math.min(200, duration) + 'ms');

    const positions = new Map<string, number>();
    const links = new Map<Element, string>();
    const values = scene.nodes.map(n => n.value);
    const animations: Animation[] = [];
    const cells = Array.from(root.querySelectorAll<SVGGElement>('[data-cell]'));
    // 有的排序移动元素，有的只改写槽位。只在两个值互换时按值追踪。
    const changed = prev && values.length === prev.values.length
      ? values.flatMap((v, i) => v !== prev.values[i] ? [i] : []) : [];
    const [a, b] = changed;
    const swap = prev && changed.length === 2 && values[a] === prev.values[b] && values[b] === prev.values[a];
    function move(el: SVGGElement, key: string, origin?: number) {
      const x = Number(el.dataset.x);
      positions.set(key, x);
      const dx = (origin ?? prev?.positions.get(key) ?? x) - x;
      if (!duration || !dx) return;
      const lift = swap && el.hasAttribute('data-cell') ? Math.sign(dx) * 26 : 0;
      const frames = Array.from({ length: lift ? 13 : 2 }, (_, i) => {
        const t = lift ? i / 12 : i;
        return { transform: `translate(${dx * (1 - t)}px, ${4 * lift * t * (1 - t)}px)` };
      });
      animations.push(el.animate(frames, { duration, easing: 'ease-in-out' }));
    }
    cells.forEach((cell, i) => move(cell, 'cell:' + cell.dataset.cell,
      swap && (i === a || i === b) ? Number(cells[i === a ? b : a]?.dataset.x) : undefined));
    root.querySelectorAll<SVGGElement>('[data-pointer]').forEach(el => move(el, 'pointer:' + el.dataset.pointer));
    root.querySelectorAll<SVGPathElement>('[data-link]').forEach(el => {
      links.set(el, el.dataset.link!);
      if (duration && prev?.links.get(el) !== el.dataset.link) {
        animations.push(el.animate([{ stroke: '#225efc', strokeWidth: 3 }, { stroke: '#5F5E5A', strokeWidth: 1.5 }], { duration }));
      }
    });
    last.current = { step, positions, values, links };
    return () => animations.forEach(animation => animation.cancel());
  }, [canvas, scene, step, speed]);
}
