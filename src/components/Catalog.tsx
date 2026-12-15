import { useTranslate } from '../i18n';
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { algorithms, getAlgorithm } from '../algorithms/registry';
import { navigate } from '../engine/router';
import { usePlayer } from '../engine/player';
import { rememberScroll } from '../engine/scroll';
import { directory, topics } from '../engine/directory';
import { studyMilestonesSnapshot, subscribeStudy } from '../engine/study-storage';

export function Catalog({ currentSlug, onNavigate }: { currentSlug: string; onNavigate?: () => void }) {
  const t = useTranslate();
  const [query, setQuery] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  const snapshot = useSyncExternalStore(subscribeStudy, studyMilestonesSnapshot, () => '[[],[]]');
  const [watchedSlugs, passedSlugs]: string[][] = JSON.parse(snapshot);
  const watched = new Set(watchedSlugs.filter(getAlgorithm));
  const passed = new Set(passedSlugs.filter(getAlgorithm));
  const q = query.trim().toLowerCase();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const groups = q ? directory(q, t) : topics;
  function toggle(id: string, open: boolean) {
    setExpanded(previous => ({ ...previous, [id]: !open }));
  }
  useLayoutEffect(() => {
    setQuery('');
    setExpanded({});
  }, [currentSlug]);

  useLayoutEffect(() => {
    const list = listRef.current;
    const current = list?.querySelector('[aria-current="page"]');
    if (!list || !current || list.scrollHeight <= list.clientHeight) return;
    const viewport = list.getBoundingClientRect();
    const item = current.getBoundingClientRect();
    if (item.top < viewport.top) list.scrollTop += item.top - viewport.top;
    else if (item.bottom > viewport.bottom) list.scrollTop += item.bottom - viewport.bottom;
  }, [currentSlug, q, t]);

  return (
    <nav className="panel catalog" aria-label={t("课程章节目录")}>
      <div className="panel-head"><span>{t("算法目录")}</span></div>
      <input
        className="catalog-search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t("搜索算法 / 章节")}
        aria-label={t("搜索算法")}
      />
      <div className="cat-scroll" ref={listRef}>
        {!groups.length && <p role="status">{t("未找到匹配的算法")}</p>}
        {groups.map(cat => {
          const current = cat.families.some(f => f.items.some(a => a.slug === currentSlug));
          const open = !!q || (expanded[cat.id] ?? current);
          return (
            <div className="cat-group" key={cat.id}>
              <button className="cat-title fold" aria-expanded={open} disabled={!!q} onClick={() => toggle(cat.id, open)}>
                {t(cat.title)}
              </button>
              {open && cat.families.map(f => {
                const id = f.items[0].slug;
                const nested = f.items.length > 1;
                const show = !!q || !nested || (expanded[id] ?? f.items.some(a => a.slug === currentSlug));
                return <div key={id} className={nested ? 'cat-family' : undefined}>
                  {nested && <button className="fold" aria-expanded={show} disabled={!!q} onClick={() => toggle(id, show)}>{t(f.title)}</button>}
                  {show && f.items.map((a) => (
                    <button
                      key={a.slug}
                      className={'cat-item' + (a.slug === currentSlug ? ' current' : '')}
                      aria-current={a.slug === currentSlug ? 'page' : undefined}
                      onClick={() => {
                        // 先同步生成新算法的步骤再跳转：否则路由切换的瞬间会渲染空态，
                        // 页面高度塌陷会把滚动位置夹回顶部，用户每次都得重新往下翻。
                        rememberScroll();
                        usePlayer.getState().load(a.slug);
                        navigate('algo/' + a.slug);
                        onNavigate?.();
                      }}
                    >
                      <span className={watched.has(a.slug) ? 'dot done' : 'dot'}
                        title={t(watched.has(a.slug) ? '已看完演示' : '未看完演示')} aria-hidden="true" />
                      <span className="cat-name">{t(a.title)}</span>
                      {passed.has(a.slug) && <span className="cat-pass" title={t('练习通过')} aria-label={t('练习通过')}>✓</span>}
                    </button>
                  ))}
                </div>;
              })}
            </div>
          );
        })}
      </div>
      <div className="catalog-foot">
        {t('已看完演示')} {watched.size} / {algorithms.length} · {t('练习通过')} {passed.size} / {algorithms.length}
      </div>
    </nav>
  );
}
