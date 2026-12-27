import { edge, makeStep, node, treeScene } from '../../engine/scene';
import type { AlgorithmMeta, TraceStep } from '../../engine/types';
import { lines } from './code-lines';

export const unionFind: AlgorithmMeta = {
  slug: 'tree/union-find', title: '并查集 · 合并与路径压缩',
  chapter: '第 7 章 树和二叉树', category: 'ch7', difficulty: '进阶',
  summary: '按大小合并集合，查找时将路径上的结点直接连到根。',
  complexity: { time: 'O(α(n))', space: 'O(n)', extra: '单次操作均摊' },
  examples: [
    { label: '分组合并', input: [6,1,2,3,4,5,6,4] },
    { label: '重复合并', input: [4,1,2,2,3,1,3,3] },
    { label: '多层压缩', input: [8,1,2,3,4,1,3,5,6,7,8,5,7,1,5,8] },
  ],
  inputHint: '首数为元素个数 n（2–10），之后每两个编号合并一次，最多 12 对。最后单独查找目标，编号从 1 开始。',
  defaultInput: [8, 1,2, 3,4, 1,3, 5,6, 7,8, 5,7, 1,5, 8],
  input: {
    format: 'search-target', min: 1, max: 10, minLen: 2, maxLen: 26,
    check: ([n,...ops]) => n < 2 ? '至少需要两个元素' : ops.length % 2 === 0 ? '合并操作需要成对的编号' :
      ops.some(x => x > n) ? '编号不能超过元素个数' : null,
    random: () => {
      const n = 4 + Math.floor(Math.random()*7);
      const ids = Array.from({length:n}, (_,i) => i+1);
      for (let i=n-1; i>0; i--) {
        const j = Math.floor(Math.random()*(i+1));
        [ids[i],ids[j]] = [ids[j],ids[i]];
      }
      const result = [n];
      for (let stride=1; stride<n; stride*=2)
        for (let i=0; i+stride<n; i+=stride*2) result.push(ids[i],ids[i+stride]);
      return [...result, ids[3]];
    },
  },
  code: {
    cpp: lines(`
#include <iostream>
#include <utility>
int parent[11], sz[11];
void init(int n) {
    for (int i=1; i<=n; ++i) { @init
        parent[i]=i; sz[i]=1;
    }
}
int findRoot(int x) {
    if (parent[x]==x) return x; @root
    int r=findRoot(parent[x]); @find
    parent[x]=r; @compress
    return r;
}
void unite(int a, int b) { @pair
    a=findRoot(a); b=findRoot(b);
    if (a==b) return; @same
    if (sz[a]<sz[b]) std::swap(a,b);
    parent[b]=a; sz[a]+=sz[b]; @union
}
int query(int x) { @query
    return findRoot(x); @done
}`),
    python: lines(`
def init(n):
    global parent, size
    parent = list(range(n+1)) @init
    size = [1]*(n+1)

def find(x):
    if parent[x] == x: return x @root
    r = find(parent[x]) @find
    parent[x] = r @compress
    return r

def unite(a, b): @pair
    a, b = find(a), find(b)
    if a == b: return @same
    if size[a] < size[b]: a, b = b, a
    parent[b] = a @union
    size[a] += size[b]

def query(x): @query
    return find(x) @done`),
  },
  runnable(lang, input, code) {
    const py = lang === 'python';
    const calls = ['init('+input[0]+')'];
    for (let i=1; i<input.length-1; i+=2) calls.push('unite('+input[i]+', '+input[i+1]+')');
    const query = 'query('+input.at(-1)+')';
    return py ? code+'\n'+calls.join('\n')+'\nprint('+query+')' :
      code+'\nint main() {\n    '+calls.join(';\n    ')+';\n    std::cout << '+query+' << std::endl;\n}';
  },
  doc: [
    { heading: '按大小合并', body: '小树的根指向大树的根。大小相同时保留第一个根，已经连通的元素不会重复合并。' },
    { heading: '路径压缩', body: '沿父指针找到根，再把路径上的结点直接挂到根下。集合成员保持不变。' },
  ],
  quiz: [{ q: '路径压缩会改变集合个数吗？', options: ['会','不会'], answer: 1, explain: '路径压缩只改变父指针。' }],
  generate(input) {
    const ids = Array.from({ length:input[0] }, (_,i) => i+1);
    const parent = [0,...ids], size = parent.map(() => 1);
    const steps: TraceStep[] = [];
    let count = ids.length, op = 'init';
    function show(anchor: string, phase: string, caption: string, x=0, y=0) {
      const scene = treeScene(ids.map(i => node(String(i), i, i===x ? 'active' : i===y ? 'compare' :
        i===parent[i] ? 'sorted' : 'default', undefined, i===parent[i] ? 'size='+size[i] : undefined)),
        ids.filter(i => i!==parent[i]).map(i => edge(String(parent[i]), String(i), undefined, i===x ? 'active' : 'default')));
      scene.note = op;
      scene.parentPointers = true;
      scene.aux = { label: 'parent[1..n]', nodes: ids.map(i => node('p'+i, parent[i], i===x ? 'active' : 'default')) };
      steps.push(makeStep(steps.length, anchor, phase, scene, { 操作: op, 集合数: count, x: x || '–', 'parent[x]': parent[x] || '–' }, caption));
    }
    function find(x: number): number {
      if (parent[x] === x) {
        show('root','找到根','父指针指向自身，找到集合代表。',x);
        return x;
      }
      show('find','沿父指针查找','沿箭头向上访问父结点。',x,parent[x]);
      const r = find(parent[x]);
      if (parent[x] !== r) {
        parent[x] = r;
        show('compress','路径压缩','将当前结点直接连到根。',x,r);
      }
      return r;
    }
    show('init','初始化','每个元素各自构成一个集合。');
    for (let i=1; i<input.length-1; i+=2) {
      op = `union(${input[i]}, ${input[i+1]})`;
      show('pair','合并请求','分别查找两个元素的根。',input[i],input[i+1]);
      let a = find(input[i]), b = find(input[i+1]);
      if (a === b) {
        show('same','跳过合并','两者已有相同的根。',a);
        continue;
      }
      if (size[a] < size[b]) [a,b] = [b,a];
      parent[b] = a;
      size[a] += size[b];
      count--;
      show('union','按大小合并','小树接到大树下，更新根的大小。',b,a);
    }
    const target = input[input.length-1];
    op = `find(${target})`;
    show('query','查找目标','查找目标所属集合的代表。',target);
    const root = find(target);
    show('done','完成',`find(${target}) = ${root}`,root);
    return steps;
  },
};
