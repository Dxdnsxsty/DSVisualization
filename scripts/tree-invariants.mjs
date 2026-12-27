import assert from 'node:assert/strict';

function verifyTree(scene, keys) {
  const nodes = new Map(scene.nodes.filter(n => n.value !== 'NIL').map(n => [n.id, n]));
  const children = new Set(scene.edges.map(e => e.to));
  const roots = [...nodes.keys()].filter(id => !children.has(id));
  assert.equal(roots.length, keys.length ? 1 : 0);
  if (keys.length) assert.equal(nodes.get(roots[0]).rbColor, 'black');
  const seen = new Set(), order = [];
  function visit(id, parentRed) {
    if (!id) return 1;
    assert(!seen.has(id));
    seen.add(id);
    const n = nodes.get(id);
    assert(['red','black'].includes(n.rbColor));
    const red = n.rbColor === 'red';
    assert(!(red && parentRed));
    const child = side => scene.edges.find(e => e.from === id && e.side === side)?.to;
    const left = visit(child('left'), red);
    order.push(Number(n.value));
    const right = visit(child('right'), red);
    assert.equal(left, right, 'black height mismatch');
    return left + Number(!red);
  }
  visit(roots[0], false);
  assert.deepEqual(order, [...keys].sort((a,b) => a-b));
  assert.equal(seen.size, nodes.size);
}

export function checkTrees(get) {
  const insert = get('tree/rb-insert'), remove = get('tree/rb-delete'), uf = get('tree/union-find');
  const turns = { LL: ['right'], RR: ['left'], LR: ['left','right'], RL: ['right','left'] };
  const cases = { '红兄弟': 'sibling', '黑兄弟与两黑侄': 'up', '近侄红、远侄黑': 'near',
    '远侄红': 'far', '双孩子与后继': 'successor', '目标不存在': 'missing' };
  for (const algo of [insert, remove]) {
    for (const { label, input } of algo.examples) {
      const steps = algo.generate(input);
      const last = steps.at(-1).scene;
      assert(!last.rbStatus.redRoot && !last.rbStatus.redPair && last.rbStatus.blackHeight !== null, label);
      assert(!last.nodes.some(n => n.rbDoubleBlack || n.label || n.treeTurn), label);
      if (label === '综合案例' && algo === remove) {
        const cut = input.indexOf(1000);
        const remaining = new Set(input.slice(0,cut));
        const completed = steps.filter(s => ['done','missing'].includes(s.anchor));
        assert.deepEqual(completed.map(s => s.vars.关键字), input.slice(cut+1));
        for (const s of completed) {
          remaining.delete(s.vars.关键字);
          verifyTree(s.scene, [...remaining]);
        }
        assert.equal(remaining.size, 0);
        for (const anchor of Object.values(cases)) assert(steps.some(s => s.anchor === anchor), anchor);
        for (const anchor of ['sibling','near','far']) {
          const sides = steps.filter(s => s.anchor === anchor).map(({scene}) => {
            const key = label => Number(scene.nodes.find(n => n.label === label).value);
            return key('兄弟') > key('父');
          });
          assert.equal(new Set(sides).size, 2, anchor);
        }
        assert(steps.some((s,i) => s.anchor === 'up' && steps[i+1]?.anchor === 'up'));
        assert(steps.some(s => s.anchor === 'remove' && s.scene.nodes.some(n => n.state === 'active' && n.rbColor === 'red')));
        assert(steps.some(s => s.anchor === 'remove' && s.caption.includes('移除红结点')));
      } else verifyTree(last, algo === insert ? input : input.slice(0,-1).filter(x => x !== input.at(-1)));
      if (label === '综合案例' && algo === insert) {
        const trace = steps.map(s => s.scene.nodes.find(n => n.treeTurn)?.treeTurn ?? s.anchor).join(' ');
        for (const pattern of ['insert paint right','insert paint left','insert left paint right','insert right paint left','recolor recolor'])
          assert(trace.includes(pattern), pattern);
      }
      const expected = turns[label.slice(0,2)];
      if (expected) assert.deepEqual(steps.flatMap(s => s.scene.nodes.map(n => n.treeTurn).filter(Boolean)), expected);
      if (cases[label]) assert(steps.some(s => s.anchor === cases[label]), label);
      if (label === '连续变色') assert(steps.some((s,i) => s.anchor === 'recolor' && steps[i+1]?.anchor === 'recolor'));
      if (label === '缺黑向上传递') assert(steps.some(s => s.anchor === 'up' && s.scene.nodes.some(n => n.rbDoubleBlack)));
      if (label === '红兄弟') assert(steps.find(s => s.anchor === 'sibling').scene.nodes.some(n => n.rbDoubleBlack && n.value === 'NIL'));
    }
  }
  const avl = get('tree/avl-insert');
  for (const { label, input } of avl.examples) {
    const steps = avl.generate(input);
    if (label === '综合案例') for (const type of Object.keys(turns))
      assert(steps.some(s => s.caption.includes(type + ' 型')), type);
    const expected = turns[label.slice(0,2)];
    if (expected) assert.deepEqual(steps.flatMap(s => s.scene.nodes.map(n => n.treeTurn).filter(Boolean)), expected);
    for (const { scene, vars } of steps) {
      const { nodes, edges } = scene;
      const seen = new Set();
      let balanced = true;
      function visit(n) {
        if (!n) return 0;
        assert(!seen.has(n.id));
        seen.add(n.id);
        const child = side => nodes.find(m => edges.some(e => e.from === n.id && e.side === side && e.to === m.id));
        const l = visit(child('left')), r = visit(child('right'));
        const h = 1 + Math.max(l,r);
        if (Math.abs(l-r) > 1) balanced = false;
        assert.equal(n.badge, 'h=' + h);
        assert.equal(n.label, 'bf=' + (l-r));
        return h;
      }
      const height = visit(nodes.find(n => n.value === String(vars.根)));
      assert.equal(seen.size, nodes.length, label);
      assert.deepEqual(scene.avlStatus, { height, balanced });
    }
    assert(steps.at(-1).scene.avlStatus.balanced);
  }
  let seed = 174;
  const random = n => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed % n;
  };
  const anchors = new Set();
  for (let i=0; i<96; i++) {
    const keys = Array.from({length:1+i%12}, (_,j) => j-5);
    for (let j=keys.length-1; j>0; j--) {
      const k = random(j+1);
      [keys[k],keys[j]] = [keys[j],keys[k]];
    }
    const trace = insert.generate(keys);
    trace.filter(s => s.anchor === 'black').forEach((s,k) => verifyTree(s.scene, keys.slice(0,k+1)));
    for (const target of [...keys,999]) {
      const steps = remove.generate([...keys,target]);
      steps.forEach(s => anchors.add(s.anchor));
      verifyTree(steps.at(-1).scene, keys.filter(k => k !== target));
    }
  }
  for (const anchor of ['sibling','near','far','up','successor','missing']) assert(anchors.has(anchor), anchor);
  for (const input of [uf.defaultInput, [4,2], [5,1,2,2,1,3,3,5], [6,1,2,3,4,3,5,2,5,1]]) {
    const trace = uf.generate(input);
    const groups = Array.from({length:input[0]}, (_,i) => i+1);
    for (let i=1; i<input.length-1; i+=2) {
      const a = groups[input[i]-1], b = groups[input[i+1]-1];
      groups.forEach((g,j) => { if (g === b) groups[j] = a; });
    }
    const last = trace.at(-1);
    const p = [0,...last.scene.aux.nodes.map(n => Number(n.value))];
    const root = x => {
      for (let i=0; i<groups.length; i++) {
        if (x === p[x]) return x;
        x = p[x];
      }
      assert.fail('cycle in parent pointers');
    };
    for (let a=1; a<p.length; a++) for (let b=1; b<p.length; b++)
      assert.equal(root(a) === root(b), groups[a-1] === groups[b-1]);
    assert.equal(last.vars.集合数, new Set(groups).size);
    assert.equal(p[input.at(-1)], root(input.at(-1)));
  }
  assert.equal(uf.generate(uf.defaultInput).filter(s => s.anchor === 'compress').length, 2);
}
