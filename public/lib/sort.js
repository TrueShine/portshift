// Rows within each stack run from the yard floor to the spreader.
/** @type {[number, ...number[][][]][]} */
const yards = [
  [2, [[0,1],[1,2],[2,0]]],
  [2, [[0,1],[1,2],[2,3],[3,0]], [[0,3],[1,2],[2,1],[3,0]]],
  [3, [[0,1,2],[1,2,0],[2,0,1]], [[0,2,1],[0,1,2],[1,2,0]]],
  [3, [[0,1,2],[1,2,3],[2,3,0],[3,0,1]], [[0,3,1],[1,2,0],[2,1,3],[3,0,2]]],
  [3, [[2,0,3],[2,2,0],[3,3,4],[4,0,1],[4,1,1]], [[0,3,0],[0,2,2],[3,4,3],[2,1,1],[1,4,4]]],
  [3, [[0,1,2],[1,2,3],[2,3,4],[3,4,0],[4,0,1]], [[0,4,2],[1,0,3],[2,3,1],[3,2,4],[4,1,0]]]
];

export function validMove(stacks, height, from, to) {
  if (!Number.isInteger(from) || !Number.isInteger(to) || from === to) return false;
  const source = stacks[from], target = stacks[to];
  return !!(source?.length && target && target.length < height &&
    (target.length === 0 || source.at(-1) === target.at(-1)));
}

export function move(stacks, height, from, to) {
  if (!validMove(stacks, height, from, to)) throw new RangeError('Illegal yard move');
  const next = stacks.map(stack => stack.slice());
  next[to].push(next[from].pop());
  return next;
}

export function solved(stacks, height) {
  return stacks.every(stack => !stack.length ||
    (stack.length === height && stack.every(color => color === stack[0])));
}

// Each color can preserve at most one bottom run. All other boxes must move.
function remainingMoves(stacks) {
  const longest = [0,0,0,0,0];
  let count = 0;
  for (const stack of stacks) {
    if (!stack.length) continue;
    count += stack.length;
    let run = 1;
    while (run < stack.length && stack[run] === stack[0]) run++;
    longest[stack[0]] = Math.max(longest[stack[0]], run);
  }
  return count - longest.reduce((sum, n) => sum + n, 0);
}

function key(stacks) {
  return stacks.map(stack => stack.join('')).sort().join('.');
}

function shortest(stacks, height) {
  const counts = [0,0,0,0,0];
  for (const stack of stacks) {
    if (stack.length > height) return null;
    for (const c of stack) {
      if (!Number.isInteger(c) || c < 0 || c >= counts.length) return null;
      counts[c]++;
    }
  }
  if (counts.some(count => count !== 0 && count !== height)) return null;
  const work = stacks.map(stack => stack.slice());
  const path = [];
  // Iterative deepening with an admissible lower bound and interchangeable bays.
  for (let limit = remainingMoves(work); ; limit++) {
    let cutoff = false;
    const best = new Map();
    function visit(depth) {
      if (solved(work, height)) return true;
      const state = key(work);
      if ((best.get(state) ?? Infinity) <= depth) return false;
      best.set(state, depth);
      if (depth + remainingMoves(work) > limit) { cutoff = true; return false; }
      for (let from = 0; from < work.length; from++) {
        const source = work[from];
        if (!source.length) continue;
        const uniform = source.every(c => c === source[0]);
        const seenTargets = new Set();
        for (let to = 0; to < work.length; to++) {
          if (!validMove(work, height, from, to)) continue;
          const target = work[to], signature = target.join('');
          // Moving a uniform run into an empty bay cannot unlock a different color.
          if ((uniform && !target.length) || seenTargets.has(signature)) continue;
          seenTargets.add(signature);
          target.push(source.pop());
          path.push({from, to});
          if (visit(depth + 1)) return true;
          path.pop();
          source.push(target.pop());
        }
      }
      return false;
    }
    if (visit(0)) return path;
    if (!cutoff) return null;
  }
}

export function suggest(stacks, height) {
  return shortest(stacks, height)?.[0] ?? null;
}

export function createYard(index = 0, seed = 0) {
  if (!Number.isInteger(index) || !yards[index]) throw new RangeError('Unknown port');
  const [height, ...layouts] = yards[index];
  let state = seed >>> 0;
  const layout = layouts[state % layouts.length];
  function shuffle(array) {
    for (let i = array.length - 1; i > 0; i--) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      const j = Math.floor((state / 4294967296) * (i + 1));
      [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
  }
  const colors = shuffle(Array.from({length: layout.length}, (_, i) => i));
  const stacks = Array.from({length: 6}, (_, bay) => (layout[bay] ?? []).map(c => colors[c]));
  shuffle(stacks);
  const par = shortest(stacks, height)?.length;
  if (!par) throw new Error('Yard has no solution');
  return {stacks, height, par};
}
