import { useTranslate } from '../i18n';
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { edge, graphScene, node, treeScene } from '../engine/scene';
import { DEFAULT_INPUT, validateInput } from '../engine/input';
import { decodeCustomGraph, formatTreeInput, levelTree, parseCustomGraph, parseTreeInput, TREE_INPUT_FORMAT_ERROR, TREE_LEVEL_INPUT } from '../engine/structure-input';
import type { AlgorithmMeta, Scene, SceneEdge } from '../engine/types';
import { TreeGraphSvg } from './Stage';

function StructureDialog({ title, scene, error, children, onApply, onClose, selectNode, selectHint }: {
  title: string;
  scene?: Scene;
  selectNode?: (id: string) => void;
  selectHint?: string;
  error: string | null;
  children: ReactNode;
  onApply: () => void;
  onClose: () => void;
}) {
  const t = useTranslate();
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useLayoutEffect(() => {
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
              {scene ? <TreeGraphSvg scene={scene} compact label={title + '预览'} onSelectVertex={selectNode}
                selectionLabel={selectNode ? scene.kind === 'tree' ? '定位输入值' : '设为源点' : undefined} /> :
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

  return (
    <StructureDialog title="自定义图" scene={scene} error={error} onClose={onClose}
      selectNode={hasSource ? setStart : undefined} selectHint={hasSource ? '点击顶点设置起点' : undefined}
      onApply={() => { if (parsed) regenerate(parsed); }}>
      <div className="graph-field-label">
        <label htmlFor="dsv-vertices">{t("顶点")}</label>
        <small id="dsv-vertices-hint">{t("1–6 个不同的英文字母")}</small>
      </div>
      <input id="dsv-vertices" autoFocus aria-describedby="dsv-vertices-hint" value={vertices}
        onChange={(event) => setVertices(event.target.value)} spellCheck={false} />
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
  function selectNode(id: string) {
    // Node ids follow the real (non-null) level-order entries, including duplicate values.
    const tokens = Array.from(draft.matchAll(/[^\s,，、]+/g)).filter(m => m[0].toLowerCase() !== 'null');
    const match = tokens[Number(id.slice(1))];
    if (match?.index === undefined) return;
    field.current?.focus();
    field.current?.setSelectionRange(match.index, match.index + match[0].length);
  }
  const parsed = parseTreeInput(draft);
  const error = parsed.some(Number.isNaN) ? TREE_INPUT_FORMAT_ERROR : validateInput(TREE_LEVEL_INPUT, parsed);
  let scene: Scene | undefined;
  if (!error) {
    const { vals, left, right } = levelTree(parsed);
    const ids = vals.map((_, index) => `n${index}`);
    const edges: SceneEdge[] = [];
    for (const [index, id] of ids.entries()) {
      if (left[index] >= 0) edges.push({ ...edge(id, ids[left[index]]), side: 'left' });
      if (right[index] >= 0) edges.push({ ...edge(id, ids[right[index]]), side: 'right' });
    }
    scene = treeScene(vals.map((value, index) => node(ids[index], value)), edges);
  }

  return (
    <StructureDialog title="自定义二叉树" selectNode={selectNode} selectHint="点击结点选中对应的输入值" scene={scene} error={error} onClose={onClose}
      onApply={() => regenerate(parsed)}>
      <label htmlFor="dsv-tree-level">{t("层序输入")}</label>
      <textarea ref={field} id="dsv-tree-level" rows={4} autoFocus spellCheck={false} value={draft}
        aria-describedby="dsv-tree-hint" onChange={(event) => setDraft(event.target.value)} />
      <small id="dsv-tree-hint">{t("最多 15 个结点。输入整数或单个英文字母，用 ")}<code>null</code>{t(" 表示空孩子。例如 ")}<code>A, null, B</code>{t(" 中，B 是 A 的右孩子。")}</small>
    </StructureDialog>
  );
}
