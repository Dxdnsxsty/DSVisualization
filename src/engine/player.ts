import { customPositions } from './layout';
import { create } from 'zustand';
import { preference, remember } from './preferences';
import type { AlgorithmMeta, TraceStep } from './types';
import { getAlgorithm } from '../algorithms/registry';
import { decodeRbDelete, encodeRbDelete, DEFAULT_INPUT, validateInput } from './input';
import type { AlgorithmReplay } from './router';

function inputGroup(algo: AlgorithmMeta) {
  if (algo.slug.startsWith('sort/')) return 'sort';
  if (algo.customGraph) return 'graph-' + algo.customGraph.replace('-signed', '');
  if (algo.input?.format === 'tree-level' || algo.input?.format === 'string-match') return algo.input.format;
  if (algo.slug.startsWith('tree/bst-') || algo.slug === 'tree/avl-insert') return 'bst';
  if (algo.slug.startsWith('tree/rb-')) return 'rb';
  if (algo.slug === 'tree/union-find') return algo.slug;
  if (algo.input?.format === 'search-target') return 'lookup';
  return algo.slug;
}

// Only carry deliberately applied inputs. Never reinterpret a tree or graph as a flat array.
const inputs = new Map<string, number[]>();
let bstTarget: number | undefined;
let rbTarget: number[] | undefined;
function cacheInput(algo: AlgorithmMeta, values: number[]) {
  const key = inputGroup(algo);
  if (values === algo.defaultInput) {
    inputs.delete(key);
    if (key === 'bst') bstTarget = undefined;
    if (key === 'rb') rbTarget = undefined;
    return;
  }
  if (algo.slug === 'tree/rb-delete') {
    const { keys, targets } = decodeRbDelete(values);
    rbTarget = targets;
    inputs.set(key, keys);
  } else if (algo.slug === 'tree/rb-insert') {
    rbTarget = undefined;
    inputs.set(key, values);
  } else if (algo.slug === 'tree/bst-search') {
    bstTarget = values.at(-1);
    inputs.set(key, values.slice(0, -1));
  } else inputs.set(key, values);
}

function sharedInput(algo: AlgorithmMeta) {
  const saved = inputs.get(inputGroup(algo));
  if (!saved) return algo.defaultInput;
  const values = algo.slug === 'tree/rb-delete' ? encodeRbDelete(saved, rbTarget ?? [saved[0]]) :
    algo.slug === 'tree/bst-search' ? [...saved, bstTarget ?? saved[0]] : saved;
  return validateInput(algo.input ?? DEFAULT_INPUT, values) ? algo.defaultInput : values;
}

function generate(algo: AlgorithmMeta, input: number[]) {
  const trace = algo.generate(input);
  const positions = customPositions.get(input);
  if (positions) for (const step of trace) {
    if (step.scene.kind === 'graph') {
      step.scene.nodes = step.scene.nodes.map(n => ({ ...n, at: positions.get(String(n.value)) }));
    }
  }
  return trace;
}

const savedSpeed = Number(preference('speed', '1'));
interface PlayerState {
  slug: string;
  input: number[];
  trace: TraceStep[];
  step: number;
  playing: boolean;
  speed: number;
  loop: boolean;
  setLoop: (loop: boolean) => void;
  lang: string;
  load: (slug: string, replay?: AlgorithmReplay) => void;
  regenerate: (input: number[]) => void;
  setStep: (n: number) => void;
  next: () => void;
  prev: () => void;
  setPlaying: (v: boolean) => void;
  toggle: () => void;
  setSpeed: (v: number) => void;
  setLang: (v: string) => void;
  jumpToAnchor: (anchor: string) => void;
  phaseStarts: () => { index: number; phase: string }[];
}

export const usePlayer = create<PlayerState>((set, get) => ({
  slug: '',
  input: [],
  trace: [],
  step: 0,
  playing: false,
  speed: [0.5, 1, 2, 4].includes(savedSpeed) ? savedSpeed : 1,
  lang: preference('code-lang', 'cpp') === 'python' ? 'python' : 'cpp',
  loop: false,
  setLoop: loop => set(state => ({ loop, playing: state.playing && (loop || state.step < state.trace.length - 1) })),

  load: (slug, replay) => {
    const current = get();
    const algo = getAlgorithm(slug);
    if (!algo) return;
    const lang = algo.code[current.lang] ? current.lang : 'cpp';
    if (replay && !validateInput(algo.input ?? DEFAULT_INPUT, replay.input)) {
      const trace = algo.generate(replay.input);
      if (Number.isSafeInteger(replay.step) && replay.step >= 0 && trace.length) {
        cacheInput(algo, replay.input);
        set({ slug, input: replay.input, trace, step: Math.min(replay.step, trace.length - 1), playing: false, lang });
        return;
      }
    }
    if (!replay && current.slug === slug && current.trace.length > 0) return;
    const input = replay ? algo.defaultInput : sharedInput(algo);
    set({
      slug,
      input,
      trace: generate(algo, input),
      step: 0,
      playing: false,
      lang,
    });
  },

  regenerate: (input) => {
    const algo = getAlgorithm(get().slug);
    if (!algo) return;
    cacheInput(algo, input);
    set({ input, trace: generate(algo, input), step: 0, playing: false });
  },

  setStep: (n) => {
    const { trace } = get();
    const clamped = Math.max(0, Math.min(trace.length - 1, n));
    set({ step: clamped, playing: get().playing && (clamped < trace.length - 1 || get().loop) });
  },
  next: () => get().setStep(get().step + 1),
  prev: () => get().setStep(get().step - 1),
  setPlaying: (v) => {
    const { trace, step } = get();
    if (v && step >= trace.length - 1) set({ step: 0, playing: true });
    else set({ playing: v });
  },
  toggle: () => get().setPlaying(!get().playing),
  setSpeed: (v) => { remember('speed', String(v)); set({ speed: v }); },
  setLang: (v) => { remember('code-lang', v); set({ lang: v }); },

  jumpToAnchor: (anchor) => {
    const idx = get().trace.findIndex((s) => s.anchor === anchor);
    if (idx >= 0) set({ step: idx, playing: false });
  },

  phaseStarts: () => {
    const out: { index: number; phase: string }[] = [];
    get().trace.forEach((s, i) => {
      if (i === 0 || s.phase !== get().trace[i - 1].phase) out.push({ index: i, phase: s.phase });
    });
    return out;
  },
}));
