import { useLocale } from './i18n';
import { Component, lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { navigate, useRoute, type ComparisonReplay } from './engine/router';
import { usePlayer } from './engine/player';
import { completedPlayerSlug, visiblePlayerProgress, schedulePlayerAdvance, syncPlayerRoute } from './engine/player-route';
import { saveLessonProgress, type LessonProgress } from './engine/learning-progress';
import { clearScroll } from './engine/scroll';
import { ThemeControl } from './components/WorkspaceTools';
import { MapPage, returnToMap } from './pages/MapPage';
import { markStudyMilestone } from './engine/study-storage';

class PageBoundary extends Component<{ children: ReactNode; fallback: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

const AlgorithmPage = lazy(() => import('./pages/AlgorithmPage').then((module) => ({ default: module.AlgorithmPage })));
const ComparePage = lazy(() => import('./pages/ComparePage').then((module) => ({ default: module.ComparePage })));
const PracticeLab = lazy(() => import('./pages/PracticeLab').then((module) => ({ default: module.PracticeLab })));

// 播放调度单独订阅步骤，避免每次推进都重绘导航和整页内容。
function PlayerEffects({ slug }: { slug: string }) {
  const loadedSlug = usePlayer((state) => state.slug);
  const playing = usePlayer((state) => state.playing);
  const step = usePlayer((state) => state.step);
  const loop = usePlayer(state => state.loop);
  const speed = usePlayer((state) => state.speed);
  const trace = usePlayer((state) => state.trace);
  const pending = useRef<LessonProgress>();
  const flush = useCallback(() => {
    if (pending.current) saveLessonProgress(pending.current);
    pending.current = undefined;
  }, []);
  useLayoutEffect(() => flush, [slug, flush]);
  useLayoutEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(flush, 1500);
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', flush);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', flush);
    };
  }, [playing, slug, trace, flush]);
  useLayoutEffect(() => {
    pending.current = visiblePlayerProgress(slug);
    if (!playing) flush();
  }, [slug, loadedSlug, step, trace, playing, flush]);
  useEffect(() => schedulePlayerAdvance(slug), [slug, loadedSlug, playing, step, speed, trace, loop]);
  useEffect(() => {
    const completed = completedPlayerSlug(slug);
    if (completed) markStudyMilestone(completed, 'watched');
  }, [slug, loadedSlug, step, trace]);
  return null;
}

type MobileTab = 'stage' | 'nav' | 'code' | 'explain';

const TABS: { key: MobileTab; label: string }[] = [
  { key: 'stage', label: '动画' },
  { key: 'nav', label: '目录' },
  { key: 'code', label: '代码' },
  { key: 'explain', label: '讲解' },
];

export default function App() {
  const { t, language, busy, loadFailed, toggle } = useLocale();
  const switchLanguageLabel = language === 'en' ? '切换到中文' : 'Switch to English';
  const route = useRoute();
  const stageRef = useRef<HTMLDivElement>(null);
  const comparisonCache = useRef<Partial<Record<'sort' | 'graph', ComparisonReplay>>>({});
  const [tab, setTab] = useState<MobileTab>('stage');
  const [fullscreenError, setFullscreenError] = useState('');
  const slug = route.name === 'algo' ? route.slug : '';
  const replay = route.name === 'algo' ? route.replay : undefined;

  // 跨页跳转（地图 ↔ 算法页 ↔ 实验室）回到顶部；
  // 同一页内连续换算法不算跨页，交给 scroll.ts 保留原位置，避免每次都要重新往下翻。
  const prevRouteName = useRef(route.name);
  useLayoutEffect(() => {
    if (prevRouteName.current !== route.name) {
      prevRouteName.current = route.name;
      clearScroll();
      if (route.name !== 'map') window.scrollTo(0, 0);
      if (route.name === 'algo') setTab('stage');
    }
  }, [route.name]);

  const toggleFullscreen = useCallback(async () => {
    const el = stageRef.current;
    if (!el) return;
    setFullscreenError('');
    const exiting = document.fullscreenElement === el;
    try {
      if (exiting) await document.exitFullscreen();
      else if (el.requestFullscreen) await el.requestFullscreen();
      else setFullscreenError('当前浏览器不支持全屏。');
    } catch {
      setFullscreenError(exiting ? '无法退出全屏，请尝试按 Esc。' : '无法进入全屏，请检查浏览器的全屏权限。');
    }
  }, []);

  useEffect(() => { setFullscreenError(''); }, [slug]);
  useLayoutEffect(() => { syncPlayerRoute(slug, replay); }, [slug, replay]);

  // 按键触发时读取最新状态，不随播放步骤反复绑定监听器。
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('dialog[open]')) return;
      if (target?.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
      const p = usePlayer.getState();
      if (route.name !== 'algo' || route.slug !== p.slug) return;
      if (e.key === 'f' || e.key === 'F') {
        if (!e.repeat) toggleFullscreen();
        return;
      }
      if (target?.closest('button, [role="button"]')) return;
      switch (e.key) {
        case ' ': e.preventDefault(); p.toggle(); break;
        case 'ArrowLeft': e.preventDefault(); p.prev(); break;
        case 'ArrowRight': e.preventDefault(); p.next(); break;
        case 'Home': e.preventDefault(); p.setStep(0); break;
        case 'End': e.preventDefault(); p.setStep(p.trace.length - 1); break;
        case '1': p.setSpeed(0.5); break;
        case '2': p.setSpeed(1); break;
        case '3': p.setSpeed(2); break;
        case '4': p.setSpeed(4); break;
        default: break;
      }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [route, toggleFullscreen]);

  return (
    <div className="app">
      <header className="topbar">
        <button className="brand" onClick={() => navigate('map')}>DS<span>·</span>Visual</button>
        <nav className="topnav">
          <button className={route.name === 'map' ? 'active' : ''} onClick={() => route.name === 'map' ? navigate('map') : returnToMap()}>{t("算法地图")}</button>
          <button className={route.name === 'algo' ? 'active' : ''} onClick={() => navigate('algo/sort/select-sort')}>{t("可视化")}</button>
          <button className={route.name === 'compare' ? 'active' : ''} onClick={() => navigate('compare')}>{t("算法对比")}</button>
          <button className={route.name === 'lab' ? 'active' : ''} onClick={() => navigate('lab')}>{t("练习中心")}</button>
        </nav>
        <div className="topright">
          <ThemeControl />
          <button
            type="button"
            className="language-switch"
            lang={language === 'en' ? 'zh-CN' : 'en'}
            aria-label={switchLanguageLabel}
            title={switchLanguageLabel}
            disabled={busy}
            onClick={toggle}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
              <path d="M7 2v1M1.5 6h12M11 6c0 3-3 6.5-7.5 9M4.5 9.5c1.4 2 3.2 3.7 5.5 5.2M12 22l5-10 5 10m-8-3.5h6" />
            </svg>
          </button>
          <a className="github-link" href="https://github.com/Dxdnsxsty/DSVisualization" target="_blank" rel="noreferrer"
            aria-label={t("在 GitHub 查看源码")} title={t("在 GitHub 查看源码")}>
            <svg width="24" height="24" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" focusable="false">
              {/* GitHub Octicons mark-github, MIT license. See THIRD_PARTY_NOTICES.md. */}
              <path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656" />
            </svg>
          </a>
        </div>
      </header>
      {loadFailed && <p className="locale-notice" role="status">英文资源加载失败，请刷新页面重试。</p>}

      <PlayerEffects slug={slug} />
      <PageBoundary key={route.name} fallback={
        <main className="page" role="alert">
          <h2>{t('页面加载失败')}</h2>
          <p>{t('请重新加载页面。如果仍然失败，请尝试强制刷新。')}</p>
          <button className="primary" onClick={() => window.location.reload()}>{t('重新加载页面')}</button>
        </main>
      }>
      <Suspense fallback={<main className="page" role="status">{t("正在加载页面…")}</main>}>
        {route.name === 'algo' && (
          <>
            <div className="mobile-tabs">
              {TABS.map(({ key, label }) => (
                <button key={key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>{t(label)}</button>
              ))}
            </div>
            <AlgorithmPage
              slug={slug}
              comparison={route.comparison}
              stageRef={stageRef}
              onFullscreen={toggleFullscreen}
              fullscreenError={fullscreenError}
              mobileTab={tab}
              onNavigate={() => setTab('stage')}
            />
          </>
        )}
        {route.name === 'map' && <MapPage view={route.view} />}
        {route.name === 'compare' && <ComparePage key={JSON.stringify([route.graph, route.comparison])}
          comparison={route.comparison} graph={route.graph} cache={comparisonCache.current} />}
        {route.name === 'lab' && <PracticeLab key={JSON.stringify(route.exercise ?? null)} exercise={route.exercise} />}
      </Suspense>
      </PageBoundary>
    </div>
  );
}
