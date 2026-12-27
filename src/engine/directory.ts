import { categories, getAlgorithm } from '../algorithms/registry';
import { matchesAlgorithm } from './algorithm-search';
import type { AlgorithmMeta } from './types';

type Family = { title: string; items: AlgorithmMeta[]; aliases: string };
type Topic = { id: string; title: string; families: Family[] };
function family(title: string, slugs: string, aliases = ''): Family {
  const items = slugs.split(' ').map(slug => getAlgorithm(slug)!);
  return { title: title || items[0].title, items, aliases };
}
const chapterItems = (id: string) => categories.find(c => c.id === id)!.slugs;
export const topics: Topic[] = [
  { id: 'linear', title: '线性结构', families: [
    family('顺序表', 'array/sequence-insert array/sequence-delete', 'array list'),
    family('单链表', 'list/link-head-node list/head-insert-sentinel list/tail-insert list/tail-insert-sentinel list/link-search list/reverse', 'singly linked list'),
    family('双向链表', 'list/doubly-insert', 'doubly linked list'),
    family('循环链表', 'list/circular-joseph', 'circular linked list'),
  ] },
  { id: 'stack', title: '栈与队列', families: [
    family('栈', 'stack/seq-stack stack/linked-stack'),
    family('队列', 'queue/circular-queue queue/linked-queue'),
    family('栈的应用', 'stack/bracket-match stack/postfix-eval'),
    family('递归', 'recursion/factorial'),
  ] },
  { id: 'trees', title: '树形结构', families: [
    family('二叉树遍历', 'tree/preorder tree/inorder tree/postorder tree/levelorder', 'binary tree traversal'),
    family('二叉搜索树', 'tree/bst-insert tree/bst-search', '二叉排序树 binary search tree'),
    family('AVL 树', 'tree/avl-insert', '平衡二叉树'),
    family('红黑树', 'tree/rb-insert tree/rb-delete', 'red black tree RBT 红黑树'),
    family('并查集', 'tree/union-find', 'union find DSU disjoint set'),
    family('哈夫曼树', 'tree/huffman', '霍夫曼树'),
  ] },
  { id: 'graphs', title: '图结构', families: [
    family('图的存储', 'graph/adj-list'),
    family('图的遍历', 'graph/dfs graph/bfs'),
    family('最小生成树', 'graph/prim graph/kruskal', 'MST'),
    family('最短路径', 'graph/dijkstra graph/floyd graph/bellman-ford'),
    family('拓扑排序', 'graph/topo-sort'), family('关键路径', 'graph/critical-path'),
  ] },
  { id: 'search', title: '查找与哈希', families: [
    family('顺序查找', 'search/sequential-search'), family('二分查找', 'search/binary-search', '折半查找'),
    family('哈希表', 'search/hash-linear search/hash-chain', '散列表 hash table'),
  ] },
  { id: 'sort', title: '排序算法', families: chapterItems('ch10').map(s => family('', s)) },
  { id: 'strings', title: '字符串', families: [family('模式匹配', 'string/bf-match string/kmp', 'string matching')] },
  { id: 'matrix', title: '数组与矩阵', families: [
    family('矩阵压缩存储', 'array/symmetric-matrix array/tri-diagonal array/sparse-triple', 'matrix'),
  ] },
];

export function familyFor(slug: string) {
  return topics.flatMap(topic => topic.families).find(f => f.items.some(a => a.slug === slug));
}

export const filters = [['basic', '基础结构'], ['advanced', '进阶结构'], ['algorithms', '算法']] as const;

function kind(a: AlgorithmMeta) {
  if (/^(sort|recursion|string)\//.test(a.slug) ||
    (a.slug.startsWith('graph/') && a.slug !== 'graph/adj-list') ||
    ['search/sequential-search', 'search/binary-search', 'stack/bracket-match', 'stack/postfix-eval',
      'tree/preorder', 'tree/inorder', 'tree/postorder', 'tree/levelorder'].includes(a.slug)) return 'algorithms';
  return a.difficulty === '入门' ? 'basic' : 'advanced';
}

export function directory(query: string, t: (s: string) => string, view = ''): Topic[] {
  const chapters = view === 'chapters';
  const filter = filters.find(([key]) => key === view);
  const source = chapters ? categories.map(c => ({
    id: c.id, title: c.title, families: c.slugs.map(slug => family('', slug)),
  })) : topics;
  return source.map(topic => ({
    ...topic, families: topic.families.map(f => ({
      ...f, items: f.items.filter(a => {
        if (!query.trim()) return !filter || kind(a) === filter[0];
        const chapter = categories.find(c => c.slugs.includes(a.slug))!.title;
        const labels = [topic.title, f.title, f.aliases, t(topic.title), t(f.title), t(chapter)];
        return matchesAlgorithm(a, chapter, query, t, labels);
      }),
    })).filter(f => f.items.length),
  })).filter(topic => topic.families.length);
}

type ListKey = 'favorites' | 'recent';
export function readList(key: ListKey): string[] {
  try {
    const value = JSON.parse(localStorage.getItem('dsv-' + key) ?? '[]');
    return Array.isArray(value) ? [...new Set<string>(value.filter(s => getAlgorithm(s)))] : [];
  } catch { return []; }
}
export function saveList(key: ListKey, slugs: string[]) {
  try { localStorage.setItem('dsv-' + key, JSON.stringify(slugs)); }
  catch { /* Private browsing may disable storage. */ }
}

export function recordVisit(slug: string) {
  if (getAlgorithm(slug)) saveList('recent', [slug, ...readList('recent').filter(s => s !== slug)].slice(0, 5));
}
