import { decodeRbDelete, encodeRbDelete } from '../../engine/input';
import { edge, makeStep, node, treeScene } from '../../engine/scene';
import type { AlgorithmMeta, SceneEdge, SceneNode, TraceStep } from '../../engine/types';
import { rbCode, rbExample } from './rb-code';

// Index 0 is the black NIL sentinel. During deletion its parent tracks the deficit.
function traceTree(input: number[], deleting: boolean) {
  const { keys, targets } = deleting ? decodeRbDelete(input) : { keys: input, targets: [] };
  const key = [0, ...keys];
  const child = key.map(() => [0, 0]);
  const parent = key.map(() => 0);
  const red = key.map(() => false);
  const steps: TraceStep[] = [];
  let operation = 'insert';
  let root = 0, target = keys[0], rotations = 0;
  const side = (x: number) => Number(child[parent[x]][1] === x);
  function attach(p: number, d: number, x: number) {
    if (p) child[p][d] = x;
    else root = x;
    parent[x] = p;
  }
  let deficit: number | undefined;
  let roles = new Map<number,string>();
  function insertionRoles(x: number) {
    const p = parent[x], g = parent[p];
    roles = new Map([[p,'父'], [g,'祖父'], [child[g][1-side(p)],'叔']]);
  }
  function show(anchor: string, phase: string, caption: string, focus: number, turn?: SceneNode['treeTurn']) {
    const nodes: SceneNode[] = [], edges: SceneEdge[] = [];
    if (deficit !== undefined && deficit !== root) {
      const p = parent[deficit], d = side(deficit), w = child[p][1-d];
      roles = new Map([[p,'父'], [w,'兄弟'], [child[w][d],'近侄'], [child[w][1-d],'远侄']]);
    }
    const heights = new Set<number>();
    let redPair = false;
    // Count black nodes below the root, including the terminal NIL.
    function inspect(x: number, h: number) {
      if (!x) { heights.add(root ? h + 1 : 0); return; }
      if (red[x] && red[parent[x]]) redPair = true;
      for (const y of child[x]) inspect(y, h + Number(x !== root && !red[x]));
    }
    inspect(root, 0);
    function visit(x: number) {
      if (!x) return;
      nodes.push({ ...node('n'+x, key[x], x === focus ? 'active' : 'default'),
        label: roles.get(x), rbDoubleBlack: deficit === x && !red[x] && x !== root,
        treeTurn: focus === x ? turn : undefined,
        rbColor: red[x] ? 'red' : 'black' });
      child[x].forEach((y,d) => {
        const nil = !y && deficit === 0 && parent[0] === x && side(0) === d;
        if (!y && !nil) return;
        edges.push({ ...edge('n'+x, 'n'+y), side: d ? 'right' : 'left' });
        if (nil) nodes.push({ ...node('n0', 'NIL', 'active'), rbColor: 'black', rbDoubleBlack: true });
        else visit(y);
      });
    }
    visit(root);
    if (!root) nodes.push({ ...node('n0', 'NIL'), rbColor: 'black' });
    const scene = treeScene(nodes, edges, operation+'('+target+')');
    scene.rbStatus = { blackHeight: heights.size === 1 ? Math.min(...heights) : null, redRoot: red[root], redPair };
    steps.push(makeStep(steps.length, anchor, phase,
      scene, { 关键字: target, 根: root ? key[root] : 'NIL', 旋转次数: rotations }, caption));
  }
  // Promote child d; do not overwrite NIL's deletion parent when moving an empty branch.
  function rotate(x: number, d: number) {
    const y = child[x][d], mid = child[y][1-d];
    attach(parent[x], side(x), y);
    child[x][d] = mid;
    if (mid) parent[mid] = x;
    attach(y, 1-d, x);
    roles.clear();
    rotations++;
    show('rotate', d ? '左旋' : '右旋', d ? '右孩子上移，原支点成为左孩子。' : '左孩子上移，原支点成为右孩子。', y, d ? 'left' : 'right');
  }
  for (let i = 1; i < key.length; i++) {
    target = key[i];
    let p = 0, x = root;
    while (x) {
      show('find', '定位', '比较关键字，沿搜索路径向下。', x);
      p = x;
      x = child[p][Number(target > key[p])];
    }
    x = i;
    attach(p, Number(target > key[p]), x);
    red[x] = true;
    insertionRoles(x);
    show('insert', '插入', '新结点先着红色，保持各路径黑高。', x);
    while (red[parent[x]]) {
      p = parent[x];
      const g = parent[p], d = side(p), uncle = child[g][1-d];
      insertionRoles(x);
      if (red[uncle]) {
        red[p] = red[uncle] = false;
        red[g] = true;
        x = g;
        show('recolor', '变色', '父与叔变黑，祖父变红，向上检查。', g);
      } else {
        if (side(x) !== d) {
          rotate(p, 1-d);
          x = p;
          p = parent[x];
        }
        insertionRoles(x);
        red[p] = false;
        red[g] = true;
        show('paint', '变色', '父变黑，祖父变红，准备旋转。', p);
        rotate(g, d);
      }
    }
    roles.clear();
    red[root] = false;
    show('black', '插入完成', '根为黑色，各路径黑高相同。', i);
  }
  for (const [index, value] of targets.entries()) {
    operation = targets.length > 1 ? `${index+1}/${targets.length} · erase` : 'erase';
    target = value;
    let z = root;
    while (z && key[z] !== target) {
      show('lookup', '查找', '沿搜索路径定位待删除结点。', z);
      z = child[z][Number(target > key[z])];
    }
    if (!z) {
      show('missing', '完成', '未找到目标，树保持不变。', root);
      continue;
    }
    show('lookup', '查找', '找到待删除结点。', z);
    if (child[z][0] && child[z][1]) {
      let y = child[z][1];
      while (child[y][0]) y = child[y][0];
      show('successor', '后继', '选择右子树中最小的关键字替换目标。', y);
      key[z] = key[y];
      z = y;
    }
    let x = child[z][0] || child[z][1];
    attach(parent[z], side(z), x);
    deficit = red[z] ? undefined : x;
    show('remove', '删除', red[z] ? '移除红结点，无需修复。' : '移除黑结点，检查替代位置的黑高。', x);
    if (!red[z]) {
      while (x !== root && !red[x]) {
        const p = parent[x], d = side(x), other = 1-d;
        let w = child[p][other];
        if (red[w]) {
          red[w] = false;
          red[p] = true;
          show('sibling', '变色', '红兄弟变黑，父变红，旋转后重新取兄弟。', w);
          rotate(p, other);
          w = child[p][other];
        }
        if (!red[child[w][0]] && !red[child[w][1]]) {
          red[w] = true;
          x = p;
          roles.clear();
          deficit = x;
          show('up', '向上修复', '兄弟两侧均黑，兄弟变红，缺黑位置上移。', x);
        } else {
          if (!red[child[w][other]]) {
            red[child[w][d]] = false;
            red[w] = true;
            show('near', '变色', '近侄变黑，旋转兄弟使远侄为红。', w);
            rotate(w, d);
            w = child[p][other];
          }
          red[w] = red[p];
          red[p] = red[child[w][other]] = false;
          show('far', '变色', '兄弟继承父色，父与远侄变黑。', w);
          deficit = undefined;
          rotate(p, other);
          x = root;
        }
      }
      deficit = undefined;
      roles.clear();
      red[x] = false;
      show('restore', '恢复黑高', '替代结点着黑，黑高恢复一致。', x);
    }
    if (index < targets.length - 1) show('done', '删除完成', '根为黑色，各路径黑高相同。', root);
  }
  if (steps.at(-1)?.anchor !== 'missing') show('done', '完成', '根为黑色，各路径黑高相同。', root);
  return steps;
}

function redBlack(deleting: boolean): AlgorithmMeta {
  return {
    slug: deleting ? 'tree/rb-delete' : 'tree/rb-insert',
    title: deleting ? '红黑树 · 删除' : '红黑树 · 插入',
    chapter: '第 7 章 树和二叉树', category: 'ch7', difficulty: '进阶',
    summary: deleting ? '定位目标，用后继替换双孩子结点，再修复黑高。' : '从红结点开始，通过变色与旋转消除连续红色。',
    complexity: { time: 'O(log n)', space: 'O(1)', extra: '单次操作，不含建树' },
    defaultInput: deleting ? [7,3,18,10,22,8,11,26,3] : [41,38,31,12,19,8],
    examples: deleting ? [
      { label: '综合案例', input: encodeRbDelete([2,5,6,10,3,7,12,1,11,4,8,9], [2,2,6,10,4,12,5,8,9,3,1,11,7]) },
      { label: '删除红叶', input: [20,10,30,10] },
      { label: '删除黑叶', input: [7,3,18,10,22,8,11,26,3] },
      { label: '删除根结点', input: [20,10,30,25,40,20] },
      { label: '黑结点带红孩子', input: [20,10,30,5,10] },
      { label: '双孩子与后继', input: [20,10,30,5,15,10] },
      { label: '红兄弟', input: [1,2,3,4,5,6,1] },
      { label: '黑兄弟与两黑侄', input: [1,2,3,4,5,6,7,8,1] },
      { label: '近侄红、远侄黑', input: [2,1,4,3,1] },
      { label: '远侄红', input: [1,2,3,4,1] },
      { label: '缺黑向上传递', input: [1,2,3,4,5,6,7,8,9,10,1] },
      { label: '目标不存在', input: [20,10,30,15] },
    ] : [
      { label: '综合案例', input: [12,8,1,2,10,3,7,4,9,5,11,6] },
      { label: '插入根结点', input: [20] },
      { label: '父结点为黑', input: [20,10] },
      { label: 'LL · 右旋', input: [30,20,10] },
      { label: 'RR · 左旋', input: [10,20,30] },
      { label: 'LR · 先左后右', input: [30,10,20] },
      { label: 'RL · 先右后左', input: [10,30,20] },
      { label: '连续变色', input: [1,2,3,4,5,6,7,8,9,10] },
      { label: '父叔同红', input: [20,10,30,5] },
    ],
    inputHint: deleting ? '输入 1–12 个互异整数建树。删除目标可用逗号分隔，按顺序执行。' : '输入 1–12 个互异整数。蓝色外圈标出当前结点。',
    input: { format: deleting ? 'search-target' : undefined, min: -999, max: deleting ? 1000 : 999,
      minLen: deleting ? 2 : 1, maxLen: deleting ? 26 : 12,
      check: input => {
        const { keys, targets } = deleting ? decodeRbDelete(input) : { keys: input, targets: [] };
        if (!keys.length || keys.length > 12 || (deleting && !targets.length) || targets.length > 13 || targets.includes(1000))
          return '建树需 1–12 个整数，删除目标需 1–13 个整数';
        return new Set(keys).size === keys.length ? null : '关键字必须互不相同';
      },
      random: () => {
        const keys = new Set<number>();
        while (keys.size < 8) keys.add(10 + Math.floor(Math.random()*90));
        const values = [...keys];
        if (deleting) values.push(values[Math.floor(Math.random()*values.length)]);
        return values;
      } },
    code: rbCode(deleting),
    runnable: (lang, input, code) => rbExample(deleting, lang, input, code),
    doc: [
      { heading: '红黑性质', body: '根和空叶 NIL 均为黑色，红结点的孩子必须是黑色。从任一结点到其各空叶的黑结点数相同。' },
      { heading: '旋转与变色', body: deleting ? '删除黑结点后，观察兄弟及其两个孩子的颜色。通过变色和旋转补齐缺少的黑色。' : '父叔同红时向上变色。叔为黑色时，折线先转成直线，再旋转祖父。' },
    ],
    quiz: [{ q: '红结点可以有红孩子吗？', options: ['可以', '不可以'], answer: 1, explain: '红结点的孩子必须是黑色。' }],
    generate: input => traceTree(input, deleting),
  };
}
export const rbInsert = redBlack(false);
export const rbDelete = redBlack(true);
