import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslate } from '../i18n';
import { usePlayer } from '../engine/player';
import { parseInputText, validateInput } from '../engine/input';
import type { InputSpec } from '../engine/types';

export function ArrayEditor({ initial, spec, apply }: { initial: string; spec: InputSpec; apply: (values: number[]) => void }) {
  const t = useTranslate();
  const dialog = useRef<HTMLDialogElement>(null);
  const [values, setValues] = useState<string[]>([]);
  const [selected, setSelected] = useState(0);
  const start = useRef<number>();
  const moved = useRef(false);
  useLayoutEffect(() => { setInvalid(''); }, [initial]);
  const [target, setTarget] = useState(-1);
  const min = spec.minLen ?? 2;
  const max = spec.maxLen ?? 10;
  const numbers = values.map(v => /^[+-]?\d+$/.test(v.trim()) ? Number(v) : NaN);
  const error = validateInput(spec, numbers);
  const [invalid, setInvalid] = useState('');
  const field = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => { field.current?.select(); }, [selected]);

  function move(from: number, to: number) {
    if (to < 0 || to >= values.length || from === to) return;
    const next = values.slice();
    next.splice(to, 0, ...next.splice(from, 1));
    setValues(next);
    setSelected(to);
  }
  return <>
    <button type="button" aria-haspopup="dialog" onClick={() => {
      const parsed = parseInputText(initial);
      const problem = parsed.error || validateInput(spec, parsed.nums);
      setInvalid(problem ?? '');
      if (problem) return;
      usePlayer.getState().setPlaying(false);
      setValues(parsed.nums.map(String));
      setSelected(0);
      dialog.current?.showModal();
    }}>{t('编辑数组')}</button>
    {invalid && <span className="error" role="alert">{t(invalid)}</span>}
    {createPortal(<dialog className="tools-dialog array-editor" ref={dialog} aria-label={t('编辑数组')}>
      <form onSubmit={event => {
        event.preventDefault();
        event.stopPropagation();
        if (error) return;
        apply(numbers);
        dialog.current?.close();
      }}>
        <div className="panel-head">{t('编辑数组')}<span className="muted">{values.length} / {max}</span></div>
        <p className="muted">{t('拖动方块排序，选中后可修改数值。')}</p>
        <div className="editor-cells">
          {values.map((v, i) => <button key={i} type="button" data-slot={i} aria-pressed={selected === i}
            className={target === i ? 'drop-target' : ''} onClick={e => { if (!moved.current || e.detail === 0) setSelected(i); }}
            onDoubleClick={() => { field.current?.focus(); field.current?.select(); }}
            onPointerDown={e => {
              if (!e.isPrimary || e.button !== 0) return;
              moved.current = false;
              start.current = i;
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={e => {
              if (start.current === undefined) return;
              const slot = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-slot]');
              setTarget(slot ? Number(slot.dataset.slot) : -1);
            }}
            onPointerUp={e => {
              const slot = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-slot]');
              if (start.current !== undefined && slot) {
                moved.current = start.current !== Number(slot.dataset.slot);
                move(start.current, Number(slot.dataset.slot));
              }
            }}
            onLostPointerCapture={() => { start.current = undefined; setTarget(-1); }}>
            {v || '·'}<small>{i}</small>
          </button>)}
        </div>
        <div className="edit-row">
          <input aria-label={t('元素值')} ref={field} inputMode="numeric" maxLength={5} value={values[selected] ?? ''}
            onChange={e => setValues(values.map((v, i) => selected === i ? e.target.value : v))} />
          <button type="button" disabled={!selected} onClick={() => move(selected, selected - 1)}>{t('左移')}</button>
          <button type="button" disabled={selected >= values.length - 1} onClick={() => move(selected, selected + 1)}>{t('右移')}</button>
          <button type="button" disabled={values.length >= max} onClick={() => {
            setSelected(values.length);
            setValues([...values, String(Math.max(spec.min ?? 0, 0))]);
          }}>{t('添加元素')}</button>
          <button type="button" disabled={values.length <= min} onClick={() => {
            setValues(values.filter((_, i) => selected !== i));
            setSelected(Math.min(selected, values.length - 2));
          }}>{t('删除元素')}</button>
        </div>
        <div className="edit-row">
          {['升序', '降序', '随机打乱', '重复值', '近乎有序'].map((name, i) => <button key={name} type="button" disabled={!!error} onClick={() => {
            const next = numbers.slice();
            if (i < 2) next.sort((a,b) => i === 0 ? a - b : b - a);
            if (i === 2) for (let j = next.length - 1; j > 0; j--) {
              const k = Math.floor(Math.random() * (j + 1));
              [next[j], next[k]] = [next[k], next[j]];
            }
            if (i === 3) next.fill(next[selected], Math.floor((next.length - 1) / 2));
            if (i === 4) {
              next.sort((a, b) => a - b);
              const mid = Math.floor(next.length / 2);
              [next[mid - 1], next[mid]] = [next[mid], next[mid - 1]];
            }
            setValues(next.map(String));
          }}>{t(name)}</button>)}
        </div>
        {error && values.length > 0 && <p className="error" role="alert">{t(error)}</p>}
        <div className="edit-row edit-submit">
          <button type="button" onClick={() => dialog.current?.close()}>{t('取消')}</button>
          <button className="primary" disabled={!!error}>{t('应用数组')}</button>
        </div>
      </form>
    </dialog>, document.body)}
  </>;
}
