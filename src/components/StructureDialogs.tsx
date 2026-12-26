import { useTranslate } from '../i18n';
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { layoutGraph, normalizePosition, customPositions, type LayoutPoint, type VertexPositions } from '../engine/layout';
import { edge, graphScene, node, treeScene } from '../engine/scene';
import { DEFAULT_INPUT, validateInput } from '../engine/input';
import { decodeCustomGraph, formatTreeInput, levelTree, parseCustomGraph, parseTreeInput, TREE_INPUT_FORMAT_ERROR, TREE_LEVEL_INPUT } from '../engine/structure-input';
import type { AlgorithmMeta, Scene, SceneEdge } from '../engine/types';
import { TreeGraphSvg } from './Stage';
import { usePlayer } from '../engine/player';

function StructureDialog({ title, scene, error, children, onApply, onClose, selectNode, selectHint, dragVertex, linking }: {
  title: string;
  scene?: Scene;
  selectNode?: (id: string) => void;
  selectHint?: string;
  linking?: boolean;
  dragVertex?: (id: string, point: LayoutPoint) => void;
  error: string | null;
  children: ReactNode;
  onApply: () => void;
  onClose: () => void;
}) {
  const t = useTranslate();
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useLayoutEffect(() => {
    usePlayer.getState().setPlaying(false);
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);

  return (
    <dialog className="graph-dialog" ref={dialog} onClose={onClose} aria-labelledby={titleId}>
      <form className="custom-graph" onSubmit={(event) => {
        event.preventDefault();
        if (error) return;
        onApply();
        dialog.current?.close();
      }}>
        <header className="graph-dialog-head"><h2 id={titleId}>{t(title)}</h2></header>
        <div className="graph-dialog-main">
          <div className="graph-editor-fields">{children}</div>
          <section className={scene?.kind === 'tree' ? 'graph-preview tree-preview' : 'graph-preview'} aria-label={t("实时预览")}>
            <span>{t("实时预览")}</span>
            {selectHint && scene && <small className="muted">{t(selectHint)}</small>}
            <div className="graph-preview-canvas">
              {scene ? <TreeGraphSvg scene={scene} compact label={title + '预览'} onSelectVertex={selectNode} onDragVertex={dragVertex}
                selectionLabel={selectNode ? scene.kind === 'tree' ? '定位输入值' : linking ? '连线' : '设为源点' : undefined} /> :
                <p className="error" role="status">{t(error)}</p>}
            </div>
          </section>
        </div>
        <footer className="graph-editor-actions">
          <button type="button" onClick={() => dialog.current?.close()}>{t("取消")}</button>
          <button type="submit" className="primary" disabled={!!error}>{t("确定")}</button>
        </footer>
      </form>
    </dialog>
  );
}

export function CustomGraphDialog({ algo, input, regenerate, onClose }: {
  algo: AlgorithmMeta;
  input: number[];
  regenerate: (input: number[]) => void;
  onClose: () => void;
}) {
  const t = useTranslate();
  const signed = algo.customGraph === 'weighted-signed';
  const weighted = signed || algo.customGraph === 'weighted';
  const hasSource = algo.customGraph !== 'directed';
  const directed = algo.customGraph !== 'undirected';
  const graph = decodeCustomGraph(input);
  const [vertices, setVertices] = useState(() => graph?.labels.join(', ') ?? 'A, B, C, D');
  const [start, setStart] = useState(() => graph ? graph.labels[graph.source] : 'A');
  const [edges, setEdges] = useState(() => graph
    ? graph.edges.map(([from, to, weight]) =>
      [graph.labels[from], graph.labels[to], ...(weighted ? [weight] : [])].join(' ')).join('\n')
    : signed ? 'A B 4\nB C -2' : weighted ? 'A B 4\nB C 2' : 'A B\nB C');
  const [positions, setPositions] = useState<VertexPositions>(() => customPositions.get(input) ?? new Map());
  const [linking, setLinking] = useState(!hasSource);
  const [from, setFrom] = useState('');
  const [weight, setWeight] = useState('1');
  const [remove, setRemove] = useState(false);
  let parsed: number[] | undefined;
  let error: string | null;
  try {
    parsed = parseCustomGraph(vertices, hasSource ? start : null, edges, weighted, signed);
    error = validateInput(algo.input ?? DEFAULT_INPUT, parsed);
  } catch (failure) {
    error = failure instanceof Error ? failure.message : '无法读取图结构';
  }
  const preview = !error && parsed ? decodeCustomGraph(parsed) : undefined;
  const scene = preview && graphScene(
    preview.labels.map((label, index) => node(label, label, hasSource && index === preview.source ? 'active' : 'default',
      undefined, hasSource && index === preview.source ? '起点' : undefined)),
    preview.edges.map(([from, to, weight]) =>
      edge(preview.labels[from], preview.labels[to], weighted ? String(weight) : undefined, 'default', directed)),
  );

  if (scene && scene.nodes.every(n => positions.has(n.id))) {
    scene.nodes = scene.nodes.map(n => ({ ...n, at: positions.get(n.id) }));
  }
  function dragVertex(id: string, point: LayoutPoint) {
    if (!scene) return;
    const layout = layoutGraph(scene.nodes, { nodeR: 21 });
    setPositions(new Map(scene.nodes.map(n => [n.id, normalizePosition(n.id === id ? point : layout.points[n.id], layout)])));
  }
  function connect(to: string) {
    if (!preview || (weighted && !remove && (!/^-?\d+$/.test(weight) || +weight < (signed ? -999 : 0) || +weight > 999))) return;
    if (!from) { setFrom(to); return; }
    setFrom('');
    if (from === to || !preview.labels.includes(from)) return;
    const rows = preview.edges.map(([a,b,w]) => ({ a: preview.labels[a], b: preview.labels[b], w }));
    const index = rows.findIndex(r => (r.a === from && r.b === to) || (!directed && r.b === from && r.a === to));
    if (remove) {
      if (index >= 0) rows.splice(index, 1);
    } else {
      const row = { a: from, b: to, w: Number(weight) };
      if (index >= 0) rows[index] = row;
      else rows.push(row);
    }
    setEdges(rows.map(r => [r.a, r.b, ...(weighted ? [r.w] : [])].join(' ')).join('\n'));
  }
  return (
    <StructureDialog title="自定义图" scene={scene} error={error} onClose={onClose}
      linking={linking} dragVertex={dragVertex} selectNode={linking ? connect : setStart}
      selectHint={linking ? '依次点击两个顶点' : '点击顶点设置起点'}
      onApply={() => {
        if (!parsed) return;
        if (scene?.nodes.every(n => positions.has(n.id))) customPositions.set(parsed, positions);
        regenerate(parsed);
      }}>
      <div className="edit-row">
        {hasSource && <button type="button" aria-pressed={!linking} onClick={() => { setLinking(false); setFrom(''); }}>{t('起点')}</button>}
        <button type="button" aria-pressed={linking && !remove} onClick={() => { setLinking(true); setRemove(false); setFrom(''); }}>{t(weighted ? '连线 / 改权' : '连线')}</button>
        <button type="button" aria-pressed={linking && remove} onClick={() => { setLinking(true); setRemove(true); setFrom(''); }}>{t('删边')}</button>
        <button type="button" onClick={() => setPositions(new Map())}>{t('重排')}</button>
        {weighted && linking && !remove && <label>{t('权重')}<input type="number" required min={signed ? -999 : 0} max={999}
          value={weight} onChange={e => setWeight(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }} /></label>}
      </div>
      <small>{t('拖动顶点调整位置')} {from && from + ' → ?'}</small>
      <div className="graph-field-label">
        <label htmlFor="dsv-vertices">{t("顶点")}</label>
        <small id="dsv-vertices-hint">{t("1–6 个不同的英文字母")}</small>
      </div>
      <input id="dsv-vertices" autoFocus aria-describedby="dsv-vertices-hint" value={vertices}
        onChange={(event) => { setVertices(event.target.value); setFrom(''); setPositions(new Map()); }} spellCheck={false} />
      {hasSource && <>
        <label htmlFor="dsv-start">{t("起点")}</label>
        <input id="dsv-start" value={start} onChange={(event) => setStart(event.target.value)} spellCheck={false} />
      </>}
      <label htmlFor="dsv-edges">{t(weighted ? '有向带权边' : directed ? '有向边' : '无向边')}</label>
      <textarea id="dsv-edges" rows={4} aria-describedby="dsv-edge-hint" value={edges}
        onChange={(event) => setEdges(event.target.value)} spellCheck={false} />
      <small id="dsv-edge-hint">{t("每行一条，如 ")}<code>{signed ? 'A B -2' : weighted ? 'A B 4' : 'A B'}</code>{t(signed ? '，权重 -999 至 999' : weighted ? '，权重 0–999' : directed ? ' 表示 A → B' : '')}{t("。允许留空。")}</small>
    </StructureDialog>
  );
}

export function CustomTreeDialog({ input, regenerate, onClose }: {
  input: number[];
  regenerate: (input: number[]) => void;
  onClose: () => void;
}) {
  const t = useTranslate();
  const [draft, setDraft] = useState(() => formatTreeInput(input));
  const field = useRef<HTMLTextAreaElement>(null);
  const [selected, setSelected] = useState<number>();
  const [child, setChild] = useState('');
  function selectNode(id: string) {
    // Node ids follow the real (non-null) level-order entries, including duplicate values.
    const tokens = Array.from(draft.matchAll(/[^\s,，、]+/g)).filter(m => m[0].toLowerCase() !== 'null');
    const match = tokens[Number(id.slice(1))];
    if (match?.index === undefined) return;
    setSelected(Number(id.slice(1)));
    field.current?.focus();
    field.current?.setSelectionRange(match.index, match.index + match[0].length);
  }
  const parsed = parseTreeInput(draft);
  const error = parsed.some(Number.isNaN) ? TREE_INPUT_FORMAT_ERROR : validateInput(TREE_LEVEL_INPUT, parsed);
  const tree = !error ? levelTree(parsed) : undefined;
  function change(side?: 'left' | 'right') {
    if (!tree || selected === undefined) return;
    const { vals, left, right } = tree;
    if (side) {
      tree[side][selected] = vals.length;
      vals.push(child.trim().toUpperCase());
      left.push(-1);
      right.push(-1);
    }
    const queue = [0];
    const result: string[] = [];
    for (const id of queue) {
      if (id < 0 || (!side && id === selected)) result.push('null');
      else {
        result.push(String(vals[id]));
        queue.push(left[id], right[id]);
      }
    }
    while (result.at(-1) === 'null') result.pop();
    setDraft(result.join(', '));
    setSelected(undefined);
    setChild('');
  }
  let scene: Scene | undefined;
  if (tree) {
    const { vals, left, right } = tree;
    const ids = vals.map((_, index) => `n${index}`);
    const edges: SceneEdge[] = [];
    for (const [index, id] of ids.entries()) {
      if (left[index] >= 0) edges.push({ ...edge(id, ids[left[index]]), side: 'left' });
      if (right[index] >= 0) edges.push({ ...edge(id, ids[right[index]]), side: 'right' });
    }
    scene = treeScene(vals.map((value, index) => node(ids[index], value, index === selected ? 'active' : 'default')), edges);
  }

  return (
    <StructureDialog title="自定义二叉树" selectNode={selectNode} selectHint="点击结点选中对应的输入值" scene={scene} error={error} onClose={onClose}
      onApply={() => regenerate(parsed)}>
      <label htmlFor="dsv-tree-level">{t("层序输入")}</label>
      <textarea ref={field} id="dsv-tree-level" rows={4} autoFocus spellCheck={false} value={draft}
        aria-describedby="dsv-tree-hint" onChange={(event) => { setSelected(undefined); setDraft(event.target.value); }} />
      {tree && selected !== undefined && <div className="edit-row">
        <strong>{tree.vals[selected]}</strong>
        <input aria-label={t('孩子值')} placeholder={t('孩子值')} value={child} onChange={e => setChild(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }} />
        {(['left','right'] as const).map(side => <button key={side} type="button"
          disabled={tree[side][selected] >= 0 || tree.vals.length >= 15 || !/^(?:[a-z]|-?\d{1,3})$/i.test(child.trim())}
          onClick={() => change(side)}>{t(side === 'left' ? '添加左孩子' : '添加右孩子')}</button>)}
        <button type="button" disabled={!selected} onClick={() => change()}>{t('删除子树')}</button>
      </div>}
      <small id="dsv-tree-hint">{t("最多 15 个结点。输入整数或单个英文字母，用 ")}<code>null</code>{t(" 表示空孩子。例如 ")}<code>A, null, B</code>{t(" 中，B 是 A 的右孩子。")}</small>
    </StructureDialog>
  );
}
