// Sudoku generator and grader. Every technique used here is a sound deduction,
// so a puzzle the solver can finish has exactly one solution.
(function (root) {
  const ROWS = [], COLS = [], BOXES = [];
  for (let i = 0; i < 9; i++) {
    ROWS.push([...Array(9)].map((_, j) => i * 9 + j));
    COLS.push([...Array(9)].map((_, j) => j * 9 + i));
    BOXES.push([...Array(9)].map((_, j) =>
      (Math.floor(i / 3) * 3 + Math.floor(j / 3)) * 9 + (i % 3) * 3 + (j % 3)));
  }
  const UNITS = [...BOXES, ...ROWS, ...COLS];
  const PEERS = [...Array(81)].map((_, c) => {
    const set = new Set(UNITS.filter(u => u.includes(c)).flat());
    set.delete(c);
    return [...set];
  });
  const bit = d => 1 << (d - 1);
  const count = m => { let n = 0; while (m) { m &= m - 1; n++; } return n; };
  const digitOf = m => 32 - Math.clz32(m);

  function place(grid, cand, c, d) {
    grid[c] = d;
    cand[c] = 0;
    for (const p of PEERS[c]) cand[p] &= ~bit(d);
  }

  function hiddenSingle(grid, cand) {
    for (const unit of UNITS) {
      for (let d = 1; d <= 9; d++) {
        const spots = unit.filter(c => cand[c] & bit(d));
        if (spots.length === 1) { place(grid, cand, spots[0], d); return true; }
      }
    }
    return false;
  }

  function nakedSingle(grid, cand) {
    for (let c = 0; c < 81; c++) {
      if (count(cand[c]) === 1) { place(grid, cand, c, digitOf(cand[c])); return true; }
    }
    return false;
  }

  function remove(cand, cells, mask) {
    let changed = false;
    for (const c of cells) if (cand[c] & mask) { cand[c] &= ~mask; changed = true; }
    return changed;
  }

  // A digit confined to the overlap of two units is removed from the rest of the other.
  function lockedCandidates(grid, cand) {
    for (const a of UNITS) {
      for (let d = 1; d <= 9; d++) {
        const spots = a.filter(c => cand[c] & bit(d));
        if (spots.length < 2) continue;
        for (const b of UNITS) {
          if (a === b || !spots.every(c => b.includes(c))) continue;
          if (remove(cand, b.filter(c => !spots.includes(c)), bit(d))) return true;
        }
      }
    }
    return false;
  }

  function nakedPair(grid, cand) {
    for (const unit of UNITS) {
      const twos = unit.filter(c => count(cand[c]) === 2);
      for (let i = 0; i < twos.length; i++) {
        for (let j = i + 1; j < twos.length; j++) {
          const m = cand[twos[i]];
          if (cand[twos[j]] !== m) continue;
          if (remove(cand, unit.filter(c => c !== twos[i] && c !== twos[j]), m)) return true;
        }
      }
    }
    return false;
  }

  function hiddenPair(grid, cand) {
    for (const unit of UNITS) {
      for (let a = 1; a <= 9; a++) {
        const sa = unit.filter(c => cand[c] & bit(a));
        if (sa.length !== 2) continue;
        for (let b = a + 1; b <= 9; b++) {
          const sb = unit.filter(c => cand[c] & bit(b));
          if (sb.length !== 2 || sa[0] !== sb[0] || sa[1] !== sb[1]) continue;
          if (remove(cand, sa, 511 & ~(bit(a) | bit(b)))) return true;
        }
      }
    }
    return false;
  }

  // Runs the listed techniques, easiest first. Reports which ones were needed.
  function solve(puzzle, techniques) {
    const grid = Array(81).fill(0), cand = Array(81).fill(511);
    puzzle.forEach((d, c) => { if (d) place(grid, cand, c, d); });
    const used = new Set();
    let progress = true;
    while (progress) {
      progress = false;
      for (const t of techniques) {
        if (t(grid, cand)) { used.add(t.name); progress = true; break; }
      }
    }
    return { solved: grid.every(Boolean), grid, used };
  }

  const SINGLES = [hiddenSingle, nakedSingle];
  const ADVANCED = [...SINGLES, lockedCandidates, nakedPair, hiddenPair];

  const LEVELS = {
    // Easy: only "this digit has one possible place", with plenty of givens.
    easy:   { techniques: [hiddenSingle], minGivens: 40, accepts: () => true },
    // Medium: also "this cell has one possible digit", with fewer givens.
    medium: { techniques: SINGLES, minGivens: 30, accepts: r => r.used.has('nakedSingle') },
    // Hard: cannot be finished without locked candidates or pairs.
    hard:   { techniques: ADVANCED, minGivens: 22, accepts: (r, p) => !solve(p, SINGLES).solved },
  };

  function shuffle(a, random) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function fullGrid(random) {
    const g = Array(81).fill(0);
    (function fill(c) {
      if (c === 81) return true;
      for (const d of shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], random)) {
        if (PEERS[c].some(p => g[p] === d)) continue;
        g[c] = d;
        if (fill(c + 1)) return true;
      }
      g[c] = 0;
      return false;
    })(0);
    return g;
  }

  function generate(level, random = Math.random) {
    const { techniques, minGivens, accepts } = LEVELS[level];
    for (;;) {
      const solution = fullGrid(random);
      const puzzle = solution.slice();
      let givens = 81;
      for (const c of shuffle([...Array(81).keys()], random)) {
        if (givens <= minGivens) break;
        puzzle[c] = 0;
        if (solve(puzzle, techniques).solved) givens--;
        else puzzle[c] = solution[c];
      }
      const result = solve(puzzle, techniques);
      if (accepts(result, puzzle)) return { puzzle, solution };
    }
  }

  const api = { generate, solve, SINGLES, ADVANCED, PEERS, UNITS };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Sudoku = api;
})(this);
