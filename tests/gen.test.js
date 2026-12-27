const S = require('../sudoku.js');
const assert = require('assert');
// Independent brute-force solution counter (does not reuse the grader).
function countSolutions(g, limit = 2) {
  let best = -1, opts = null;
  for (let c = 0; c < 81; c++) {
    if (g[c]) continue;
    const r = Math.floor(c / 9), k = c % 9, used = new Set();
    for (let i = 0; i < 9; i++) { used.add(g[r*9+i]); used.add(g[i*9+k]); used.add(g[(r - r%3 + Math.floor(i/3))*9 + k - k%3 + i%3]); }
    const o = [1,2,3,4,5,6,7,8,9].filter(d => !used.has(d));
    if (!opts || o.length < opts.length) { best = c; opts = o; }
  }
  if (best < 0) return 1;
  let n = 0;
  for (const d of opts) { g[best] = d; n += countSolutions(g, limit - n); g[best] = 0; if (n >= limit) break; }
  return n;
}
for (const level of ['easy', 'medium', 'hard']) {
  const N = 200; let givens = [], max = 0, total = 0;
  for (let i = 0; i < N; i++) {
    const t = Date.now(); const { puzzle, solution } = S.generate(level); const ms = Date.now() - t;
    total += ms; max = Math.max(max, ms);
    assert.strictEqual(countSolutions(puzzle.slice()), 1);
    puzzle.forEach((d, c) => d && assert.strictEqual(d, solution[c]));
    for (let c = 0; c < 81; c++) assert(S.PEERS[c].every(p => solution[p] !== solution[c]));
    const r = S.solve(puzzle, S.ADVANCED); assert(r.solved); assert.deepStrictEqual(r.grid, solution);
    if (level === 'hard') assert(!S.solve(puzzle, S.SINGLES).solved);
    givens.push(puzzle.filter(Boolean).length);
  }
  console.log(level, 'n=', N, 'givens', Math.min(...givens), '-', Math.max(...givens), 'avg ms', (total/N).toFixed(1), 'max ms', max);
}
