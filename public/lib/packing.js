// Each strip spans the container height. Its segments are guaranteed to tile it.
const blueprints = [
  [
    [[3, 2, 1], [2, 3], [1, 3]],
    [[4, 2, 1], [2, 2, 1]],
    [[2, 3], [2, 3], [2, 2, 1]]
  ],
  [
    [[4, 1, 3], [2, 2, 2], [2, 4]],
    [[3, 2, 2], [3, 1, 3], [2, 4]],
    [[4, 2, 2], [3, 1, 3], [1, 4]],
    [[3, 1, 3], [2, 2, 2], [3, 2, 2]]
  ],
  [
    [[3, 1, 3], [2, 2, 2], [3, 1, 1, 2]],
    [[4, 1, 1, 2], [2, 2, 2], [2, 1, 3]],
    [[3, 1, 3], [3, 2, 2], [2, 1, 3]],
    [[2, 2, 2], [2, 1, 3], [3, 1, 3], [1, 4]]
  ]
];

export function createPuzzle(level = 1, seed = 0) {
  const patterns = blueprints[level - 1];
  if (!patterns) throw new RangeError('Expected difficulty 1, 2 or 3');
  let state = seed >>> 0;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const pieces = patterns[state % patterns.length].flatMap(([w, ...heights]) =>
    heights.map(h => ({w, h}))
  );
  if (level !== 1 || state !== 0) {
    for (let i = pieces.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [pieces[i], pieces[j]] = [pieces[j], pieces[i]];
    }
    for (const piece of pieces) {
      if (random() < 0.5) [piece.w, piece.h] = [piece.h, piece.w];
    }
  }
  return {cols: level === 1 ? 6 : 8, rows: level === 1 ? 3 : 4,
    pieces: pieces.map((piece, id) => ({id, ...piece}))};
}

export function dimensions(piece, rotated) {
  return rotated ? {w: piece.h, h: piece.w} : {w: piece.w, h: piece.h};
}

function bounds(puzzle, placement) {
  if (!placement || typeof placement.rotated !== 'boolean') return null;
  const {id, x, y, rotated} = placement;
  const piece = puzzle.pieces.find(p => p.id === id);
  if (!piece || !Number.isInteger(x) || !Number.isInteger(y)) return null;
  const {w, h} = dimensions(piece, rotated);
  if (x < 0 || y < 0 || x + w > puzzle.cols || y + h > puzzle.rows) return null;
  return {x, y, w, h};
}

function occupiedRows(puzzle, placements, movingId) {
  const rows = Array(puzzle.rows).fill(0);
  const seen = new Set();
  for (const p of placements) {
    if (p && p.id === movingId && movingId !== undefined) continue;
    const rect = bounds(puzzle, p);
    if (!rect || seen.has(p.id)) return null;
    seen.add(p.id);
    const mask = ((1 << rect.w) - 1) << rect.x;
    for (let y = rect.y; y < rect.y + rect.h; y++) {
      if (rows[y] & mask) return null;
      rows[y] |= mask;
    }
  }
  return rows;
}

function fits(rows, y, h, mask) {
  for (let i = y; i < y + h; i++) if (rows[i] & mask) return false;
  return true;
}

export function canPlace(puzzle, placements, placement) {
  const rect = bounds(puzzle, placement);
  if (!rect) return false;
  const rows = occupiedRows(puzzle, placements, placement.id);
  return !!rows && fits(rows, rect.y, rect.h, ((1 << rect.w) - 1) << rect.x);
}

export function isSolved(puzzle, placements) {
  if (placements.length !== puzzle.pieces.length) return false;
  const rows = occupiedRows(puzzle, placements);
  return !!rows && rows.every(row => row === (1 << puzzle.cols) - 1);
}

export function hint(puzzle, placements) {
  const rows = occupiedRows(puzzle, placements);
  if (!rows) return null;
  const full = (1 << puzzle.cols) - 1;
  const available = puzzle.pieces.filter(piece => !placements.some(p => p.id === piece.id));
  const path = [];
  function solve(remaining) {
    const y = rows.findIndex(row => row !== full);
    if (y === -1) return remaining.length === 0;
    // Any rectangle covering the first empty cell must start there.
    let x = 0;
    while (rows[y] & (1 << x)) x++;
    const tried = new Set();
    for (const piece of remaining) {
      for (const rotated of [false, true]) {
        const {w, h} = dimensions(piece, rotated);
        const shape = w * 10 + h;
        if (tried.has(shape)) continue;
        tried.add(shape);
        const mask = ((1 << w) - 1) << x;
        if (x + w > puzzle.cols || y + h > puzzle.rows || !fits(rows, y, h, mask)) continue;
        for (let i = y; i < y + h; i++) rows[i] |= mask;
        path.push({id: piece.id, x, y, rotated});
        if (solve(remaining.filter(p => p !== piece))) return true;
        path.pop();
        for (let i = y; i < y + h; i++) rows[i] ^= mask;
      }
    }
    return false;
  }
  return solve(available) ? path[0] ?? null : null;
}
