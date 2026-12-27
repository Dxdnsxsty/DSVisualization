import { useTranslate } from '../i18n';
import { forwardRef, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { EdgeState, ListLink, NodeState, Scene, SceneEdge } from '../engine/types';
import { layoutGraph, layoutTree, type LayoutPoint } from '../engine/layout';
import { CanvasExport } from './CanvasExport';
import { GraphDetails } from './GraphDetails';
import { useCanvasView } from './useCanvasView';
import { useStageMotion } from './useStageMotion';

const COLOR: Record<NodeState, { fill: string; stroke: string }> = {
  default: { fill: '#E6F1FB', stroke: '#85B7EB' },
  active: { fill: '#EEEDFE', stroke: '#7F77DD' },
  compare: { fill: '#EEEDFE', stroke: '#534AB7' },
  min: { fill: '#FAEEDA', stroke: '#BA7517' },
  sorted: { fill: '#E1F5EE', stroke: '#1D9E75' },
  insert: { fill: '#EAF3DE', stroke: '#639922' },
  delete: { fill: '#FCEBEB', stroke: '#E24B4A' },
  found: { fill: '#E1F5EE', stroke: '#0F6E56' },
  visited: { fill: '#F1EFE8', stroke: '#888780' },
};

const EDGE_COLOR: Record<EdgeState, string> = {
  default: '#C2C7D0',
  tree: '#2C3E50',
  active: '#225EFC',
  candidate: '#F99000',
  reject: '#DCE0E7',
  removed: '#9AA2AF',
};

const LEGEND: { state: NodeState; text: string }[] = [
  { state: 'active', text: '当前指针' },
  { state: 'compare', text: '正在比较' },
  { state: 'min', text: '当前最小' },
  { state: 'insert', text: '新写入' },
  { state: 'delete', text: '待删除' },
  { state: 'sorted', text: '已归位' },
  { state: 'found', text: '命中' },
  { state: 'visited', text: '已访问' },
];

const NODE_R = 21;

interface Props {
  scene: Scene;
  sortable?: boolean;
  speed?: number;
  step?: number;
  fullscreenControls?: ReactNode;
  onFullscreen?: () => void;
  fullscreenError?: string;
}

/** SVG 舞台：图元 id 稳定 + CSS transform 过渡 = 简化版 FLIP，交换/插入自带位移动画。 */
export const Stage = forwardRef<HTMLDivElement, Props>(function Stage({ scene, sortable, step, speed = 1, fullscreenControls, onFullscreen, fullscreenError }, ref) {
  const t = useTranslate();
  const [bars, setBars] = useState(false);
  const isTreeGraph = scene.kind === 'tree' || scene.kind === 'graph';
  const contentRef = useRef<HTMLDivElement>(null);
  const [hintRight, setHintRight] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const { viewportRef, canvasRef, handlers, zoom, change, reset } = useCanvasView(!!onFullscreen, fullscreen);
  useStageMotion(canvasRef, scene, step, speed);
  const [selectedVertex, setSelectedVertex] = useState<string | null>(null);
  useLayoutEffect(() => { setSelectedVertex(null); }, [scene.shortestPath?.source, Boolean(scene.huffman)]);
  const selectedPath = (scene.shortestPath?.rows ?? scene.huffman?.rows)?.find(({ id }) => id === selectedVertex);
  const selectedEdges = new Set(selectedPath?.path.slice(1).map((id, index) => `${selectedPath.path[index]}>${id}`));
  const pathScene: Scene = selectedPath ? { ...scene, edges: scene.edges?.map((edge) =>
    selectedEdges.has(`${edge.from}>${edge.to}`) ? { ...edge, state: 'active' } : edge) } : scene;

  // 画布比可视宽度更宽时，右侧浮一层渐隐提示；滚到末尾就撤掉，避免误以为还有内容
  const syncHint = () => {
    const el = canvasRef.current;
    if (!el) return;
    const overflow = el.scrollWidth - el.clientWidth > 8;
    const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 8;
    setHintRight(overflow && !atEnd);
  };
  useLayoutEffect(syncHint);

  useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const group = contentRef.current;
    if (!viewport || !group) return;
    const fitFullscreen = () => {
      const stage = viewport.closest('.stage');
      const active = document.fullscreenElement === stage;
      setFullscreen(active);
      if (!active) {
        group.style.removeProperty('--fullscreen-scale');
        return;
      }
      // offsetWidth/Height 不包含 transform，缩放不会反过来影响测量。
      const scale = Math.min(
        (viewport.clientWidth - 32) / group.offsetWidth,
        (viewport.clientHeight - 32) / group.offsetHeight,
      );
      group.style.setProperty('--fullscreen-scale', String(Math.max(0.01, scale)));
    };
    const observer = new ResizeObserver(fitFullscreen);
    observer.observe(viewport);
    observer.observe(group);
    document.addEventListener('fullscreenchange', fitFullscreen);
    fitFullscreen();
    return () => {
      observer.disconnect();
      document.removeEventListener('fullscreenchange', fitFullscreen);
      group.style.removeProperty('--fullscreen-scale');
    };
  }, []);

  // 全屏先恢复 SVG 的固有宽度，再整体缩放，避免百分比宽度形成循环测量。
  useLayoutEffect(() => {
    canvasRef.current?.querySelectorAll('svg').forEach((svg) => {
      svg.style.setProperty('--intrinsic-width', `${svg.viewBox.baseVal.width}px`);
    });
  }, [scene]);

  return (
    <div className="panel stage" ref={ref}>
      <div className="stage-head">
        <span>{t("动画舞台")}</span>
        <div className="stage-head-actions">
          <span className="muted">{t(scene.note ?? '')}</span>
          {onFullscreen && <div className="canvas-tools" title={t("Shift + 滚轮缩放，拖动查看，双击复位")}>
            <button aria-label={t("缩小画布")} disabled={zoom <= .5} onClick={() => change(-.25)}>−</button>
            <button aria-label={t("重置画布")} onClick={reset}>{zoom * 100}%</button>
            <button aria-label={t("放大画布")} disabled={zoom >= 3} onClick={() => change(.25)}>+</button>
          </div>}
          {onFullscreen && <CanvasExport canvas={canvasRef} />}
          {onFullscreen && <button className="fullscreen-button" onClick={onFullscreen}
            title={t(fullscreen ? '退出全屏 (F / Esc)' : '进入全屏 (F)')}
            aria-label={t(fullscreen ? '退出全屏' : '进入全屏')} aria-pressed={fullscreen}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
              <path d={fullscreen ? 'M3 8h5V3M16 3v5h5M21 16h-5v5M8 21v-5H3' : 'M8 3H3v5M16 3h5v5M21 16v5h-5M3 16v5h5'} />
            </svg>
          </button>}
        </div>
      </div>
      {onFullscreen && sortable && !fullscreen && <div className="diagram-actions">
        <div className="view-switch">{['方块', '柱状图'].map((name, i) =>
          <button key={name} className="mini" aria-pressed={bars === !!i} onClick={() => setBars(!!i)}>{t(name)}</button>)}</div>
      </div>}
      {fullscreenError && <p className="error" role="alert">{t(fullscreenError)}</p>}
      <div className="stage-viewport" ref={viewportRef} {...handlers} data-zoomed={zoom > 1} data-small={zoom < 1}
        style={{ '--canvas-zoom': zoom } as React.CSSProperties}>
        <div className="stage-content" ref={contentRef}>
        <div className="stage-canvas" ref={canvasRef} onScroll={syncHint}>
          {sortable && bars ? <Bars scene={scene} /> : scene.huffman ? <div className="graph-details-stage">
            <div className="graph-details-graph"><TreeGraphSvg scene={pathScene} compact onSelectVertex={setSelectedVertex}
              vertexLabels={new Map(scene.huffman.rows.map(({ id, symbol }) => [id, symbol]))} /></div>
            <div className="graph-details">
              <table aria-label={t("哈夫曼编码表")}>
                <caption>{t("哈夫曼编码 · WPL = ")}{scene.huffman.wpl}</caption>
                <thead><tr>{['字符', '权值', '编码', '深度', 'WPL 贡献'].map((label) => <th key={label} scope="col">{t(label)}</th>)}</tr></thead>
                <tbody>{scene.huffman.rows.map(({ id, symbol, weight, bits }) => <tr key={id} className={id === selectedVertex ? 'detail-updated' : undefined}>
                  <th scope="row"><button className="vertex-select" aria-label={t(`高亮字符 ${symbol} 的编码路径`)} aria-pressed={id === selectedVertex} onClick={() => setSelectedVertex(id)}>{t(symbol)}</button></th>
                  <td>{weight}</td><td><code>{t(bits)}</code></td><td>{bits.length}</td><td>{weight * bits.length}</td>
                </tr>)}</tbody>
              </table>
              <p className="graph-detail-note">{t("左边为 0，右边为 1。选择叶子或表中字符可高亮编码路径。")}</p>
            </div>
          </div> : scene.distanceMatrix || scene.primTable || scene.disjointSet ? <div className="graph-details-stage">
            <div className="graph-details-graph"><TreeGraphSvg scene={scene} compact /></div>
            <GraphDetails scene={scene} />
          </div> : scene.shortestPath ? <div className="shortest-path-stage">
            <div className="shortest-path-graph"><TreeGraphSvg scene={pathScene} compact onSelectVertex={setSelectedVertex} /></div>
            <ShortestPathTable data={scene.shortestPath} selected={selectedVertex} onSelect={setSelectedVertex} />
          </div> : scene.adjacency ? <div className="adjacency-stage">
            <div className="adjacency-graph"><TreeGraphSvg scene={scene} compact /></div>
            <div className="adjacency-table"><AdjacencySvg scene={scene} /></div>
          </div> : scene.aux?.layout === 'queue' ? <div className="tree-queue-stage">
            <div className="queue-tree"><TreeGraphSvg scene={scene} compact /></div>
            <div className="queue-side">
              <span className="aux-label">{t(scene.aux.label)}</span>
              <QueueSvg nodes={scene.aux.nodes} />
            </div>
          </div> : scene.aux?.layout === 'stack' || scene.aux?.layout === 'call-stack' ? <div className="bracket-stage">
            <div className={scene.kind === 'tree' ? 'stack-tree' : isTreeGraph ? 'stack-graph' : 'bracket-sequence'}>
              {isTreeGraph ? <TreeGraphSvg scene={scene} compact /> : <LinearSvg scene={scene} />}
            </div>
            <div className={scene.aux.layout === 'call-stack' ? 'bracket-stack call-stack-side' : 'bracket-stack'}>
              <span className="aux-label">{t(scene.aux.label)}</span>
              <StackSvg compact scene={{ kind: 'array', layout: scene.aux.layout, nodes: scene.aux.nodes, pointers: scene.aux.pointers, capacity: scene.aux.capacity ?? scene.aux.nodes.length }} />
            </div>
          </div> : isTreeGraph ? <TreeGraphSvg scene={scene} /> :
            scene.layout === 'stack' || scene.layout === 'call-stack' ? <StackSvg scene={scene} /> :
              scene.layout === 'ring-queue' ? <RingQueueSvg scene={scene} /> : <LinearSvg scene={scene} />}
        </div>
      {scene.aux && !scene.aux.layout && (
        <div className="aux-wrap">
          <span className="aux-label">{t(scene.aux.label)}</span>
          <div className="aux-row">
            {scene.aux.nodes.map((n, index) => {
              const c = COLOR[n.state ?? 'default'];
              return (
                <span
                  key={n.id}
                  className="aux-cell"
                  data-index={scene.parentPointers ? index + 1 : undefined}
                  style={{ background: c.fill, borderColor: c.stroke }}
                  title={t(n.label)}
                >
                  {t(n.value === '' ? '\u00a0' : n.value)}
                </span>
              );
            })}
          </div>
        </div>
      )}
          {scene.output && <div className="aux-wrap output-sequence" aria-label={t(scene.output.label)}>
            <span className="aux-label">{t(scene.output.label)}</span>
            <div className="aux-row">
              {scene.output.values.length ? scene.output.values.map((value, index) => <span className="output-item" key={index}>
                {index > 0 && <span aria-hidden="true">→</span>}
                <span className="aux-cell">{t(value)}</span>
              </span>) : <span className="aux-label">{t("尚未输出")}</span>}
            </div>
          </div>}
        </div>
        {hintRight && <span className="scroll-hint" aria-hidden="true" />}
      </div>
      <div className="legend">
        {scene.nodes.some(n => n.rbColor) ? <>
          <span className="legend-item"><i style={{background: '#ca3046'}} />{t('红结点')}</span>
          <span className="legend-item"><i style={{background: '#202b40'}} />{t('黑结点')}</span>
          <span className="legend-item"><i style={{border: '2px solid #2563eb'}} />{t('当前结点')}</span>
          {scene.nodes.some(n => n.rbDoubleBlack) && <span className="legend-item"><i style={{border: '3px double #d97706'}} />{t('双黑')}</span>}
          {scene.rbStatus && <span className="tree-status" data-valid={!scene.rbStatus.redRoot && !scene.rbStatus.redPair && scene.rbStatus.blackHeight !== null}>
            <span className="legend-item">{t('黑高')} · {scene.rbStatus.blackHeight ?? t('不一致')}</span>
            <span className="legend-item">{scene.rbStatus.redRoot ? t('根为红色') : scene.rbStatus.redPair ? t('连续红结点') :
              scene.rbStatus.blackHeight === null ? t('修复中') : t('红黑性质满足')}</span>
          </span>}
        </> : scene.avlStatus ? <>
          <span className="legend-item"><i style={{background: COLOR.active.fill, borderColor: COLOR.active.stroke}} />{t('当前结点')}</span>
          <span className="legend-item"><i style={{background: COLOR.found.fill, borderColor: COLOR.found.stroke}} />{t('根结点')}</span>
          <span className="legend-item"><i style={{background: COLOR.min.fill, borderColor: COLOR.min.stroke}} />{t('失衡结点')}</span>
          <span className="tree-status" data-valid={scene.avlStatus.balanced}>
            <span className="legend-item">{t('树高')} · {scene.avlStatus.height}</span>
            <span className="legend-item">{t(scene.avlStatus.balanced ? '已平衡' : '待调整')}</span>
          </span>
        </> : scene.parentPointers ? <>
          <span className="legend-item"><i style={{background: COLOR.sorted.fill, borderColor: COLOR.sorted.stroke}} />{t('集合代表')}</span>
          <span className="legend-item"><i style={{background: COLOR.active.fill, borderColor: COLOR.active.stroke}} />{t('当前结点')}</span>
          <span className="legend-item">{t('箭头指向父结点')}</span>
        </> : scene.huffman ? <>
          <span className="legend-item"><i style={{ background: EDGE_COLOR.active }} />{t("所选编码路径")}</span>
        </> : scene.distanceMatrix ? <>
          <span className="legend-item"><i style={{ background: COLOR.active.fill, borderColor: COLOR.active.stroke }} />{t("中转顶点／D[i][k]")}</span>
          <span className="legend-item"><i style={{ background: COLOR.min.fill, borderColor: COLOR.min.stroke }} />D[k][j]</span>
          <span className="legend-item"><i style={{ borderColor: EDGE_COLOR.active }} />{t("目标 D[i][j]")}</span>
          <span className="legend-item"><i style={{ background: COLOR.insert.fill, borderColor: COLOR.insert.stroke }} />{t("本步更新")}</span>
        </> : scene.primTable || scene.disjointSet ? <>
          <span className="legend-item"><i style={{ background: EDGE_COLOR.tree }} />{t("已选生成树边")}</span>
          <span className="legend-item"><i style={{ background: EDGE_COLOR.candidate }} />{t("候选边／最小候选")}</span>
          <span className="legend-item"><i style={{ background: EDGE_COLOR.active }} />{t("正在考察")}</span>
          <span className="legend-item"><i style={{ background: COLOR.insert.fill, borderColor: COLOR.insert.stroke }} />{t(scene.primTable ? '本轮刷新' : '合并分量')}</span>
          {scene.disjointSet && <span className="legend-item"><i style={{ background: COLOR.delete.fill, borderColor: COLOR.delete.stroke }} />{t("同分量成环")}</span>}
        </> : scene.shortestPath ? <>
          <span className="legend-item"><i style={{ background: COLOR.found.fill, borderColor: COLOR.found.stroke }} />{t("距离已确定")}</span>
          <span className="legend-item"><i style={{ background: COLOR.active.fill, borderColor: COLOR.active.stroke }} />{t("待确定顶点")}</span>
          <span className="legend-item"><i style={{ background: COLOR.insert.fill, borderColor: COLOR.insert.stroke }} />{t("本步更新")}</span>
          <span className="legend-item"><i style={{ background: EDGE_COLOR.active }} />{t("所选路径")}</span>
        </> : scene.graphTrace === 'topology' ? <>
          <span className="legend-item"><i style={{ background: EDGE_COLOR.default }} />{t("未删除的依赖边（实线）")}</span>
          <span className="legend-item"><i style={{ background: 'transparent', borderColor: EDGE_COLOR.removed, borderStyle: 'dashed' }} />{t("已删除的依赖边（虚线）")}</span>
          <span className="legend-item"><i style={{ background: COLOR.active.fill, borderColor: COLOR.active.stroke }} />{t("待输出顶点")}</span>
          <span className="legend-item"><i style={{ background: COLOR.sorted.fill, borderColor: COLOR.sorted.stroke }} />{t("已输出顶点")}</span>
          <span className="legend-item"><i style={{ background: COLOR.insert.fill, borderColor: COLOR.insert.stroke }} />{t("新入栈")}</span>
        </> : scene.graphTrace ? <>
          <span className="legend-item"><i style={{ background: COLOR.found.stroke }} />{t(scene.graphTrace === 'adjacency' ? '已挂接的方向' : '首次访问路径')}</span>
          <span className="legend-item"><i style={{ background: COLOR.found.fill, borderColor: COLOR.found.stroke }} />{t(scene.graphTrace === 'adjacency' ? '已写入邻接表' : '已标记访问')}</span>
          <span className="legend-item"><i style={{ background: EDGE_COLOR.active }} />{t("正在考察或处理")}</span>
          {scene.aux?.layout === 'call-stack' && <span className="legend-item"><i style={{ background: COLOR.active.fill, borderColor: COLOR.active.stroke }} />{t("当前调用")}</span>}
          {scene.aux?.layout === 'queue' && <>
            <span className="legend-item"><i style={{ background: COLOR.active.fill, borderColor: COLOR.active.stroke }} />{t("当前队头")}</span>
            <span className="legend-item"><i style={{ background: COLOR.insert.fill, borderColor: COLOR.insert.stroke }} />{t("新入队")}</span>
          </>}
        </> : <>
        {isTreeGraph
          ? [
              <span key="e-tree" className="legend-item">
                <i style={{ background: '#2C3E50', borderColor: '#2C3E50' }} />{t("已确定的边")}</span>,
              <span key="e-act" className="legend-item">
                <i style={{ background: '#225EFC', borderColor: '#225EFC' }} />{t("正在考察")}</span>,
              <span key="e-cand" className="legend-item">
                <i style={{ background: '#F99000', borderColor: '#F99000' }} />{t("候选边")}</span>,
            ]
          : null}
        {LEGEND.map((l) => (
          <span key={l.state} className="legend-item">
            <i style={{ background: COLOR[l.state].fill, borderColor: COLOR[l.state].stroke }} />
            {t(l.state === 'active' && scene.aux?.layout === 'call-stack' ? '当前调用' : l.state === 'sorted' && scene.output && scene.kind === 'tree' ? '已访问' : l.text)}
          </span>
        ))}
        </>}
      </div>
      {fullscreenControls && <div className="stage-fullscreen-controls">{t(fullscreenControls)}</div>}
    </div>
  );
});

function ShortestPathTable({ data, selected, onSelect }: {
  data: NonNullable<Scene['shortestPath']>; selected: string | null; onSelect: (id: string) => void;
}) {
  const t = useTranslate();
  const row = data.rows.find(({ id }) => id === selected);
  const vertex = (id: string) => data.rows.find((item) => item.id === id)?.vertex ?? id;
  return <div className="shortest-path-table">
    <table aria-label={t("Dijkstra 计算表")}>
      <caption>{t("源点 ")}{t(vertex(data.source))}{t(" · 点击顶点查看路径")}</caption>
      <thead><tr><th scope="col">{t("顶点")}</th><th scope="col">{t("距离")}</th><th scope="col">{t("前驱")}</th><th scope="col">{t("已确定")}</th></tr></thead>
      <tbody>{data.rows.map((item) => <tr key={item.id} data-vertex={item.vertex} className={item.changed ? 'path-row-updated' : undefined}>
        <th scope="row"><button className="vertex-select" aria-label={t(`查看 ${item.vertex} 的路径`)} aria-pressed={selected === item.id} onClick={() => onSelect(item.id)}>{t(item.vertex)}</button></th>
        <td>{item.distance ?? '∞'}</td><td>{t(item.predecessor ?? '—')}</td><td>{t(item.settled ? '是' : '否')}</td>
      </tr>)}</tbody>
    </table>
    <div className="path-detail" aria-live="polite" aria-label={t("所选路径")}>
      {t(!row ? '点击图中顶点或表中按钮，可查看当前步骤的路径。' : row.distance === null
        ? data.complete ? `${vertex(data.source)} 无法到达 ${row.vertex}，没有路径。` : `当前尚未发现通往 ${row.vertex} 的路径。`
        : <>{t(row.settled ? '已确定的最短路径' : '当前候选路径（尚未确定最短）')}：<br />{t(row.path.map(vertex).join(' → '))}<br />{t("距离：")}{row.distance}</>)}
    </div>
  </div>;
}

function SubtreeOutlines({ edges, points, focus }: {
  edges: SceneEdge[]; points: Record<string, LayoutPoint>; focus: NonNullable<Scene['subtrees']>;
}) {
  const t = useTranslate();
  const descendants = (id: string): LayoutPoint[] => [points[id], ...edges.filter((edge) => edge.from === id).flatMap((edge) => descendants(edge.to))];
  const pad = NODE_R + 5;
  return edges.filter((edge) => edge.from === focus.root && edge.side).map((edge) => {
    const slots = descendants(edge.to);
    const x = Math.min(...slots.map((point) => point.x)) - pad;
    const y = Math.min(...slots.map((point) => point.y)) - pad;
    const w = Math.max(...slots.map((point) => point.x)) + pad - x;
    const h = Math.max(...slots.map((point) => point.y)) + pad - y;
    const active = edge.side === focus.active;
    const color = active ? 'var(--accent)' : 'var(--muted)';
    const label = edge.side === 'left' ? 'L · 左子树' : 'R · 右子树';
    return <g key={edge.to}>
      <title>{t(label)}</title>
      <rect x={x} y={y} width={w} height={h} rx={8} fill={active ? 'var(--accent-soft)' : 'none'}
        stroke={color} strokeWidth={active ? 2 : 1} strokeDasharray={active ? undefined : '4 3'} />
      <text x={x + w / 2} y={y - 6} textAnchor="middle" fill={color} fontSize="12" fontWeight="600">{edge.side === 'left' ? 'L' : 'R'}</text>
    </g>;
  });
}

/** 树 / 图：圆形结点 + 带状态的边，坐标由 layout 统一给出。 */
export function TreeGraphSvg({ scene, compact = false, onSelectVertex, onDragVertex, selectionLabel, vertexLabels, label = '当前步骤的树 / 图状态' }: {
  onDragVertex?: (id: string, point: LayoutPoint) => void;
  scene: Scene; compact?: boolean; onSelectVertex?: (id: string) => void; selectionLabel?: string; vertexLabels?: Map<string, string>; label?: string;
}) {
  const t = useTranslate();
  const markerId = useId();
  const markerUrl = (suffix: string) => `url(#${markerId}-${suffix})`;
  const edges: SceneEdge[] = scene.edges ?? [];
  const isTree = scene.kind === 'tree';
  const lay = isTree
    ? layoutTree(scene.nodes, edges, { nodeR: NODE_R, forest: scene.parentPointers, centered: !!scene.avlStatus, levelH: scene.rbStatus || scene.avlStatus ? 102 : undefined, leafGap: scene.rbStatus || scene.avlStatus ? 78 : undefined })
    : layoutGraph(scene.nodes, { nodeR: NODE_R });
  const points = Object.values(lay.points);
  const padding = scene.rbStatus || scene.avlStatus ? 48 : NODE_R + (scene.nodes.some(({ label, badge }) => label || badge) ? 24 : 12);
  const drag = useRef<{ id: string; x: number; y: number; moved: boolean }>();
  const crop = compact && !onDragVertex && points.length > 0;
  const left = crop ? Math.min(...points.map(({ x }) => x)) - padding : 0;
  const top = crop ? Math.min(...points.map(({ y }) => y)) - padding : 0;
  const width = crop ? Math.max(...points.map(({ x }) => x)) + padding - left : lay.width;
  const height = crop ? Math.max(...points.map(({ y }) => y)) + padding - top : lay.height;

  return (
    <svg
      style={compact ? undefined : { '--fit-width': Math.min(width, Math.max(260, width * .72)) + 'px' } as React.CSSProperties}
      viewBox={`${left} ${top} ${width} ${height}`}
      width={compact ? width : '100%'}
      role="img"
      aria-label={t(label)}
    >
      <defs>
        <marker id={`${markerId}-default`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M2 1L8 5L2 9" fill="none" stroke="#2C3E50" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </marker>
        <marker id={`${markerId}-blue`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M2 1L8 5L2 9" fill="none" stroke="#225EFC" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </marker>
        <marker id={`${markerId}-amber`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M2 1L8 5L2 9" fill="none" stroke="#F99000" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </marker>
        {scene.graphTrace === 'topology' && <marker id={`${markerId}-removed`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M2 1L8 5L2 9" fill="none" stroke={EDGE_COLOR.removed} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </marker>}
        {scene.graphTrace && <marker id={`${markerId}-path`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M2 1L8 5L2 9" fill="none" stroke={COLOR.found.stroke} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </marker>}
      </defs>

      {isTree && scene.subtrees && <SubtreeOutlines edges={edges} points={lay.points} focus={scene.subtrees} />}

      {edges.map((e, i) => {
        const a = lay.points[scene.parentPointers ? e.to : e.from];
        const b = lay.points[scene.parentPointers ? e.from : e.to];
        if (!a || !b) return null;
        const st = e.state ?? 'default';
        const markedPath = scene.graphTrace && st === 'tree';
        const stroke = markedPath ? COLOR.found.stroke : EDGE_COLOR[st];
        const dashed = st === 'candidate' || st === 'reject' || st === 'removed';
        const marker =
          e.directed || isTree || e.bidirectional
            ? markerUrl(markedPath ? 'path' : st === 'removed' ? 'removed' : st === 'active' ? 'blue' : st === 'candidate' ? 'amber' : 'default')
            : undefined;
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        // 把路径箭头停在顶点外沿，避免箭头被后画的圆形顶点盖住。
        const inset = (scene.parentPointers || markedPath || e.directed || scene.graphTrace === 'topology' || scene.shortestPath) && marker && length > 0 ? Math.min(NODE_R + 3, length / 3) / length : 0;
        // 两条反向边有各自的箭头和权值，沿各自方向的法线错开。
        const paired = length > 0 && e.directed && edges.some((other) =>
          other.directed && other.from === e.to && other.to === e.from);
        const offsetX = paired && length ? -(b.y - a.y) * 14 / length : 0;
        const offsetY = paired && length ? (b.x - a.x) * 14 / length : 0;
        const mx = (a.x + b.x) / 2 + offsetX;
        const my = (a.y + b.y) / 2 + offsetY;
        return (
          <g key={`${e.from}>${e.to}-${i}`}>
            <line
              data-edge={isTree ? "tree" : st === "active" || st === "tree" ? "lit" : "idle"}
              pathLength={!isTree && !dashed ? 1 : undefined}
              x1={a.x + offsetX + (e.bidirectional ? (b.x - a.x) * inset : 0)}
              y1={a.y + offsetY + (e.bidirectional ? (b.y - a.y) * inset : 0)}
              x2={b.x + offsetX - (b.x - a.x) * inset}
              y2={b.y + offsetY - (b.y - a.y) * inset}
              stroke={stroke}
              strokeWidth={st === 'active' || markedPath ? 2.4 : 1.6}
              strokeDasharray={dashed ? '5 4' : undefined}
              markerEnd={marker}
              markerStart={e.bidirectional ? marker : undefined}
              style={{ transition: 'stroke 300ms ease, stroke-width 300ms ease' }}
            />
            {e.label && (
              <>
                <rect
                  x={mx - 11}
                  y={my - 9}
                  width={22}
                  height={17}
                  rx={4}
                  fill="#FFFFFF"
                  opacity={0.92}
                />
                <text x={mx} y={my + 3} textAnchor="middle" fontSize="11" fill="#5F5E5A" fontFamily="monospace">
                  {t(e.label)}
                </text>
              </>
            )}
          </g>
        );
      })}

      {scene.nodes.map((n) => {
        const p = lay.points[n.id];
        if (!p) return null;
        const select = !vertexLabels || vertexLabels.has(n.id) ? onSelectVertex : undefined;
        const c = scene.graphTrace && n.state === 'visited' ? COLOR.found : COLOR[n.state ?? 'default'];
        return (
          <g key={n.id} role={select ? 'button' : undefined} tabIndex={select ? 0 : undefined}
            aria-label={selectionLabel ? t(selectionLabel) + ' ' + n.value : t(select ? `查看 ${vertexLabels?.get(n.id) ?? n.value} 的路径` : undefined)}
            onPointerDown={onDragVertex ? event => {
              if (!event.isPrimary || event.button !== 0) return;
              drag.current = { id: n.id, x: event.clientX, y: event.clientY, moved: false };
              event.currentTarget.setPointerCapture(event.pointerId);
            } : undefined}
            onPointerMove={onDragVertex ? event => {
              const d = drag.current;
              const matrix = event.currentTarget.ownerSVGElement?.getScreenCTM();
              if (!d || d.id !== n.id || !matrix || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
              if (!d.moved && Math.hypot(event.clientX-d.x, event.clientY-d.y) < 5) return;
              d.moved = true;
              const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
              const clamp = (v: number, size: number) => Math.max(40, Math.min(size - 40, v));
              const next = { x: clamp(point.x, width), y: clamp(point.y, height) };
              if (points.every(q => q === p || Math.hypot(q.x-next.x, q.y-next.y) > NODE_R * 2 + 4))
                onDragVertex(n.id, next);
            } : undefined}
            onClick={select ? e => { if (!e.detail || !drag.current?.moved) select(n.id); } : undefined}
            onKeyDown={select ? (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); select(n.id); } } : undefined}
            style={{ touchAction: onDragVertex ? 'none' : undefined, cursor: onDragVertex ? 'grab' : select ? 'pointer' : undefined, transform: `translate(${p.x}px, ${p.y}px)`, transition: onDragVertex ? 'none' : 'transform 340ms cubic-bezier(0.22, 0.8, 0.2, 1)' }}>
            {n.rbDoubleBlack && <g fill="none" stroke="#d97706" strokeWidth="2">
              <circle r="29" /><circle r="33" />
            </g>}
            {n.treeTurn && <path transform={n.treeTurn === 'left' ? 'scale(-1 1)' : undefined}
              d="M-29 -14 A32 32 0 0 1 29 -14 L19 -18 M29 -14 L30 -25"
              stroke="#2563eb" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />}
            {n.rbColor && n.state === 'active' && <circle r={NODE_R + 4} fill="none" stroke="#2563eb" strokeWidth="2.5" />}
            <circle data-rb-color={n.rbColor} r={NODE_R} strokeWidth="1.4" style={{ fill: n.rbColor ? (n.rbColor === 'red' ? '#ca3046' : '#202b40') : c.fill, stroke: n.rbColor ? 'none' : c.stroke, transition: 'fill 200ms ease, stroke 200ms ease' }} />
            <text
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={n.value.length > 2 ? 12 : 14}
              fontFamily="monospace"
              fill={n.rbColor ? '#fff' : '#2C2C2A'}
            >
              {t(n.value)}
            </text>
            {n.rbColor && n.label && <g transform="translate(0 36)">
              <rect x="-28" y="-9" width="56" height="18" rx="6" fill="#e0eaff" />
              <text textAnchor="middle" dominantBaseline="central" fontSize="11" fill="#1944a3">{t(n.label)}</text>
            </g>}
            {scene.avlStatus && n.label && <g transform="translate(0 34)">
              <rect x="-19" y="-8" width="38" height="16" rx="5" fill={n.state === 'min' ? '#faeeda' : '#e6eef9'} />
              <text textAnchor="middle" dominantBaseline="central" fontSize="11" fontFamily="monospace"
                fill={n.state === 'min' ? '#8c5105' : '#334969'}>{n.label}</text>
            </g>}
            {!scene.avlStatus && !n.rbColor && n.label && (
              <text y={NODE_R + 15} textAnchor="middle" fontSize="11" fill="#993C1D" fontFamily="monospace">
                {t(n.label)}
              </text>
            )}
            {n.badge && (
              <text y={n.treeTurn ? -38 : -NODE_R - 8} textAnchor="middle" fontSize="11" fill="#3C3489" fontFamily="monospace">
                {t(n.badge)}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

function AdjacencySvg({ scene }: { scene: Scene }) {
  const t = useTranslate();
  const arrowId = useId();
  const rows = scene.adjacency ?? [];
  const names = new Map(scene.nodes.map(({ id, value }) => [id, value]));
  const degrees = scene.nodes.map(({ id }) => (scene.edges ?? []).filter(({ from, to }) => from === id || to === id).length);
  const slotWidth = 70;
  const stepWidth = 92;
  const startX = 98;
  const width = startX + Math.max(1, ...degrees) * stepWidth + 52;
  const height = 42 + rows.length * 46;
  const arrow = `url(#${arrowId})`;

  return <svg className="adjacency-svg" viewBox={`0 0 ${width} ${height}`} width={width} role="img" aria-label={t("邻接表，顶点指向邻接结点链，链尾为 NULL")}>
    <defs><marker id={arrowId} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M2 1L9 5L2 9" fill="none" stroke="var(--muted)" strokeWidth="1.5" />
    </marker></defs>
    <text x={42} y={20} textAnchor="middle" fontSize="12" fill="var(--muted)">{t("顶点表")}</text>
    <text x={startX} y={20} fontSize="12" fill="var(--muted)">{t("邻接结点链（头插法）")}</text>
    {rows.map((row, index) => {
      const y = 36 + index * 46;
      const center = y + 15;
      const color = COLOR[row.active ? 'active' : 'default'];
      const chain = row.neighbors.map((id) => names.get(id)).join(' → ');
      return <g key={row.vertex}>
        <title>{t(`${names.get(row.vertex)} → ${chain ? `${chain} → ` : ''}NULL`)}</title>
        <rect x={16} y={y} width={52} height={30} rx={4} fill={color.fill} stroke={color.stroke} />
        <text x={42} y={center} textAnchor="middle" dominantBaseline="central" fontSize="14" fill="var(--text)">{t(names.get(row.vertex))}</text>
        <path d={`M70 ${center} H${startX - 4}`} fill="none" stroke="var(--muted)" strokeWidth="1.5" markerEnd={arrow} />
        {row.neighbors.map((neighbor, position) => {
          const x = startX + position * stepWidth;
          const inserted = neighbor === row.inserted;
          const style = COLOR[inserted ? 'insert' : 'default'];
          return <g key={neighbor}>
            <rect x={x} y={y} width={slotWidth} height={30} rx={4} fill={style.fill} stroke={style.stroke} />
            <path d={`M${x + 48} ${y} V${y + 30}`} stroke={style.stroke} />
            <text x={x + 24} y={center} textAnchor="middle" dominantBaseline="central" fontSize="14" fill="var(--text)">{t(names.get(neighbor))}</text>
            <path d={`M${x + 58} ${center} H${x + stepWidth - 4}`} fill="none" stroke="var(--muted)" strokeWidth="1.5" markerEnd={arrow} />
          </g>;
        })}
        <text x={startX + row.neighbors.length * stepWidth} y={center} dominantBaseline="central" fontSize="12" fontFamily="monospace" fill="var(--muted)">NULL</text>
      </g>;
    })}
  </svg>;
}

function QueueSvg({ nodes }: { nodes: Scene['nodes'] }) {
  const t = useTranslate();
  const width = 220;
  const top = 46;
  const rowHeight = 36;
  const bottom = top + Math.max(3, nodes.length) * rowHeight;
  return <svg className="queue-svg" viewBox={`54 0 ${width - 42} ${bottom + 40}`} width={width - 54} role="img" aria-label={t(`待访问队列，队头到队尾为 ${nodes.map(({ value }) => value).join('、') || '空'}`)}>
    <text x={width / 2} y={24} textAnchor="middle" fontSize="12" fill="var(--muted)">{t("↑ 队头出队")}</text>
    <path d={`M66 ${top} V${bottom} M154 ${top} V${bottom}`} fill="none" stroke="var(--muted)" strokeWidth="2" />
    {nodes.map((node, index) => {
      const y = top + index * rowHeight;
      const color = COLOR[node.state ?? 'default'];
      const label = nodes.length === 1 ? '头 / 尾' : index === 0 ? '队头' : index === nodes.length - 1 ? '队尾' : '';
      return <g key={node.id}>
        <rect x={72} y={y + 2} width={76} height={rowHeight - 4} rx={4} fill={color.fill} stroke={color.stroke} />
        <text x={width / 2} y={y + rowHeight / 2} textAnchor="middle" dominantBaseline="central" fontSize="15" fontFamily="monospace" fill="var(--text)">{t(node.value)}</text>
        {label && <text x={162} y={y + rowHeight / 2} dominantBaseline="central" fontSize="12" fill="var(--accent)">{t(label)}</text>}
      </g>;
    })}
    {nodes.length === 0 && <text x={width / 2} y={(top + bottom) / 2} textAnchor="middle" fontSize="13" fill="var(--muted)">{t("空队列")}</text>}
    <text x={width / 2} y={bottom + 24} textAnchor="middle" fontSize="12" fill="var(--muted)">{t("↑ 队尾入队")}</text>
  </svg>;
}

function StackSvg({ scene, compact = false }: { scene: Scene; compact?: boolean }) {
  const t = useTranslate();
  const callStack = scene.layout === 'call-stack';
  const width = callStack ? 480 : 360;
  const opening = 48;
  const slotHeight = 32;
  const slotWidth = callStack ? 180 : 96;
  const left = (width - slotWidth) / 2;
  const right = left + slotWidth;
  const wallGap = 6;
  const capacity = scene.capacity ?? scene.nodes.length;
  const bottom = opening + capacity * slotHeight;
  const height = bottom + 42;
  const top = scene.pointers?.[0]?.index ?? null;
  const slotY = (index: number) => bottom - (index + 1) * slotHeight;
  const topY = top === null ? null : slotY(top) + slotHeight / 2;

  return (
    <svg className="stack-svg" viewBox={compact ? `${callStack ? '104 0 340' : '90 0 270'} ${height}` : `0 0 ${width} ${height}`} width={compact ? callStack ? 340 : 270 : '100%'} height={height} role="img"
      aria-label={t(callStack ? `递归调用栈，当前 ${top === null ? '空' : scene.nodes[top].value}` : top === null ? `顺序栈，容量 ${capacity}，空栈，top 等于负一` : `顺序栈，容量 ${capacity}，栈顶下标 ${top}`)}>
      <text x={width / 2} y={26} textAnchor="middle" fontSize="13" fill="var(--muted)">{t(callStack ? '递归调用 ↓ 压栈 · 返回 ↑ 出栈' : '↓ 入栈 · ↑ 出栈')}</text>
      <text x={left - 25} y={opening - 7} textAnchor="middle" fontSize="11" fill="var(--muted)">{t(callStack ? '层数' : '下标')}</text>
      <path d={`M${left - wallGap} ${opening} V${bottom} H${right + wallGap} V${opening}`}
        fill="none" stroke="var(--muted)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      {Array.from({ length: capacity }, (_, index) => {
        const cell = scene.nodes[index];
        const y = slotY(index);
        const occupied = cell?.value !== undefined && cell.value !== '';
        const color = COLOR[cell?.state ?? 'default'];
        return <g key={cell?.id ?? index}>
          <rect x={left} y={y + 2} width={slotWidth} height={slotHeight - 4} rx={4}
            fill={occupied ? color.fill : 'none'} stroke={occupied ? color.stroke : 'var(--faint)'}
            strokeDasharray={occupied ? undefined : '3 3'} />
          <text x={left - 25} y={y + slotHeight / 2} dominantBaseline="central" textAnchor="middle"
            fontSize="12" fontFamily="monospace" fill="var(--muted)">{callStack ? index + 1 : index}</text>
          {occupied && <text x={width / 2} y={y + slotHeight / 2} dominantBaseline="central" textAnchor="middle"
            fontSize="15" fontFamily="monospace" fill="var(--text)">{t(cell.value)}</text>}
        </g>;
      })}
      {topY === null ? (
        <text x={right + 24} y={bottom + 23} fontSize="12" fill="var(--muted)">{t(callStack ? '调用栈为空' : 'top = -1（空栈）')}</text>
      ) : (
        <g>
          <path d={`M${right + 38} ${topY} H${right + 3} m5 -4 l-5 4 5 4`}
            fill="none" stroke="var(--accent)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          <text x={right + 44} y={topY} dominantBaseline="central" fontSize="13" fill="var(--accent)">{t(callStack ? '当前调用' : `top = ${top}`)}</text>
        </g>
      )}
      <text x={width / 2} y={bottom + 23} textAnchor="middle" fontSize="12" fill="var(--muted)">{t("栈底")}</text>
    </svg>
  );
}

function RingQueueSvg({ scene }: { scene: Scene }) {
  const t = useTranslate();
  const markerId = useId();
  const width = 420;
  const height = 346;
  const centerX = width / 2;
  const centerY = 165;
  const radius = 92;
  const stepAngle = 2 * Math.PI / scene.nodes.length;
  const point = (angle: number, distance: number) => ({
    x: Math.round(centerX + Math.cos(angle) * distance),
    y: Math.round(centerY + Math.sin(angle) * distance),
  });
  const marker = (suffix: string) => `url(#${markerId}-${suffix})`;

  return (
    <svg className="ring-queue-svg" viewBox={`0 0 ${width} ${height}`} width="100%" height={height} role="img" aria-label={t("循环队列，槽位顺时针排列")}>
      <defs>
        {['default', 'accent'].map((style) => (
          <marker key={style} id={`${markerId}-${style}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M2 1L9 5L2 9" fill="none" stroke={style === 'accent' ? 'var(--accent)' : 'var(--muted)'} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </marker>
        ))}
      </defs>
      {scene.nodes.map((node, index) => {
        const angle = index * stepAngle - Math.PI / 2;
        const slot = point(angle, radius);
        const subscript = point(angle, radius - 36);
        const start = point(angle + stepAngle * 0.32, radius);
        const end = point(angle + stepAngle * 0.68, radius);
        const isWrap = index === scene.nodes.length - 1;
        const pointers = scene.pointers?.filter((pointer) => pointer.index === index).map((pointer) => pointer.label) ?? [];
        const pointerStart = point(angle, radius + 41);
        const pointerEnd = point(angle, radius + 25);
        const label = point(angle, radius + 50);
        const color = COLOR[node.state ?? 'default'];

        return <g key={node.id}>
          <path d={`M${start.x} ${start.y} A${radius} ${radius} 0 0 1 ${end.x} ${end.y}`} fill="none"
            stroke={isWrap ? 'var(--accent)' : 'var(--muted)'} strokeWidth="1.5" markerEnd={marker(isWrap ? 'accent' : 'default')} />
          <circle cx={slot.x} cy={slot.y} r={21}
            fill={node.value === '' ? 'none' : color.fill} stroke={node.value === '' ? 'var(--faint)' : color.stroke}
            strokeDasharray={node.value === '' ? '3 3' : undefined} />
          <text x={slot.x} y={slot.y} textAnchor="middle" dominantBaseline="central" fontSize="15" fontFamily="monospace" fill="var(--text)">{t(node.value)}</text>
          <text x={subscript.x} y={subscript.y} textAnchor="middle" dominantBaseline="central" fontSize="12" fontFamily="monospace" fill="var(--muted)">{index}</text>
          {pointers.length > 0 && <g>
            <path d={`M${pointerStart.x} ${pointerStart.y} L${pointerEnd.x} ${pointerEnd.y}`} fill="none" stroke="var(--accent)" strokeWidth="1.5" markerEnd={marker('accent')} />
            <text x={label.x} y={label.y} textAnchor="middle" dominantBaseline="central" fontSize="12" fontFamily="monospace" fill="var(--accent)">{t(pointers.join(' · '))}</text>
          </g>}
        </g>;
      })}
      <text x={centerX} y={centerY} textAnchor="middle" dominantBaseline="central" fontSize="13" fill="var(--muted)">{t("顺时针回绕")}</text>
      <text x={centerX} y={height - 12} textAnchor="middle" fontSize="12" fill="var(--muted)">{t("front 出队 · rear 入队")}</text>
    </svg>
  );
}

function ListArrows({ scene, links, x0, y, cellWidth, cellHeight, gap, arrow }: {
  scene: Scene; links: ListLink[]; x0: number; y: number; cellWidth: number; cellHeight: number; gap: number; arrow: string;
}) {
  const t = useTranslate();
  const indices = new Map(scene.nodes.map((node, index) => [node.id, index]));
  const stepWidth = cellWidth + gap;
  const bottom = y + cellHeight;
  const doubly = links.some(({ field }) => field === 'prior');

  return <g>
    {doubly && <text x={x0} y={20} fontSize="12" fill="#5F5E5A">next → · ← prior</text>}
    {links.map(({ from, to, field }) => {
      const fromIndex = indices.get(from);
      const toIndex = to === null ? undefined : indices.get(to);
      if (fromIndex === undefined || (to !== null && toIndex === undefined)) return null;
      const fromX = x0 + fromIndex * stepWidth;
      const isPrior = field === 'prior';
      const startX = fromX + cellWidth * (isPrior && to === null ? 0.28 : 0.72);
      const title = `${scene.nodes[fromIndex].value}.${field} → ${toIndex === undefined ? 'NULL' : scene.nodes[toIndex].value}`;
      let path: string;
      if (toIndex === undefined) {
        path = `M${startX} ${bottom + 3} V${bottom + gap}`;
      } else {
        const toX = x0 + toIndex * stepWidth;
        const right = fromIndex < toIndex;
        if (Math.abs(fromIndex - toIndex) === 1) {
          const lineY = y + cellHeight * (doubly ? (isPrior ? 0.68 : 0.32) : 0.5);
          path = right
            ? `M${fromX + cellWidth + 3} ${lineY} H${toX - 3}`
            : `M${fromX - 3} ${lineY} H${toX + cellWidth + 3}`;
        } else {
          const laneY = bottom + gap * (isPrior ? 3 : 2);
          const endX = toX + cellWidth * 0.28;
          path = `M${startX} ${bottom + 3} V${laneY} H${endX} V${bottom + 3}`;
        }
      }
      return <g key={`${from}:${field}`}>
        <title>{t(title)}</title>
        <path data-link={to ?? "NULL"} d={path} fill="none" stroke="#5F5E5A" strokeWidth="1.5" strokeLinejoin="round" markerEnd={arrow} />
        {to === null && <text x={startX} y={bottom + gap + 14} textAnchor="middle" fontSize="11" fill="#5F5E5A" fontFamily="monospace">NULL</text>}
      </g>;
    })}
  </g>;
}

function listPointerColor(label: string) {
  if (label === 'head') return '#1746A2';
  if (label === 'tail') return '#9A3412';
}

/** 数组 / 链表：按固定步长排列；cols > 1 时折成二维网格（矩阵、哈希表）。 */
function Bars({ scene }: { scene: Scene }) {
  const t = useTranslate();
  const values = scene.nodes.map(n => Number(n.value));
  const low = Math.min(0, ...values);
  const high = Math.max(0, ...values);
  const scale = 154 / (high - low || 1);
  const baseline = 50 + high * scale;
  const pitch = 64;
  const width = Math.max(560, values.length * pitch + 24);
  return <svg className="bar-view" style={{ '--fit-width': Math.max(320, values.length * 50) + 'px' } as React.CSSProperties} viewBox={`0 0 ${width} 252`} width="100%" role="img" aria-label={t('柱状图')}>
    <line x1="10" x2={width - 10} y1={baseline} y2={baseline} stroke="#8996ac" />
    {scene.nodes.map((n, i) => {
      const value = values[i];
      const x = (width - pitch * values.length) / 2 + pitch * (i + .5);
      const y = baseline - value * scale;
      const color = COLOR[n.state ?? 'default'];
      const pointers = scene.pointers?.filter(p => p.index === i).map(p => t(p.label));
      return <g key={n.id} transform={`translate(${x} 0)`} textAnchor="middle" fontSize="13" fill="#2c3e50">
        <text y="19" fill="#534ab7">{pointers?.join(' ')}</text>
        <g data-cell={n.id} data-x={x}>
          <rect x="-22" width="44" rx="3" y={Math.min(y, baseline)} height={Math.max(2, Math.abs(value * scale))}
            fill={color.fill} stroke={color.stroke} strokeWidth="2"/>
          <text y={y + (value < 0 ? 17 : -8)} fontWeight="600">{n.value}</text>
        </g>
        <text y="243" fill="#5f7080">{i}</text>
      </g>;
    })}
  </svg>;
}

function LinearSvg({ scene }: { scene: Scene }) {
  const t = useTranslate();
  const arrowId = useId();
  const arrow = `url(#${arrowId})`;
  const stringMatch = scene.layout === 'string-match';
  const matrix = scene.layout === 'matrix';
  const stackSequence = scene.aux?.layout === 'stack';
  const cw = matrix || stackSequence ? 48 : stringMatch ? 30 : 62;
  const cellHeight = matrix || stackSequence ? 36 : stringMatch ? 34 : 44;
  const gap = matrix || stackSequence ? 8 : stringMatch ? 3 : 18;
  const boundaryPointers = (scene.pointers ?? []).filter((p) => p.outside !== undefined);
  const x0 = boundaryPointers.length ? 76 : matrix ? 78 : stackSequence ? 16 : stringMatch ? 62 : 34;
  const cols = scene.cols && scene.cols > 0 ? scene.cols : Math.max(scene.nodes.length, scene.capacity ?? 0, 1);
  const rows = Math.max(1, Math.ceil(scene.nodes.length / cols));
  const grid = rows > 1;
  const rowH = matrix ? 52 : stringMatch ? 78 : 104;
  const y0 = stackSequence ? 46 : grid ? 46 : 76;
  const height = stackSequence ? 116 : matrix ? y0 + (rows - 1) * rowH + cellHeight + 24 : grid ? 46 + rows * rowH : 200;
  const width = stackSequence ? x0 * 2 + cols * (cw + gap) - gap : matrix ? x0 + cols * (cw + gap) - gap + 24 : Math.max(560, x0 * 2 + cols * (cw + gap));
  const detached = new Set(scene.detached ?? []);
  const nullPointers = (scene.pointers ?? []).filter((p) => p.index === null && p.outside === undefined).map((p) => p.label);
  const isList = scene.kind === 'list';
  const isCircular = isList && scene.circular;
  const listLinks = isList ? scene.listLinks : undefined;
  const showIndex = !grid;

  return (
    <svg className={matrix ? 'matrix-svg' : undefined} viewBox={`0 0 ${width} ${height}`} width={matrix || stackSequence ? width : '100%'} role="img" aria-label={t(isCircular ? '循环链表，尾结点指回首结点' : '当前步骤的数据结构状态')}>
      <defs>
        <marker id={arrowId} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M2 1L8 5L2 9" fill="none" stroke="#5F5E5A" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </marker>
      </defs>

      {boundaryPointers.map(({ label, outside }) => {
        const x = outside! < 0 ? x0 / 2 : x0 + cols * (cw + gap) + 20;
        return <g key={label}>
          <text x={x} y={y0 - 22} textAnchor="middle" fontSize="12" fill="#3C3489">{t(label)} = {outside}</text>
          <path d={`M${x} ${y0 - 18} V${y0 - 4}`} fill="none" stroke="#534AB7" markerEnd={arrow} />
          <text x={x} y={y0 + cellHeight / 2} textAnchor="middle" dominantBaseline="central" fontSize="12" fill="var(--muted)">{t("越界")}</text>
        </g>;
      })}
      {matrix && scene.pointers?.filter((pointer) => pointer.axis !== 'row' && pointer.index !== null).map((pointer) => {
        const column = pointer.index! % cols;
        const x = x0 + column * (cw + gap) + cw / 2;
        return <g key={pointer.label}>
          <text x={x} y={y0 - 22} textAnchor="middle" fontSize="12" fill="#3C3489" fontFamily="monospace">{t(pointer.label)} = {column}</text>
          <path d={`M${x} ${y0 - 18} V${y0 - 4}`} fill="none" stroke="#534AB7" strokeWidth="1.5" markerEnd={arrow} />
        </g>;
      })}

      {listLinks && <ListArrows scene={scene} links={listLinks} x0={x0} y={y0} cellWidth={cw} cellHeight={cellHeight} gap={gap} arrow={arrow} />}
      {listLinks && nullPointers.length > 0 && (
        <text x={scene.nodes.length > 0 ? width - x0 : x0} y={scene.nodes.length > 0 ? 20 : y0 + 27}
          textAnchor={scene.nodes.length > 0 ? 'end' : 'start'} fontSize="12" fill="#3C3489" fontFamily="monospace">
          {nullPointers.map((pointer, index) => (
            <tspan key={pointer}>
              {index > 0 && ' · '}
              <tspan fill={listPointerColor(pointer)} fontWeight={listPointerColor(pointer) ? 700 : undefined}>{t(pointer)}</tspan>
              {' → NULL'}
            </tspan>
          ))}
        </text>
      )}
      {stringMatch && ['主串', '模式串'].map((label, index) => (
        <text key={label} x={x0 - 10} y={y0 + index * rowH + cellHeight / 2} textAnchor="end"
          dominantBaseline="central" fontSize="12" fill="var(--muted)">{t(label)}</text>
      ))}

      {scene.nodes.map((n, idx) => {
        if (stringMatch && n.value === '') return null;
        const r = Math.floor(idx / cols);
        const c = idx % cols;
        const x = x0 + c * (cw + gap);
        const y = y0 + r * rowH;
        const col = COLOR[n.state ?? 'default'];
        const isDetached = detached.has(n.id);
        const closesLoop = isCircular && idx === scene.nodes.length - 1;
        const nextLink = `M${cw + 3} ${cellHeight / 2} H${cw + gap - 3}`;
        const firstCellCenter = x0 + cw / 2 - x;
        const firstCellBottom = y0 + cellHeight - y;
        const pointers = (scene.pointers ?? []).filter((p) => p.index === idx);
        const labels = matrix ? [] : pointers.filter((p) => p.axis !== 'row').map((p) => p.label);
        const endpointLabels = isList ? labels.filter((label) => listPointerColor(label)) : [];
        const pointerColor = endpointLabels.length === 1 ? listPointerColor(endpointLabels[0]) : undefined;
        const rowPointer = pointers.find((p) => p.axis === 'row');
        const value = t(n.value);
        // Leave room inside the cell for longer monospace labels such as "Sentinel".
        const valueFontSize = isList && value ? Math.min(15, (cw - 12) / (value.length * 0.65)) : 15;
        return (
          <g key={n.id} style={{
            transform: `translate(${x}px, ${y}px)`,
            // 明确连线和结点位置在同一帧更新，避免箭头暂时指向错误结点。
            transition: listLinks || !grid ? undefined : 'transform 340ms cubic-bezier(0.22, 0.8, 0.2, 1)',
          }}>
            <g data-pointer={labels.length && !grid ? JSON.stringify(labels) : undefined} data-x={x}>
            {labels.length > 0 && (
              <text x={cw / 2} y={-30} textAnchor="middle" fontSize="12" fill="#3C3489" fontFamily="monospace">
                {endpointLabels.length ? labels.map((label, index) => (
                  <tspan key={label}>
                    {index > 0 && ' · '}
                    <tspan fill={listPointerColor(label)} fontWeight={listPointerColor(label) ? 700 : undefined}>{t(label)}</tspan>
                  </tspan>
                )) : t(labels.join(' '))}
              </text>
            )}
            {labels.length > 0 && (
              <path d={`M${cw / 2} -26 V-6`} fill="none" stroke={pointerColor ?? '#534AB7'} strokeWidth={endpointLabels.length ? 1.75 : 1} markerEnd={arrow} />
            )}
            </g>
            {rowPointer && <g>
              <text x={-28} y={cellHeight / 2} textAnchor="end" dominantBaseline="central" fontSize="12" fill="#3C3489" fontFamily="monospace">{t(rowPointer.label)} = {r}</text>
              <path d={`M-24 ${cellHeight / 2} H-4`} fill="none" stroke="#534AB7" strokeWidth="1.5" markerEnd={arrow} />
            </g>}
            <g data-cell={!grid && !isList ? n.id : undefined} data-x={x}>
            <rect x={0} y={0} width={cw} height={cellHeight} rx={8} strokeWidth="1" style={{ fill: col.fill, stroke: col.stroke, transition: 'fill 200ms ease, stroke 200ms ease' }} />
            <text x={cw / 2} y={cellHeight / 2} textAnchor="middle" dominantBaseline="central" fontSize={valueFontSize} fontFamily="monospace" fill="#2C2C2A">
              {value}
            </text>
            </g>
            {showIndex && (
              <text x={cw / 2} y={60} textAnchor="middle" fontSize="11" fill="#5F5E5A" fontFamily="monospace">
                {t(isList ? (n.label ?? '') : String(idx))}
              </text>
            )}
            {!showIndex && n.label && (
              <text x={cw / 2} y={60} textAnchor="middle" fontSize="11" fill="#5F5E5A" fontFamily="monospace">
                {t(n.label)}
              </text>
            )}
            {n.label && !isList && showIndex && (
              <text x={cw / 2} y={76} textAnchor="middle" fontSize="11" fill="#993C1D" fontFamily="monospace">
                {t(n.label)}
              </text>
            )}
            {isList && !listLinks && (
              <path
                d={closesLoop
                  ? `${nextLink} V${cellHeight + gap * 2} H${firstCellCenter} V${firstCellBottom + 3}`
                  : nextLink}
                fill="none"
                stroke={isDetached ? '#B4B2A9' : '#5F5E5A'}
                strokeWidth="1.5"
                strokeDasharray={isDetached ? '3 3' : undefined}
                strokeLinejoin="round"
                markerEnd={isDetached ? undefined : arrow}
              />
            )}
          </g>
        );
      })}

      {isList && !listLinks && scene.nodes.length > 0 && (
        <g>
          {!isCircular && <text x={x0 + scene.nodes.length * (cw + gap) + 2} y={y0 + 27} fontSize="12" fill="#5F5E5A" fontFamily="monospace">NULL</text>}
          {nullPointers.length > 0 && (
            <text x={x0 + scene.nodes.length * (cw + gap) + 2} y={y0 - 30} fontSize="12" fill="#3C3489" fontFamily="monospace">
              {t(nullPointers.join(' '))} → NULL
            </text>
          )}
        </g>
      )}
      {isList && !listLinks && scene.nodes.length === 0 && (
        <g>
          <text x={x0} y={y0 + 27} fontSize="14" fill="#5F5E5A" fontFamily="monospace">head → NULL</text>
        </g>
      )}
    </svg>
  );
}
