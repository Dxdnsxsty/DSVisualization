import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslate } from '../i18n';
import { usePlayer } from '../engine/player';
import { encodeArrayPositionInput, parseInputText, validateInput } from '../engine/input';
import type { InputSpec } from '../engine/types';

export function ArrayEditor({ initial, spec, apply, kind, parameter }: {
  kind: 'array' | 'list' | 'stack' | 'queue'; parameter: string; initial: string; spec: InputSpec; apply: (values: number[]) => void }) {
  const t = useTranslate();
  const dialog = useRef<HTMLDialogElement>(null);
  const [values, setValues] = useState<string[]>([]);
  const [selected, setSelected] = useState(0);
  const start = useRef<number>();
  const moved = useRef(false);
  useLayoutEffect(() => { setInvalid(''); }, [initial]);
  const [target, setTarget] = useState(-1);
  const title = { array: '编辑数组', list: '编辑链表', stack: '操作栈', queue: '操作队列' }[kind];
  const stack = kind === 'stack';
  const fifo = kind === 'queue';
  const linear = stack || fifo;
  const [entry, setEntry] = useState('');
  const [removed, setRemoved] = useState('');
  const tail = spec.format === 'doubly-insert' || spec.format === 'array-insert';
  const hasTarget = spec.format === 'search-target';
  const extra = tail || hasTarget ? 1 : 0;
  const [insert, setInsert] = useState(0);
  const encode = (items: number[]) => {
    if (!hasTarget && !tail && spec.format !== 'array-delete') return items;
    if (hasTarget) return [...items, /^[+-]?\d+$/.test(parameter.trim()) ? Number(parameter) : NaN];
    return encodeArrayPositionInput(tail ? [...items, insert] : items, /^\d+$/.test(parameter.trim()) ? Number(parameter) : 0);
  };
  const min = (spec.minLen ?? 2) - extra;
  const max = (spec.maxLen ?? 10) - extra;
  const canAppend = values.length < 10 && /^[+-]?\d+$/.test(entry.trim()) &&
    Number(entry) >= (spec.min ?? -999) && Number(entry) <= (spec.max ?? 999);
  function appendEntry() {
    if (!canAppend) return;
    setValues([...values, String(Number(entry))]);
    setEntry('');
    setRemoved('');
  }
  const numbers = values.map(v => /^[+-]?\d+$/.test(v.trim()) ? Number(v) : NaN);
  const error = validateInput(spec, encode(numbers));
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
      const capacity = linear ? 10 : max + (tail ? 1 : 0);
      const problem = parsed.error || (parsed.nums.length > capacity ? '输入超过编辑器容量，请先减少元素' : null);
      setInvalid(problem ?? '');
      if (problem) return;
      usePlayer.getState().setPlaying(false);
      if (tail) setInsert(parsed.nums.pop()!);
      setEntry('');
      setRemoved('');
      setValues(parsed.nums.map(String));
      setSelected(0);
      dialog.current?.showModal();
    }}>{t(title)}</button>
    {invalid && <span className="error" role="alert">{t(invalid)}</span>}
    {createPortal(<dialog className="tools-dialog array-editor" ref={dialog} aria-label={t(title)}>
      <form onSubmit={event => {
        event.preventDefault();
        event.stopPropagation();
        if (error) return;
        apply(encode(numbers));
        dialog.current?.close();
      }}>
        <div className="panel-head">{t(title)}<span className="muted">{values.length} / {linear ? 10 : max}</span></div>
        {tail && <p>{t('待插入值')} {insert}</p>}
        {linear ? <>
          <div className={'live-line ' + kind}>
            {values.map((v,i) => <span key={stack ? i : values.length-i}>
              {v}
              <small>{stack ? (i === values.length-1 && t('栈顶')) :
                [i === 0 && t('队头'), i === values.length-1 && t('队尾')].filter(Boolean).join(' / ')}</small>
            </span>)}
            {!values.length && t('空')}
          </div>
          <div className="edit-row">
            <input aria-label={t('元素值')} placeholder={t('整数')} inputMode="numeric" value={entry} onChange={e => setEntry(e.target.value)}
              onKeyDown={e => {
                if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
                e.preventDefault();
                appendEntry();
              }} />
            <button type="button" disabled={!canAppend} onClick={appendEntry}>
              {t(stack ? '入栈' : '入队')}</button>
            <button type="button" disabled={!values.length} onClick={() => {
              setRemoved(values[stack ? values.length-1 : 0]);
              setValues(stack ? values.slice(0,-1) : values.slice(1));
            }}>{t(stack ? '出栈' : '出队')}</button>
            <output>{removed && t(stack ? '出栈' : '出队') + ' ' + removed}</output>
          </div>
          <p className="muted">{t('自由操作最多 10 项，应用后按当前顺序重新演示。')}</p>
        </> : <>
        <p className="muted">{t('拖动交换位置，双击修改数值。')}</p>
        <div className={kind === 'list' ? 'editor-cells chain' : 'editor-cells'}>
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
                const next = values.slice();
                const to = Number(slot.dataset.slot);
                [next[start.current], next[to]] = [next[to], next[start.current]];
                setValues(next);
                setSelected(to);
              }
            }}
            onLostPointerCapture={() => { start.current = undefined; setTarget(-1); }}>
            {v || '·'}<small>{i}</small>
          </button>)}
        </div>
        <div className="edit-row">
          <input aria-label={t('元素值')} ref={field} disabled={!values.length} inputMode="numeric" maxLength={5} value={values[selected] ?? ''}
            onChange={e => setValues(values.map((v, i) => selected === i ? e.target.value : v))} />
          <button type="button" disabled={!selected} onClick={() => move(selected, selected - 1)}>{t('左移')}</button>
          <button type="button" disabled={selected >= values.length - 1} onClick={() => move(selected, selected + 1)}>{t('右移')}</button>
          <button type="button" disabled={values.length >= max} onClick={() => {
            const at = kind === 'list' ? Math.min(selected+1, values.length) : values.length;
            setSelected(at);
            setValues([...values.slice(0,at), String(Math.max(spec.min ?? 0, 0)), ...values.slice(at)]);
          }}>{t(kind === 'list' ? '后插结点' : '添加元素')}</button>
          <button type="button" disabled={values.length <= min} onClick={() => {
            setValues(values.filter((_, i) => selected !== i));
            setSelected(Math.min(selected, values.length - 2));
          }}>{t(kind === 'list' ? '删除结点' : '删除元素')}</button>
        </div>
        {kind === 'array' && <div className="edit-row">
          {['升序', '降序', '随机打乱', '重复值', '近乎有序'].map((name, i) => <button key={name} type="button" disabled={!!error} onClick={() => {
            const next = numbers.slice();
            if (i < 2) next.sort((a,b) => i === 0 ? a - b : b - a);
            if (i === 2) for (let j = next.length - 1; j > 0; j--) {
              const k = Math.floor(Math.random() * (j + 1));
              [next[j], next[k]] = [next[k], next[j]];
            }
            if (i === 3) next.fill(next[selected], Math.floor((next.length - 1) / 2));
            if (i === 4 && next.length >= 2) {
              next.sort((a, b) => a - b);
              const mid = Math.floor(next.length / 2);
              [next[mid - 1], next[mid]] = [next[mid], next[mid - 1]];
            }
            setValues(next.map(String));
          }}>{t(name)}</button>)}
        </div>}
        </>}
        {error && <p className="error" role="alert">{t(error)}</p>}
        <div className="edit-row edit-submit">
          <button type="button" onClick={() => dialog.current?.close()}>{t('取消')}</button>
          <button className="primary" disabled={!!error}>{t(kind === 'array' ? '应用数组' : '应用数据')}</button>
        </div>
      </form>
    </dialog>, document.body)}
  </>;
}
