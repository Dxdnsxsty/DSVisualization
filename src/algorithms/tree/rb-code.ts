import { decodeRbDelete } from '../../engine/input';
import { lines } from './code-lines';

const cpp = `
#include <iostream>
using namespace std;
int c[13][2], p[13], key[13], root;
bool red[13];
int side(int x) { return c[p[x]][1] == x; }
void linkTo(int a, int d, int b) {
    if (a) c[a][d] = b;
    else root = b;
    p[b] = a;
}
void rotate(int x, int d) { @rotate
    int y = c[x][d], mid = c[y][1-d];
    linkTo(p[x], side(x), y);
    c[x][d] = mid;
    if (mid) p[mid] = x;
    linkTo(y, 1-d, x);
}
void insert(int x, int k) {
    int a = 0, b = root;
    while (b) { @find
        a = b; b = c[b][k > key[b]];
    }
    key[x] = k;
    linkTo(a, k > key[a], x);
    red[x] = true; @insert
    while (red[p[x]]) {
        a = p[x];
        int g = p[a], d = side(a), u = c[g][1-d];
        if (red[u]) {
            red[a] = red[u] = false; @recolor
            red[g] = true; x = g;
        } else {
            if (side(x) != d) {
                rotate(a, 1-d); x = a; a = p[x];
            }
            red[a] = false; red[g] = true; @paint
            rotate(g, d);
        }
    }
    red[root] = false; @black
}
`;
const cppDelete = `
void erase(int k) {
    int z = root;
    while (z && key[z] != k) z = c[z][k > key[z]]; @lookup
    if (!z) return; @missing
    if (c[z][0] && c[z][1]) {
        int y = c[z][1];
        while (c[y][0]) y = c[y][0]; @successor
        key[z] = key[y]; z = y;
    }
    int x = c[z][0] ? c[z][0] : c[z][1];
    linkTo(p[z], side(z), x); @remove
    if (red[z]) return;
    while (x != root && !red[x]) {
        int a = p[x], d = side(x), o = 1-d, w = c[a][o];
        if (red[w]) {
            red[w] = false; red[a] = true; @sibling
            rotate(a, o); w = c[a][o];
        }
        if (!red[c[w][0]] && !red[c[w][1]]) {
            red[w] = true; x = a; @up
        } else {
            if (!red[c[w][o]]) {
                red[c[w][d]] = false; red[w] = true; @near
                rotate(w, d); w = c[a][o];
            }
            red[w] = red[a]; @far
            red[a] = red[c[w][o]] = false;
            rotate(a, o); x = root;
        }
    }
    red[x] = false; @restore
}
`;

const python = `
c = [[0, 0] for _ in range(13)]
p, key, red = [0]*13, [0]*13, [False]*13
root = 0
def side(x):
    return int(c[p[x]][1] == x)

def link(a, d, b):
    global root
    if a: c[a][d] = b
    else: root = b
    p[b] = a

def rotate(x, d): @rotate
    y = c[x][d]
    mid = c[y][1-d]
    link(p[x], side(x), y)
    c[x][d] = mid
    if mid: p[mid] = x
    link(y, 1-d, x)

def insert(x, k):
    a, b = 0, root
    while b: @find
        a, b = b, c[b][k > key[b]]
    key[x] = k
    link(a, k > key[a], x)
    red[x] = True @insert
    while red[p[x]]:
        a = p[x]
        g, d = p[a], side(a)
        u = c[g][1-d]
        if red[u]:
            red[a] = red[u] = False @recolor
            red[g] = True
            x = g
        else:
            if side(x) != d:
                rotate(a, 1-d)
                x, a = a, p[a]
            red[a], red[g] = False, True @paint
            rotate(g, d)
    red[root] = False @black
`;
const pyDelete = `
def erase(k):
    z = root
    while z and key[z] != k: @lookup
        z = c[z][k > key[z]]
    if not z: return @missing
    if all(c[z]):
        y = c[z][1]
        while c[y][0]: y = c[y][0] @successor
        key[z], z = key[y], y
    x = c[z][0] or c[z][1]
    link(p[z], side(z), x) @remove
    if red[z]: return
    while x != root and not red[x]:
        a, d = p[x], side(x)
        o = 1-d
        w = c[a][o]
        if red[w]:
            red[w], red[a] = False, True @sibling
            rotate(a, o)
            w = c[a][o]
        if not any(red[i] for i in c[w]):
            red[w], x = True, a @up
        else:
            if not red[c[w][o]]:
                red[c[w][d]], red[w] = False, True @near
                rotate(w, d)
                w = c[a][o]
            red[w] = red[a] @far
            red[a] = red[c[w][o]] = False
            rotate(a, o)
            x = root
    red[x] = False @restore
`;

export function rbCode(deleting: boolean) {
  return {
    cpp: lines(cpp + (deleting ? cppDelete : '') + '\n// Tree rooted at root @done'),
    python: lines(python + (deleting ? pyDelete : '') + '\n# Tree rooted at root @done'),
  };
}

export function rbExample(deleting: boolean, lang: string, input: number[], code: string) {
  const { keys: values, targets } = deleting ? decodeRbDelete(input) : { keys: input, targets: [] };
  const keys = values.join(', ');
  return lang === 'python' ? `${code}
def visit(x):
    if x:
        visit(c[x][0])
        print(key[x], 'R' if red[x] else 'B')
        visit(c[x][1])
for i, k in enumerate([${keys}], 1):
    insert(i, k)
${targets.map(k => 'erase('+k+')').join('\n')}
visit(root)` : `${code}
void visit(int x) {
    if (!x) return;
    visit(c[x][0]);
    cout << key[x] << (red[x] ? " R" : " B") << endl;
    visit(c[x][1]);
}
int main() {
    int i = 0;
    for (int k : {${keys}}) insert(++i, k);
    ${targets.map(k => 'erase('+k+');').join('\n    ')}
    visit(root);
}`;
}
