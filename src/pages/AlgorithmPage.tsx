import { useTranslate } from '../i18n';
import { useLayoutEffect, type RefObject } from 'react';
import { getAlgorithm } from '../algorithms/registry';
import { usePlayer } from '../engine/player';
import { restoreScroll } from '../engine/scroll';
import { comparisonReplayPath, navigate, type ComparisonReplay } from '../engine/router';
import { Stage } from '../components/Stage';
import { Controls, InputBar } from '../components/Controls';
import { CodePane, VarPane } from '../components/CodePane';
import { Catalog } from '../components/Catalog';
import { Explain } from '../components/Explain';
import { Favorite, ShortcutHelp, usePanels } from '../components/WorkspaceTools';
import { NotFound } from './MapPage';
import { familyFor, recordVisit } from '../engine/directory';

interface Props {
  slug: string;
  comparison?: ComparisonReplay;
  stageRef: RefObject<HTMLDivElement>;
  onFullscreen: () => void;
  fullscreenError: string;
  mobileTab: string;
  onNavigate?: () => void;
}

function PlayerStage({ stageRef, onFullscreen, fullscreenError }: Pick<Props, 'stageRef' | 'onFullscreen' | 'fullscreenError'>) {
  const scene = usePlayer((state) => state.trace[state.step]?.scene);
  const step = usePlayer(state => state.step);
  const speed = usePlayer(state => state.speed);
  const slug = usePlayer(state => state.slug);
  return scene ? <Stage sortable={slug.startsWith('sort/')} key={slug} step={step} speed={speed} ref={stageRef} scene={scene} onFullscreen={onFullscreen} fullscreenError={fullscreenError} fullscreenControls={<Controls fullscreen />} /> : null;
}

function PlayerVariables() {
  const step = usePlayer((state) => state.trace[state.step]);
  const previous = usePlayer((state) => state.trace[state.step - 1]);
  return step ? <VarPane step={step} previous={previous} /> : null;
}

export function AlgorithmPage({ slug, comparison, stageRef, onFullscreen, fullscreenError, mobileTab, onNavigate }: Props) {
  const t = useTranslate();
  const algo = getAlgorithm(slug);
  const family = familyFor(slug);
  const panels = usePanels();
  useLayoutEffect(() => { recordVisit(slug); }, [slug]);

  // 绘制前恢复滚动位置：配合 Catalog 里的 rememberScroll，连点算法时页面不跳回顶部
  useLayoutEffect(() => { restoreScroll(); }, [slug]);

  if (!algo) return <NotFound slug={slug} />;

  return (
    <div className="workbench" data-tab={mobileTab}>
      <div className="grid" {...panels.props}>
        <header className="page-head">
          <div className="breadcrumb">{t(algo.chapter)} <span>/</span> {t(algo.title)}</div>
          <div className="title-row">
            <h1>{t(algo.title)}</h1>
            <Favorite key={slug} slug={slug} />
            <span className="tag">{t(algo.complexity.time)}</span>
            <span className="tag">{t("空间 ")}{t(algo.complexity.space)}</span>
            {algo.complexity.extra && <span className="tag">{t(algo.complexity.extra)}</span>}
            <span className="tag soft">{t(algo.difficulty)}</span>
            {comparison && <button type="button" className="mini" onClick={() => navigate(comparisonReplayPath(comparison))}>{t("返回对比")}</button>}
            <div className="layout-tools">{panels.toggles}<ShortcutHelp /></div>
          </div>
          <p className="summary">{t(algo.summary)}</p>
          {family && family.items.length > 1 && <div className="operation-switch" role="group" aria-label={t("切换操作")}>
            {family.items.map(item => <button key={item.slug} className="mini"
              aria-pressed={item.slug === slug} onClick={() => {
                if (item.slug !== slug) navigate('algo/' + item.slug);
                onNavigate?.();
              }}>{t(item.title)}</button>)}
          </div>}
        </header>

        <aside className="col col-left">
          {panels.handle('left')}
          <Catalog currentSlug={slug} onNavigate={onNavigate} />
        </aside>

        <main className="col col-center">
          <InputBar key={`input/${slug}`} algo={algo} />
          <PlayerStage stageRef={stageRef} onFullscreen={onFullscreen} fullscreenError={fullscreenError} />
          <Controls key={`controls/${slug}`} />
        </main>

        <aside className="col col-right">
          {panels.handle('right')}
          <CodePane algo={algo} />
          <PlayerVariables />
        </aside>
        <div className="col-bottom">
          <Explain algo={algo} />
        </div>
      </div>
    </div>
  );
}
