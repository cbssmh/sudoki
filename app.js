(function () {
  const KEY = 'sudoku-v2';
  const OLD_KEY = 'sudoku-v1'; // one game only; moved over on first run
  const $ = id => document.getElementById(id);
  let game = null;       // { level, puzzle, solution, values, notes, history }
  let selected = -1;
  let noteMode = false;
  let wrong = new Set(); // filled only by the Check button

  let games = {}; // one saved game per level
  const save = () => {
    games[game.level] = game;
    try { localStorage.setItem(KEY, JSON.stringify({ current: game.level, games })); } catch (e) {}
  };
  const valid = g => g && g.values.length === 81 && g.solution.length === 81 && g.notes.length === 81;
  function load() {
    try {
      const store = JSON.parse(localStorage.getItem(KEY));
      if (store && valid(store.games[store.current])) { games = store.games; return games[store.current]; }
      const old = JSON.parse(localStorage.getItem(OLD_KEY));
      if (valid(old)) { games = { [old.level]: old }; return old; }
    } catch (e) {}
    return null;
  }

  // Goes to a level: its unfinished game if there is one, otherwise a new one.
  function pick(level) {
    const kept = games[level];
    if (!valid(kept) || kept.values.every((v, c) => v === kept.solution[c])) return newGame(level);
    open(kept);
  }

  function newGame(level) {
    const { puzzle, solution } = Sudoku.generate(level);
    open({ level, puzzle, solution, values: puzzle.slice(), notes: Array(81).fill(0), history: [] });
  }

  function open(next) {
    game = next;
    selected = -1;
    noteMode = false;
    wrong = new Set();
    cells.forEach(el => el.classList.remove('glow'));
    hideWin();
    save();
    render();
  }

  const solved = () => game.values.every((v, c) => v === game.solution[c]);

  // Cat pictures, collected one ninth per solved puzzle. Add new ones at the end.
  const PICTURES = [
    { src: 'cat-christmas.webp', note: '' },
    { src: 'cat-newyear.webp', note: '' },
    { src: 'cat-spring.webp', note: '' },
  ];
  const ORDER = [4, 0, 8, 2, 6, 1, 5, 7, 3]; // which tile opens next
  const CATS_KEY = 'sudoki-cats';
  let pieces = 0;
  try { pieces = Number(localStorage.getItem(CATS_KEY)) || 0; } catch (e) {}
  pieces = Math.max(0, Math.min(Math.floor(pieces), PICTURES.length * 9));
  function award() {
    if (game.awarded) return;
    game.awarded = true;
    if (pieces >= PICTURES.length * 9) return save();
    game.piece = ++pieces;
    try { localStorage.setItem(CATS_KEY, pieces); } catch (e) {}
    save();
  }
  function collage(picture, shown, fresh) {
    const board = document.createElement('span'); // a span, so that it may also sit inside a button
    board.className = 'collage';
    board.setAttribute('role', 'img');
    board.setAttribute('aria-label', `cat picture, ${shown} of 9 pieces`);
    for (let i = 0; i < 9; i++) {
      const tile = document.createElement('i');
      const turn = ORDER.indexOf(i);
      if (turn < shown) {
        const part = document.createElement('b');
        part.style.cssText = `left:${-(i % 3) * 100}%;top:${-Math.floor(i / 3) * 100}%;background-image:url(${picture.src})`;
        tile.append(part);
        if (turn === fresh) tile.className = 'fresh';
      }
      board.append(tile);
    }
    const box = document.createElement('figure');
    box.append(board);
    const caption = shown < 9 ? `${shown} / 9` : picture.note;
    if (caption) {
      const text = document.createElement('figcaption');
      text.textContent = caption;
      if (shown === 9) text.className = 'note';
      box.append(text);
    }
    return box;
  }
  // The card in the level popup shows the picture being collected now.
  function fillCard() {
    const n = Math.max(0, Math.min(PICTURES.length - 1, Math.floor(pieces / 9))), shown = Math.min(9, pieces - n * 9);
    const title = document.createElement('span'), count = document.createElement('small');
    title.textContent = 'My cats';
    count.textContent = `${shown} / 9`;
    title.append(count);
    $('catscard').replaceChildren(collage(PICTURES[n], shown).querySelector('.collage'), title);
    $('catscard').setAttribute('aria-label', `My cats, ${shown} of 9 pieces`);
  }
  function showAlbum() {
    $('cats').replaceChildren(...PICTURES.map((picture, n) => collage(picture, Math.max(0, Math.min(9, pieces - n * 9)))));
    $('album').showModal();
  }

  // Applies changes [cell, value, noteMask] as one undoable step.
  function apply(changes) {
    const before = changes.map(([c]) => [c, game.values[c], game.notes[c]]);
    for (const [c, v, n] of changes) {
      game.values[c] = v;
      game.notes[c] = n;
      wrong.delete(c);
    }
    game.history.push(before);
    save();
    render();
    celebrate(changes[0][0]);
    // Let the ripple finish before the full-screen view comes up.
    if (solved()) { award(); winTimer = setTimeout(showWin, 1400); }
  }

  // Kiki's looks for the finished screen; one is picked at random each time.
  const heroes = ['cat.webp', 'cat-glasses.webp'];
  let winTimer = 0;
  function showWin() {
    $('solvedlevel').textContent = game.level[0].toUpperCase() + game.level.slice(1) + ' solved';
    // The puzzle that filled a piece shows its picture; once every picture is complete, the big cat is back.
    const hero = document.querySelector('.hero'), prize = $('prize');
    const piece = game.piece, fresh = piece && (piece - 1) % 9;
    const collecting = piece > 0 && piece <= PICTURES.length * 9;
    prize.hidden = !collecting;
    hero.hidden = collecting;
    if (collecting) prize.replaceChildren(collage(PICTURES[Math.floor((piece - 1) / 9)], fresh + 1, fresh));
    else hero.src = heroes[Math.floor(Math.random() * heroes.length)];
    $('win').hidden = false;
    document.querySelector('main').inert = true;
    $('again').focus({ preventScroll: true });
  }
  function hideWin() {
    clearTimeout(winTimer);
    $('win').hidden = true;
    document.querySelector('main').inert = false;
  }

  // Ripples mint from the placed cell through a row, column or box that was just filled without a repeated digit.
  // It does not tell whether the digits are correct.
  function celebrate(cell) {
    if (!game.values[cell]) return;
    const lit = new Map(); // cell -> delay in seconds
    if (solved()) {
      for (let c = 0; c < 81; c++) lit.set(c, (Math.floor(c / 9) + c % 9) * 0.05);
    } else {
      const away = c => Math.hypot(Math.floor(c / 9) - Math.floor(cell / 9), c % 9 - cell % 9);
      for (const unit of Sudoku.UNITS) {
        if (!unit.includes(cell) || unit.some(c => !game.values[c])) continue;
        if (new Set(unit.map(c => game.values[c])).size === 9) unit.forEach(c => lit.set(c, away(c) * 0.045));
      }
    }
    for (const [c, delay] of lit) {
      const el = cells[c];
      el.classList.remove('glow');
      void el.offsetWidth; // restart the animation
      el.style.setProperty('--delay', delay + 's');
      el.classList.add('glow');
    }
  }

  const editable = () => selected >= 0 && !game.puzzle[selected] && !solved();

  function input(d) {
    if (!editable()) return;
    const c = selected, bit = 1 << (d - 1);
    if (noteMode) {
      if (!game.values[c]) apply([[c, 0, game.notes[c] ^ bit]]);
      return;
    }
    if (game.values[c] === d) return;
    const changes = [[c, d, 0]];
    for (const p of Sudoku.PEERS[c]) {
      if (game.notes[p] & bit) changes.push([p, game.values[p], game.notes[p] & ~bit]);
    }
    apply(changes);
  }

  function erase() {
    if (editable() && (game.values[selected] || game.notes[selected])) apply([[selected, 0, 0]]);
  }

  function undo() {
    if (solved()) return;
    const step = game.history.pop();
    if (!step) return;
    for (const [c, v, n] of step) {
      game.values[c] = v;
      game.notes[c] = n;
      wrong.delete(c);
    }
    save();
    render();
  }

  function check() {
    wrong = new Set();
    game.values.forEach((v, c) => { if (v && v !== game.solution[c]) wrong.add(c); });
    render(wrong.size ? `${wrong.size} wrong` : 'No mistakes so far');
  }

  function render(note) {
    const focus = selected >= 0 ? game.values[selected] : 0;
    cells.forEach((el, c) => {
      const v = game.values[c];
      el.classList.toggle('given', !!game.puzzle[c]);
      el.classList.toggle('peer', selected >= 0 && Sudoku.PEERS[selected].includes(c));
      el.classList.toggle('same', !!focus && v === focus);
      el.classList.toggle('selected', c === selected);
      el.classList.toggle('wrong', wrong.has(c));
      let label = v ? String(v) : 'empty';
      if (v || !game.notes[c]) {
        el.textContent = v || '';
      } else {
        const box = document.createElement('span');
        box.className = 'notes';
        const marks = [];
        for (let d = 1; d <= 9; d++) {
          const s = document.createElement('span');
          if (game.notes[c] & (1 << (d - 1))) {
            s.textContent = d;
            marks.push(d);
            if (d === focus) s.className = 'hit';
          }
          box.appendChild(s);
        }
        el.replaceChildren(box);
        label = 'notes ' + marks.join(' ');
      }
      el.setAttribute('aria-label', `row ${Math.floor(c / 9) + 1} column ${c % 9 + 1}: ${label}${wrong.has(c) ? ', wrong' : ''}`);
      el.setAttribute('aria-selected', c === selected);
    });
    // A digit is finished when all nine are on the board without clashing. Like the ripple,
    // this does not compare with the solution. The key still works, to fix a misplaced one.
    [...$('pad').children].forEach((key, i) => {
      const d = i + 1;
      const at = game.values.flatMap((v, c) => v === d ? [c] : []);
      const done = at.length === 9 && at.every(c => Sudoku.PEERS[c].every(p => game.values[p] !== d));
      key.classList.toggle('done', done);
      key.textContent = done ? '✓' : d;
      key.setAttribute('aria-label', done ? `${d}, all placed` : `${d}`);
    });
    $('level').textContent = game.level;
    $('notes').setAttribute('aria-pressed', noteMode);
    $('pad').classList.toggle('noting', noteMode);
    $('message').textContent = note || '';
  }

  const cells = [...Array(81)].map((_, c) => {
    const b = document.createElement('button');
    b.className = 'cell';
    b.setAttribute('role', 'gridcell');
    b.onanimationend = () => b.classList.remove('glow');
    b.onclick = () => { selected = c; render(); };
    // Tracks 4 and 8 are the gaps between the nine boxes.
    const r = Math.floor(c / 9), k = c % 9;
    b.style.gridRow = r + 1 + Math.floor(r / 3);
    b.style.gridColumn = k + 1 + Math.floor(k / 3);
    if (r % 3 === 0) b.classList.add('top');
    if (r % 3 === 2) b.classList.add('bottom');
    if (k % 3 === 0) b.classList.add('first');
    if (k % 3 === 2) b.classList.add('last');
    $('board').appendChild(b);
    return b;
  });
  for (let d = 1; d <= 9; d++) {
    const b = document.createElement('button');
    b.textContent = d;
    b.onclick = () => input(d);
    $('pad').appendChild(b);
  }
  $('notes').onclick = () => { noteMode = !noteMode; render(); };
  $('erase').onclick = erase;
  $('undo').onclick = undo;
  $('check').onclick = check;

  const picker = $('picker');
  $('level').onclick = $('again').onclick = () => { picker.returnValue = ''; fillCard(); picker.showModal(); };
  const confirmNew = $('confirm');
  $('new').onclick = () => {
    const name = game.level[0].toUpperCase() + game.level.slice(1);
    confirmNew.querySelector('p').textContent = `Start a new ${name} game?`;
    confirmNew.returnValue = '';
    confirmNew.showModal();
  };
  confirmNew.addEventListener('close', () => { if (confirmNew.returnValue) newGame(game.level); });

  // Lets the sheet slide away before the dialog closes; a dialog on its own just vanishes.
  function dismiss(dialog, value = '') {
    if (!dialog.open || dialog.classList.contains('closing')) return;
    dialog.classList.add('closing');
    setTimeout(() => {
      dialog.classList.remove('closing');
      dialog.close(value);
    }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 220);
  }
  // Every way out goes through dismiss: a button, Escape, or a tap outside the sheet.
  for (const dialog of [picker, confirmNew, $('album')]) {
    dialog.addEventListener('click', e => {
      const button = e.target.closest('button');
      if (button) { e.preventDefault(); dismiss(dialog, button.value); }
      else if (!e.target.closest('.sheet')) dismiss(dialog);
    });
    dialog.addEventListener('cancel', e => { e.preventDefault(); dismiss(dialog); });
  }

  const colours = ['#0a7268', '#d94a78', '#e8a0b4', '#7fc8b4', '#f2c14e'];
  for (let k = 0; k < 46; k++) {
    const piece = document.createElement('i');
    const angle = k / 46 * 2 * Math.PI, far = 26 + (k * 47) % 28;
    piece.style.cssText = `left:${50 + Math.cos(angle) * far}%;top:${44 + Math.sin(angle) * far}%;` +
      `background:${colours[k % colours.length]};--turn:${k * 37}deg;animation-delay:${0.75 + (k % 3) * 0.07}s`;
    $('confetti').appendChild(piece);
  }
  picker.addEventListener('close', () => {
    const value = picker.returnValue;
    if (value === 'cats') showAlbum();
    else if (value) pick(value);
  });

  // Physical keyboard, for playing on a computer.
  document.addEventListener('keydown', e => {
    if (picker.open || confirmNew.open || $('album').open || e.metaKey || e.ctrlKey) return;
    if (e.key >= '1' && e.key <= '9') input(Number(e.key));
    else if (e.key === 'Backspace' || e.key === 'Delete') erase();
  });

  // Blink: half, closed, half, open. The pause differs each time so it does not feel mechanical.
  const kiki = $('kiki');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const wait = ms => new Promise(done => setTimeout(done, ms));
  (async function blink() {
    for (;;) {
      await wait(2800 + Math.random() * 4200);
      if (still.matches || document.hidden) continue;
      for (const [eyes, ms] of [['half', 70], ['shut', 110], ['half', 90]]) {
        kiki.dataset.eyes = eyes;
        await wait(ms);
      }
      delete kiki.dataset.eyes;
    }
  })();

  // iOS can ignore the viewport setting; this stops its own pinch gesture as well.
  document.addEventListener('gesturestart', e => e.preventDefault());

  game = load();
  if (game) { render(); if (solved()) showWin(); } else newGame('easy');

  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
