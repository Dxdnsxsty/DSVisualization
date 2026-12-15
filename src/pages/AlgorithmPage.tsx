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
import { NotFound } from './MapPage';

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
  return scene ? <Stage key={slug} step={step} speed={speed} ref={stageRef} scene={scene} onFullscreen={onFullscreen} fullscreenError={fullscreenError} fullscreenControls={<Controls fullscreen />} /> : null;
}

function PlayerVariables() {
  const step = usePlayer((state) => state.trace[state.step]);
  const previous = usePlayer((state) => state.trace[state.step - 1]);
  return step ? <VarPane step={step} previous={previous} /> : null;
}

export function AlgorithmPage({ slug, comparison, stageRef, onFullscreen, fullscreenError, mobileTab, onNavigate }: Props) {
  const t = useTranslate();
  const algo = getAlgorithm(slug);

  // 绘制前恢复滚动位置：配合 Catalog 里的 rememberScroll，连点算法时页面不跳回顶部
  useLayoutEffect(() => { restoreScroll(); }, [slug]);

  if (!algo) return <NotFound slug={slug} />;

  return (
    <div className="workbench" data-tab={mobileTab}>
      <div className="grid">
        <header className="page-head">
          <div className="breadcrumb">{t(algo.chapter)} <span>/</span> {t(algo.title)}</div>
          <div className="title-row">
            <h1>{t(algo.title)}</h1>
            <span className="tag">{t(algo.complexity.time)}</span>
            <span className="tag">{t("空间 ")}{t(algo.complexity.space)}</span>
            {algo.complexity.extra && <span className="tag">{t(algo.complexity.extra)}</span>}
            <span className="tag soft">{t(algo.difficulty)}</span>
            {comparison && <button type="button" className="mini" onClick={() => navigate(comparisonReplayPath(comparison))}>{t("返回对比")}</button>}
          </div>
          <p className="summary">{t(algo.summary)}</p>
        </header>

        <aside className="col col-left">
          <Catalog currentSlug={slug} onNavigate={onNavigate} />
        </aside>

        <main className="col col-center">
          <InputBar key={`input/${slug}`} algo={algo} />
          <PlayerStage stageRef={stageRef} onFullscreen={onFullscreen} fullscreenError={fullscreenError} />
          <Controls key={`controls/${slug}`} />
        </main>

        <aside className="col col-right">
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
