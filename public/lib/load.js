import { createPuzzle, dimensions, canPlace, isSolved, hint } from './packing.js';
import { icon, toast } from './ui.js';
import { audio } from './audio.js';
import { packingScore, code } from './ports.js';

const cargoTypes = {
  fish: ['수산물', 'blue', '<path d="M18 32Q35 9 54 32Q35 55 18 32L7 42V22Z"/><path d="M40 21Q34 32 40 43M29 22 22 14Q38 14 39 21"/><circle cx="44" cy="30" r="2" fill="currentColor"/>'],
  fruit: ['과일', 'orange', '<path d="M32 22C19 15 8 25 13 39Q20 58 32 51Q44 58 51 39C56 25 45 15 32 22ZM32 22Q33 8 24 7M34 17Q39 5 50 9Q45 18 34 17ZM20 34q0-6 6-7"/>'],
  glass: ['유리제품', 'rose', '<path d="M16 10h32l-2 15a14.3 14.3 0 0 1-28 0ZM32 39v14M20 54h24M18 23h28M32 10l-5 9 7 4-5 7"/>'],
  clothes: ['의류', 'teal', '<path d="m22 11-16 9 7 13 7-4v23h24V29l7 4 7-13-16-9a10 10 0 0 1-20 0Zm9 14v22M37 27h4"/>'],
  car: ['자동차 부품', 'orange', '<path d="m12 27 6-15h28l6 15 4 4v14H8V31l4-4Zm0 0h40M7 24h5m40 0h5M12 45v7h6v-7m28 0v7h6v-7M14 35h6m24 0h6m-24 4h12"/>'],
  gear: ['기계류', 'teal', '<path d="M27 9h10l1 6 6 3 6-2 5 8-5 4v8l5 4-5 8-6-2-6 3-1 6H27l-1-6-6-3-6 2-5-8 5-4v-8l-5-4 5-8 6 2 6-3Z"/><circle cx="32" cy="32" r="9"/>'],
  screen: ['전자제품', 'purple', '<rect x="8" y="12" width="48" height="34" rx="3"/><path d="M32 46v7m-11 0h22M9 38h46M18 25l6-6m-3 12 11-11"/>'],
};
const paints = ['blue','orange','rose','teal','purple','lime','gold'];

// The same stamped crate is used on the staging pallet, in the grid and while dragging.
function cargoGraphic(cargo, color, w, h) {
  const long = w >= h;
  return `<span class="cargo paint-${color} ${long ? 'wide' : 'tall'}">
    <i></i><i></i><svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="4" aria-hidden="true">
      ${cargoTypes[cargo][2]}</svg>
  </span>`;
}

export function loadCargo(root, port, seed, finish) {
  const puzzle = createPuzzle(port.level, seed);
  const {cols, rows, pieces} = puzzle;
  const rotations = pieces.map(() => false);
  const history = [];
  let placements = [];
  let selected = 0;
  let hints = 0;
  let moves = 0;
  let clue = null;
  let drag = null;
  let dropped = false;
  let cursor = null;
  let done = false;
  const usedColors = new Set();
  const types = pieces.map(({id}) => {
    const cargo = port.cargo[id % port.cargo.length];
    const [name, color] = cargoTypes[cargo];
    const paint = usedColors.has(color) ? paints.find(p => !usedColors.has(p)) : color;
    usedColors.add(paint);
    return {cargo, name, paint};
  });
  root.className = 'loading-scene';
  root.innerHTML = `<div class="packing-table">
    <div class="board-area">
      <div class="manifest">
        <h2>화물 적재</h2>
        <div class="fill-info"><span id="loaded" aria-live="polite"></span><div class="meter"><i></i></div><strong id="percent">0%</strong></div>
      </div>
      <div class="hold ${port.color}">
        <span class="rail top"><i></i><span>${code(port)} &nbsp; ${cols} × ${rows}</span><i></i></span>
        <div id="floor" aria-label="컨테이너 바닥" style="--cols:${cols};--rows:${rows}">
          ${Array.from({length:cols*rows},(_,i) => `<button class="cell" data-cell="${i}" aria-label="${Math.floor(i/cols)+1}행 ${i%cols+1}열"></button>`).join('')}
          <div id="placed"></div>
          <div id="ghost" hidden></div>
        </div>
        <span class="rail bottom"><i></i><span></span><i></i></span>
      </div>
      <div class="load-tools">
        <button class="blue" data-tool="rotate" title="회전 (R)">${icon('rotate')}회전</button>
        <button class="blue" data-tool="undo" title="되돌리기 (Ctrl + Z)">${icon('undo')}되돌리기</button>
        <button class="blue" data-tool="hint" title="힌트 (H) · 100점 차감">${icon('hint')}힌트</button>
      </div>
    </div>
    <section class="tray" aria-label="대기 화물">
      <div class="instructions" role="status"></div>
      <div id="stock" style="--n:${pieces.length}"></div>
    </section>
  </div>`;
  const floor = root.querySelector('#floor');
  const placed = root.querySelector('#placed');
  const ghost = root.querySelector('#ghost');
  const stock = root.querySelector('#stock');
  const tip = root.querySelector('.instructions');
  const undo = root.querySelector('[data-tool=undo]');
  const rotateButton = root.querySelector('[data-tool=rotate]');
  const selectedSize = id => dimensions(pieces[id], rotations[id]);

  function styleFor(p) {
    const {w, h} = dimensions(pieces[p.id], p.rotated);
    return `left:${p.x/cols*100}%;top:${p.y/rows*100}%;width:${w/cols*100}%;height:${h/rows*100}%`;
  }

  function preview(p) {
    ghost.hidden = !p;
    if (!p) return;
    ghost.style.cssText = styleFor(p);
    ghost.className = clue === p ? 'clue' : canPlace(puzzle, placements, p) ? 'fit' : 'blocked';
  }

  function refresh(landed) {
    const full = placements.reduce((sum,{id})=>sum+pieces[id].w*pieces[id].h,0);
    const percent = Math.round(full*100/(rows*cols)) + '%';
    root.querySelector('#percent').textContent = percent;
    root.querySelector('.meter i').style.width = percent;
    root.querySelector('#loaded').textContent = `${placements.length} / ${pieces.length}개`;
    placed.innerHTML = placements.map(p => {
      const {id} = p;
      const {w,h} = dimensions(pieces[id],p.rotated);
      const type = types[id];
      return `<button class="loaded-box ${id === landed ? 'landed' : ''}" data-box="${id}" style="${styleFor(p)}" aria-label="${type.name} ${w} × ${h} 꺼내기">
        ${cargoGraphic(type.cargo,type.paint,w,h)}</button>`;
    }).join('');
    stock.innerHTML = pieces.map(({id}) => {
      const {w,h} = selectedSize(id);
      const {cargo,name,paint} = types[id];
      const used = placements.some(p => p.id === id);
      return `<button aria-pressed="${id === selected}" data-item="${id}" aria-label="${name} ${w} × ${h}" ${used ? 'disabled' : ''}>
        ${used ? icon('check') : `<span class="sample"><span style="--w:${w};--h:${h}">${cargoGraphic(cargo,paint,w,h)}</span></span>`}
        <span class="size">${used ? '적재 완료' : name + ' <b>' + w + '×' + h + '</b>'}</span>
      </button>`;
    }).join('');
    rotateButton.disabled = selected === undefined || pieces[selected].w === pieces[selected].h;
    undo.disabled = !history.length;
    undo.classList.remove('recommended');
    tip.textContent = clue ? '노란 점선 안에 선택한 화물을 놓으세요.' :
      selected === undefined ? '모든 화물을 적재했습니다!' :
      selectedSize(selected).h > rows ? '선택한 화물이 너무 길어요. 회전해 보세요.' :
      placements.length ? '놓은 화물을 누르면 다시 꺼낼 수 있어요.' : '화물을 끌어 놓거나, 화물을 고른 뒤 빈칸을 누르세요.';
    preview(clue);
  }

  // Tap treats a cell as the upper-left corner. Near a wall or another crate,
  // try the closest legal rectangle that still contains the tapped cell.
  function target(x, y, id, center) {
    const {w,h} = selectedSize(id);
    if (w > cols || h > rows || x < 0 || y < 0 || x >= cols || y >= rows) return null;
    if (clue && id === clue.id && x >= clue.x && x < clue.x+w && y >= clue.y && y < clue.y+h) return clue;
    const a = center ? x - w/2 : Math.floor(x);
    const b = center ? y - h/2 : Math.floor(y);
    let best = null, distance = Infinity;
    for (let i = Math.max(0, Math.floor(x)-w+1); i <= Math.min(cols-w, Math.floor(x)); i++) {
      for (let j = Math.max(0, Math.floor(y)-h+1); j <= Math.min(rows-h, Math.floor(y)); j++) {
        const position = {id, x:i, y:j, rotated:rotations[id]};
        const cost = (i-a)**2 + (j-b)**2 + (canPlace(puzzle, placements, position) ? 0 : 50);
        if (cost < distance) { best = position; distance = cost; }
      }
    }
    return best;
  }

  function atPointer(event, id, center) {
    const r = floor.getBoundingClientRect();
    return target((event.clientX-r.left)/r.width*cols, (event.clientY-r.top)/r.height*rows, id, center);
  }

  function place(p) {
    if (done) return;
    if (!p || !canPlace(puzzle, placements, p)) {
      audio.play('fail');
      toast(!p ? '보드에 맞게 화물을 회전해 보세요.' : '다른 화물과 겹쳐요. 빈칸을 찾아보세요.');
      return;
    }
    const prior = placements.find(q => q.id === p.id);
    if (prior && p.x === prior.x && p.y === prior.y && p.rotated === prior.rotated) return;
    history.push(placements);
    moves++;
    clue = null;
    placements = [...placements.filter(q => q.id !== p.id), p];
    selected = pieces.find(item => !placements.some(q => q.id === item.id))?.id;
    toast('');
    audio.play('place');
    refresh(p.id);
    if (isSolved(puzzle, placements)) {
      done = true;
      root.classList.add('sealed');
    }
  }

  function take(id) {
    history.push(placements);
    placements = placements.filter(q => q.id !== id);
    selected = id;
    clue = null;
    audio.play('remove');
    refresh();
  }

  function rotate() {
    if (rotateButton.disabled) return;
    clue = null;
    rotations[selected] = !rotations[selected];
    audio.play('rotate');
    refresh();
  }

  function tool(name) {
    if (drag || done) return;
    if (name === 'rotate') rotate();
    if (name === 'undo' && history.length) {
      const previous = history.pop();
      selected = placements.find(p => !previous.some(q => q.id === p.id))?.id;
      placements = previous;
      for (const p of placements) rotations[p.id] = p.rotated;
      selected ??= pieces.find(piece => !placements.some(p => p.id === piece.id))?.id;
      clue = null;
      toast('');
      audio.play('remove');
      refresh();
    }
    if (name === 'hint') {
      if (!clue) {
        clue = hint(puzzle, placements);
        if (!clue) {
          tip.textContent = '지금 배치로는 다 담을 수 없어요. 한 수 되돌려 보세요.';
          undo.classList.add('recommended');
          audio.play('fail');
          return;
        }
        selected = clue.id;
        rotations[clue.id] = clue.rotated;
        hints++;
        audio.play('select');
        refresh();
        toast('힌트 사용  −100점', 1000);
      } else {
        preview(clue);
      }
    }
  }

  function cancelDrag() {
    if (!drag) return;
    drag.copy?.remove();
    drag.el.classList.remove('lifted');
    drag = null;
    preview(clue);
  }

  root.addEventListener('pointerdown', e => {
    if (e.isPrimary) dropped = false;
    const el = e.target.closest('[data-item],[data-box]');
    if (drag || !el || el.disabled || done || e.button !== 0 || !e.isPrimary) return;
    const id = Number(el.dataset.item ?? el.dataset.box);
    drag = {id, el, pointer:e.pointerId, x:e.clientX, y:e.clientY};
    el.setPointerCapture(e.pointerId);
  });

  root.addEventListener('pointermove', e => {
    if (done) return;
    if (!drag) {
      if (!clue && e.pointerType !== 'touch' && selected !== undefined) {
        preview(e.target.closest('.cell') ? atPointer(e, selected, false) : null);
      }
      return;
    }
    if (e.pointerId !== drag.pointer) return;
    if (!drag.copy && Math.hypot(e.clientX-drag.x,e.clientY-drag.y) < 6) return;
    const {id,el} = drag;
    if (!drag.copy) {
      const {w,h} = selectedSize(id);
      const {cargo, paint} = types[id];
      const r = floor.getBoundingClientRect();
      const copy = document.createElement('div');
      copy.className = 'drag-copy';
      copy.innerHTML = cargoGraphic(cargo,paint,w,h);
      copy.style.width = r.width/cols*w + 'px';
      copy.style.height = r.height/rows*h + 'px';
      root.append(copy);
      drag.copy = copy;
      el.classList.add('lifted');
    }
    drag.copy.style.left = e.clientX + 'px';
    drag.copy.style.top = e.clientY + 'px';
    const p = atPointer(e,id,true);
    drag.copy.classList.toggle('over', !!p);
    preview(p);
  });

  root.addEventListener('pointerup', e => {
    if (!drag || drag.pointer !== e.pointerId) return;
    const {id, copy, el} = drag;
    cancelDrag();
    if (copy) {
      dropped = true;
      const p = atPointer(e,id,true);
      if (p) place(p);
      else if (el.dataset.box && stock.contains(document.elementFromPoint(e.clientX, e.clientY))) take(id);
      else if (selectedSize(id).h > rows) toast('화물을 회전해 보세요.');
    }
  });
  root.addEventListener('pointercancel', cancelDrag);
  root.addEventListener('lostpointercapture', cancelDrag);
  floor.addEventListener('pointerleave', () => { if (!drag) preview(clue); });

  function select(id) {
    selected = id;
    clue = null;
    audio.play('select');
    refresh();
  }

  root.addEventListener('click', e => {
    if (done || drag) return;
    // A touch drag may generate a click on the cell under the old element.
    if (dropped && e.detail !== 0) return;
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.dataset.tool) return tool(btn.dataset.tool);
    if (btn.dataset.cell) {
      const i = Number(btn.dataset.cell);
      place(target(i%cols + .5, Math.floor(i/cols) + .5, selected, false));
    }
    if (btn.dataset.item) select(Number(btn.dataset.item));
    if (btn.dataset.box) take(Number(btn.dataset.box));
  });

  function key(e) {
    if (done || drag || e.repeat) return;
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') tool('undo');
    else if (e.metaKey || e.ctrlKey) return;
    else if (e.code === 'KeyR') tool('rotate');
    else if (e.code === 'KeyH') tool('hint');
    else if (/^Digit[1-7]$/.test(e.code)) {
      const id = Number(e.code.slice(-1)) - 1;
      if (pieces[id] && !placements.some(p => p.id === id)) select(id);
    } else if (e.key.startsWith('Arrow')) {
      const delta = {ArrowLeft:-1, ArrowRight:1, ArrowUp:-cols, ArrowDown:cols};
      cursor = Math.max(0,Math.min(rows*cols-1,(cursor ?? 0)+delta[e.key]));
      floor.querySelector('[data-cell="' + cursor + '"]').focus();
      preview(target(cursor%cols+.5,Math.floor(cursor/cols)+.5,selected,false));
    } else return;
    e.preventDefault();
  }

  refresh();
  let hold = 0;
  return {
    key, cancelDrag,
    tick(dt) {
      if (done && (hold += dt) >= .55) {
        const extra = moves - pieces.length;
        finish({score:packingScore(extra,hints), detail:`${moves}회 배치 · 힌트 ${hints}회`});
      }
    },
    destroy: cancelDrag,
  };
}
