import { createYard, validMove, move, solved, suggest } from './sort.js';
import { renderer } from './renderer.js';
import { models, slot, tall } from './models.js';
import { icon, toast } from './ui.js';
import { ports } from './ports.js';
import { audio } from './audio.js';

const neutral = {angle:.34,elevation:.84,zoom:1};
const names = ['빨강','파랑','초록','노랑','보라'];
const symbols = ['//','≡','◆','+','▲'];
const tones = [[1,1,1],[1.08,.92,.84],[.97,1.03,1.06],[1.02,.92,.99],[.84,.91,1.1],[.94,1,1.04]];
const ease = t => Math.max(0, Math.min(1,t))**2 * (3-2*Math.max(0,Math.min(1,t)));
const limit = (n,min,max) => Math.min(max,Math.max(min,n));
const pad = .10;
const transit = 4.6;

export function sortYard(root,port,seed,finish) {
  const index = ports.indexOf(port);
  const {stacks:initial,height,par} = createYard(index,seed);
  const targetCount = initial.flat().length / height;
  const trace = [];
  const camera = {...neutral};
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let stacks = initial;
  let selected = null, hovered = null, drag = null;
  let moves = 0, hints = 0, now = 0;
  let route = null, clue = null, stagnant = false;
  let crane = [...slot(initial.findIndex(a => a.length))];
  let dirty = true, finished = false;
  let lastDraw = -1;
  const complete = stack => stack.length === height && stack.every(c=>c===stack[0]);

  root.className='terminal';
  root.innerHTML = `
    <div class="yard3d">
      <canvas aria-label="3D 컨테이너 야적장"></canvas>
      <div class="bay-buttons">${stacks.map((_,i) => `<button data-bay="${i}">${i+1}</button>`).join('')}</div>
      <div class="sort-stats"><span>완성 <b id="groups"></b></span><span>이동 <b id="moves"></b></span><span>목표 <b>${par}회</b></span></div>
      <div class="orbit-tips">${icon('rotate')} 드래그로 회전</div>
    </div>
    <section class="terminal-tools">
      <div class="sort-goal"><strong>같은 색으로 ${height}단 쌓기</strong><p aria-live="polite"></p></div>
      <div class="sort-actions">
        <button class="blue" data-sort="camera">${icon('rotate')}시점 초기화</button>
        <button class="blue" data-sort="undo">${icon('undo')}되돌리기</button>
        <button class="blue" data-sort="hint">${icon('hint')}힌트</button>
      </div>
    </section>`;
  const field=root.querySelector('.yard3d');
  const canvas=root.querySelector('canvas');
  const buttons=[...root.querySelectorAll('[data-bay]')];
  const note=root.querySelector('.sort-goal p');
  const controls=root.querySelector('.sort-actions');
  const undo=controls.querySelector('[data-sort=undo]');
  const help=controls.querySelector('[data-sort=hint]');
  const leaders = buttons.map(button => {
    const line = document.createElement('i');
    line.setAttribute('aria-hidden','true');
    line.style.cssText='position:absolute;pointer-events:none;height:2px;background:white;box-shadow:0 1px 2px #092e52;transform-origin:left center;';
    line.hidden=true;
    button.before(line);
    return line;
  });
  let engine, parts;

  function initGraphics() {
    try {
      engine = renderer(canvas);
      if (engine) parts = models(engine,index);
    } catch (error) {
      console.warn('3D 초기화 실패',error);
      engine = null;
    }
    field.classList.toggle('flat',!engine);
    if (!engine) leaders.forEach(line=>{line.hidden=true;});
    controls.querySelector('[data-sort=camera]').hidden = !engine;
    dirty = true;
  }

  function stats() {
    root.querySelector('#groups').textContent = stacks.filter(complete).length+' / '+targetCount;
    root.querySelector('#moves').textContent = moves+'회';
    undo.disabled = !trace.length || !!route || finished;
    help.disabled = !!route || finished;
    field.classList.toggle('in-motion',!!route);
    if (route) note.textContent = `${route.from+1}번에서 ${route.to+1}번으로 옮기는 중…`;
    else if (finished) note.textContent = '모든 컨테이너를 정리했어요!';
    else if (stagnant) note.textContent = '이 상태로는 완성할 수 없어요. 되돌리기를 눌러 보세요.';
    else if (clue) note.textContent = `힌트 · ${clue.from+1}번을 선택했어요. ${clue.to+1}번으로 옮기세요.`;
    else if (selected !== null) note.textContent = `${selected+1}번 선택 · 빈자리나 맨 위가 같은 색인 곳을 누르세요.`;
    else note.textContent = '옮길 컨테이너의 맨 위를 누른 뒤 놓을 곳을 고르세요.';
    buttons.forEach((el,i) => {
      const stack=stacks[i];
      const allowed=selected!==null && validMove(stacks,height,selected,i);
      el.className = i===selected ? 'picked' : clue?.to===i ? 'recommended' : (allowed && !clue) ? 'allowed' : complete(stack) ? 'complete' : '';
      el.setAttribute('aria-label',`${i+1}번 구역 · ${stack.length ? stack.map(c=>names[c]).join(', ') : '비어 있음'}`);
      el.setAttribute('aria-pressed', String(i===selected));
      const number = complete(stack) && i!==selected ? icon('check') : i+1;
      el.innerHTML = engine ? number : `<span>${number}</span><div>${stack.map(c=>`<i class="sort-box s${c}">${symbols[c]}</i>`).join('')}</div>`;
    });
    dirty = true;
  }

  function reset() {
    selected = clue = null;
    stagnant = false;
    stats();
  }

  function choose(i) {
    if (route || finished) return;
    const stack = stacks[i];
    if (selected===i || i === null) {
      reset();
      audio.play('click');
    } else if (selected!==null && validMove(stacks,height,selected,i)) {
      route = {from:selected,to:i, elapsed:0};
      clue=null;
      hovered=null;
      audio.play(reduced || !engine ? 'drop' : 'transfer');
      stats();
    } else if (!stack.length) {
      toast('먼저 옮길 컨테이너를 누르세요.');
    } else if (selected===null) {
      if (!stacks.some((s,to)=>validMove(stacks,height,i,to))) {
        toast('이 화물을 놓을 곳이 없어요. 다른 구역을 선택하세요.');
        audio.play('fail');
        return;
      }
      selected = i;
      clue = null;
      audio.play('select');
      stats();
    } else {
      audio.play('fail');
      toast(stack.length===height ? '이미 가득 찬 구역이에요.' : '같은 색 위에만 쌓을 수 있어요.');
    }
  }

  function tool(action) {
    if (action==='camera') {
      Object.assign(camera,neutral);
      dirty=true;
      audio.play('click');
      return;
    }
    if (route || finished) return;
    if (action==='hint') {
      if (clue) return;
      clue = suggest(stacks,height);
      if (!clue) {
        stagnant = true;
        selected = null;
        audio.play('fail');
      } else {
        selected=clue.from;
        hints++;
        audio.play('select');
        toast('힌트 사용  −60점',1000);
      }
      stats();
    } else if (action==='undo' && trace.length) {
      stacks=trace.pop();
      audio.play('remove');
      reset();
    }
  }

  function land() {
    const {from,to}=route;
    trace.push(stacks);
    stacks=move(stacks,height,from,to);
    moves++;
    crane=slot(to);
    route=null;
    audio.play(complete(stacks[to]) ? 'perfect' : 'land');
    finished=solved(stacks,height);
    reset();
    if (finished) {
      finish({score:Math.max(300,1000-(moves-par)*35-hints*60),detail:`${moves}회 이동 · 힌트 ${hints}회`});
    }
  }

  function scene() {
    const m=parts;
    const time=reduced ? 0 : now;
    const objects=[[m.sea,0,0,0,false],[m.wharf,0,0,0],[m.port,0,0,0],
      [m.tug,10*Math.sin(time*.056+.75),-.99+Math.sin(time*1.8)*.035,-8.05],
      [m.buoy,9.2,-.96+.035*Math.cos(time*2),4.8],[m.buoy,-9.5,-.96+.04*Math.sin(time*1.7),-3.6]];
    stacks.forEach((stack,i)=>{
      const [x,z]=slot(i);
      stack.forEach((c,k)=>{
        if (i!==route?.from || k!==stack.length-1) objects.push([m.boxes[c],x,pad+tall*k,z]);
      });
      if (route) return;
      if (i===selected) objects.push([m.selected,x,pad,z,false]);
      else if (i===clue?.to || (!clue && selected!==null && validMove(stacks,height,selected,i))) objects.push([m.legal,x,pad,z,false]);
      else if (i===hovered) objects.push([m.focus,x,pad,z,false]);
    });
    let [x,z]=crane, y=transit+tall;
    if (route) {
      const t=route.elapsed;
      const [a,b]=slot(route.from), [c,d]=slot(route.to);
      const start=pad+(stacks[route.from].length-1)*tall;
      const end=pad+stacks[route.to].length*tall;
      const approach=ease(t/.18), across=ease((t-.46)/.25);
      x+=(a-x)*approach+(c-a)*across;
      z+=(b-z)*approach+(d-b)*across;
      const lift=ease((t-.30)/.16), lower=ease((t-.71)/.16);
      const loadY = start+(transit-start)*lift+(end-transit)*lower;
      const hookDrop = ease((t-.16)/.14), hookReturn=ease((t-.87)/.13);
      y=transit+tall + (loadY-transit)*(hookDrop-hookReturn);
      objects.push([m.boxes[stacks[route.from].at(-1)],a+(c-a)*across,loadY,b+(d-b)*across]);
    }
    objects.push([m.hook,x,y,z]);
    return objects;
  }

  function paint() {
    if (!engine || !canvas.clientWidth || !canvas.clientHeight) return;
    engine.lens(camera.angle,camera.elevation,camera.zoom);
    engine.draw(scene(),now,tones[index]);
    if (dirty) positionButtons();
    dirty = false;
    lastDraw=now;
  }

  function positionButtons() {
    const gap=buttons[0].offsetWidth+4, edge=gap/2;
    const placed=[];
    const order=buttons.map((_,i)=>i).sort((a,b)=>stacks[b].length-stacks[a].length);
    for (const i of order) {
      const [x,z]=slot(i), count=stacks[i].length, y=pad+tall*count;
      const anchor=engine.project([x+(count ? -1.07 : 0),y,z]);
      const clear=p=>p.x>=edge && p.x<=canvas.clientWidth-edge && p.y>=edge &&
        p.y<=canvas.clientHeight-edge && placed.every(q=>Math.hypot(p.x-q.x,p.y-q.y)>=gap);
      // Try the exposed parts of this roof or empty bay before floating a label.
      const points=[anchor,...[-1.45,0,1.45].flatMap(dx=>
        [-.66,0,.66].map(dz=>engine.project([x+dx,y,z+dz])))];
      let p=points.find(q=>clear(q) && pickBay(q.x,q.y)===i);
      const line=leaders[i];
      line.hidden=!!p;
      if (!p) {
        // A stack can completely hide a bay. Lead its number out above the stacks.
        for(let level=1;!p && level<=10;level++) {
          for (const lateral of [0,-.7,.7,-1.4,1.4]) {
            const q={x:limit(anchor.x+lateral*gap,edge,canvas.clientWidth-edge),
              y:limit(anchor.y-level*gap*.66,edge,canvas.clientHeight-edge)};
            if(clear(q) && pickBay(q.x,q.y)===null) {p=q;break;}
          }
        }
        p ??= points.find(clear) ?? anchor;
        line.style.left=anchor.x+'px';
        line.style.top=anchor.y+'px';
        line.style.width=Math.hypot(p.x-anchor.x,p.y-anchor.y)+'px';
        line.style.transform='rotate('+Math.atan2(p.y-anchor.y,p.x-anchor.x)+'rad)';
      }
      placed.push(p);
      buttons[i].style.left=p.x+'px';
      buttons[i].style.top=p.y+'px';
    }
  }

  function pick(e) {
    const r=canvas.getBoundingClientRect();
    return pickBay(e.clientX-r.left,e.clientY-r.top);
  }

  function pickBay(x,y) {
    let dist=Infinity, best=null;
    stacks.forEach((stack,i)=>{
      const [cx,cz]=slot(i);
      const half=Math.max(.07,stack.length*tall/2);
      const near=engine.pick(x,y,[cx,half+.03,cz],[1.94,half+.04,1.03]);
      if(near<dist) {dist=near;best=i;}
    });
    return best;
  }

  canvas.addEventListener('pointerdown',e=>{
    if (!e.isPrimary || e.button!==0 || !engine) return;
    canvas.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY, start:{...camera},moved:false, id:e.pointerId};
  });
  canvas.addEventListener('pointermove',e=>{
    if(!engine) return;
    if(!drag) {
      const over=pick(e);
      if(over!==hovered) { hovered=over;dirty=true; }
      canvas.style.cursor=hovered===null?'grab':'pointer';
      return;
    }
    if (e.pointerId!==drag.id) return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if (Math.hypot(dx,dy)<6 && !drag.moved) return;
    drag.moved=true;
    hovered=null;
    canvas.style.cursor='grabbing';
    camera.angle=drag.start.angle-dx*.008;
    camera.elevation=limit(drag.start.elevation+dy*.005,.48,1.42);
    dirty=true;
  });
  canvas.addEventListener('pointerup',e=>{
    if (!drag || e.pointerId!==drag.id) return;
    if (!drag.moved) choose(pick(e));
    drag=null;
    canvas.style.cursor='grab';
  });
  canvas.addEventListener('pointercancel',()=>{drag=null;});
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();
    camera.zoom=limit(camera.zoom*Math.exp(-e.deltaY*.0015),.77,1.35);
    dirty=true;
  },{passive:false});
  field.addEventListener('click',e=>{
    const button=e.target.closest('[data-bay]');
    if (button) choose(Number(button.dataset.bay));
  });
  controls.addEventListener('click',e=>{
    const btn=e.target.closest('[data-sort]');
    if(btn)tool(btn.dataset.sort);
  });
  const resize=new ResizeObserver(()=>{ dirty=true; });
  resize.observe(field);
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();
    if (!field.isConnected) return;
    engine=null;
    field.classList.add('flat');
    leaders.forEach(line=>{line.hidden=true;});
    controls.querySelector('[data-sort=camera]').hidden=true;
    stats();
  });
  canvas.addEventListener('webglcontextrestored',()=>{
    if (!field.isConnected) return;
    initGraphics();stats();
  });

  function key(e) {
    if (e.repeat || e.altKey) return;
    if (e.code==='KeyZ' && (e.ctrlKey || e.metaKey)) tool('undo');
    else if (e.metaKey || e.ctrlKey) return;
    else if (/^(Digit|Numpad)[1-6]$/.test(e.code)) choose(Number(e.code.slice(-1))-1);
    else if (e.code==='KeyH') tool('hint');
    else if (e.code==='KeyR') tool('camera');
    else if (e.key==='ArrowLeft' || e.key==='ArrowRight') {
      camera.angle+=(e.key==='ArrowLeft' ? -1:1)*Math.PI/8;
      dirty=true;
    } else return;
    e.preventDefault();
  }

  initGraphics();
  stats();
  paint();
  return {
    key,
    cancelDrag(){drag=null;},
    tick(dt) {
      now+=dt;
      if (route) {
        route.elapsed+=dt/(reduced || !engine ? .27 : 1.62);
        if (route.elapsed>=1) {
          land();
          if (finished) return;
        }
      }
      if (dirty || route || (!reduced && now-lastDraw>=1/28)) paint();
    },
    destroy() {resize.disconnect();engine?.destroy();},
  };
}
