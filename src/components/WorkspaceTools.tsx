import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { useTranslate } from '../i18n';
import { readList, saveList } from '../engine/directory';
import { preference, remember } from '../engine/preferences';
import { usePlayer } from '../engine/player';

export function ThemeControl() {
  const t = useTranslate();
  const modes = ['system', 'light', 'dark'];
  const [mode, setMode] = useState(() => preference('theme', 'system'));
  useLayoutEffect(() => {
    const system = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      document.documentElement.dataset.theme = mode === 'system' ? (system.matches ? 'dark' : 'light') : mode;
    };
    apply();
    system.addEventListener('change', apply);
    return () => system.removeEventListener('change', apply);
  }, [mode]);
  const label = t('切换主题') + ' · ' + t(mode === 'system' ? '跟随系统' : mode === 'dark' ? '深色' : '浅色');
  return <button className="tool-icon theme-control" title={label} aria-label={label} onClick={() => {
    const next = modes[(modes.indexOf(mode) + 1) % modes.length];
    remember('theme', next);
    setMode(next);
  }}>
    <svg viewBox="0 0 24 24" width="21" height="21" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" fill="none" aria-hidden="true">
      {mode === 'system' ? <><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4"/></>
        : mode === 'dark' ? <path d="M20 14A9 9 0 0 1 10 3a9 9 0 1 0 10 11Z"/>
        : <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/></>}
    </svg>
  </button>;
}

export function Favorite({ slug }: { slug: string }) {
  const t = useTranslate();
  const [saved, setSaved] = useState(() => readList('favorites').includes(slug));
  const label = t(saved ? '取消收藏' : '收藏');
  return <button className="tool-icon favorite" aria-label={label} title={label} aria-pressed={saved} onClick={() => {
    const rest = readList('favorites').filter(item => item !== slug);
    saveList('favorites', saved ? rest : [slug, ...rest]);
    setSaved(!saved);
  }}>{saved ? '★' : '☆'}</button>;
}

const shortcuts = [
  ['Space', '播放或暂停'], ['← / →', '前后单步'], ['Home / End', '首步或末步'],
  ['1 / 2 / 3 / 4', '0.5× / 1× / 2× / 4×'], ['F', '切换全屏'], ['Shift + 滚轮', '缩放画布'],
  ['?', '快捷键'], ['Esc', '关闭面板'],
];

export function ShortcutHelp() {
  const t = useTranslate();
  const ref = useRef<HTMLDialogElement>(null);
  function open() {
    usePlayer.getState().setPlaying(false);
    ref.current?.showModal();
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key !== '?' || e.ctrlKey || e.altKey || e.metaKey || e.isComposing || e.repeat || document.querySelector('dialog[open]')) return;
      if ((e.target as HTMLElement)?.closest?.('input,textarea,select,[contenteditable]')) return;
      e.preventDefault();
      open();
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  return <>
    <button className="tool-icon" aria-label={t('快捷键')} title={t('快捷键')} onClick={open}>?</button>
    <dialog ref={ref} className="tools-dialog" aria-label={t('快捷键')}>
      <div className="panel-head">{t('快捷键')}<button onClick={() => ref.current?.close()} aria-label={t('关闭面板')}>×</button></div>
      {shortcuts.map(([key, action]) => <div className="shortcut-row" key={key}><kbd>{t(key)}</kbd>{t(action)}</div>)}
    </dialog>
  </>;
}

export function usePanels() {
  const t = useTranslate();
  const [hidden, setHidden] = useState({ left: false, right: false });
  const [sizes, setSizes] = useState({ left: 0, right: 0 });
  const drag = useRef<{ start: number; width: number }>();
  const style = {
    '--left-size': hidden.left ? '0px' : sizes.left ? sizes.left + 'px' : undefined,
    '--right-size': hidden.right ? '0px' : sizes.right ? sizes.right + 'px' : undefined,
  } as CSSProperties;
  function handle(side: 'left' | 'right') {
    const left = side === 'left';
    const resize = (width: number) => setSizes(prev => ({ ...prev, [side]: Math.round(Math.min(left ? 350 : 580, Math.max(left ? 180 : 280, width))) }));
    return <button type="button" className={'splitter splitter-' + side} aria-label={t(left ? '调整目录宽度' : '调整代码宽度')}
      onPointerDown={e => {
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { start: e.clientX, width: e.currentTarget.parentElement!.offsetWidth };
      }}
      onPointerMove={e => {
        if (drag.current && e.currentTarget.hasPointerCapture(e.pointerId))
          resize(drag.current.width + (e.clientX - drag.current.start) * (left ? 1 : -1));
      }}
      onLostPointerCapture={() => { drag.current = undefined; }}
      onDoubleClick={() => setSizes(prev => ({ ...prev, [side]: 0 }))}
      onKeyDown={e => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        e.preventDefault();
        resize(e.currentTarget.parentElement!.offsetWidth + ((e.key === 'ArrowRight') === left ? 16 : -16));
      }} />;
  }
  const toggles = (['left', 'right'] as const).map(side => {
    const label = t(side === 'left' ? hidden.left ? '展开目录' : '收起目录' : hidden.right ? '展开代码' : '收起代码');
    return <button key={side} className="tool-icon panel-toggle" title={label} aria-label={label} aria-expanded={!hidden[side]}
      onClick={() => setHidden(prev => ({ ...prev, [side]: !prev[side] }))}>
      <svg width="19" height="19" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
        <rect x="2" y="3" width="16" height="14" rx="2"/><path d={side === 'left' ? 'M7 3v14' : 'M13 3v14'}/>
        {!hidden[side] && <rect x={side === 'left' ? 3 : 13} y="4" width="4" height="12" fill="currentColor" opacity=".3"/>}
      </svg>
    </button>;
  });
  return { props: { style, 'data-left': hidden.left, 'data-right': hidden.right }, handle, toggles };
}
