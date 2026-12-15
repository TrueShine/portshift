import { audio } from './audio.js';
import { icon } from './ui.js';
import { advance, craneScore, evaluateDrop, lanes, makeRig, maxMisses, schedule } from './crane.js';

const paint = ['azure','red','green','gold','navy','red','gold','azure','green'];
const smooth = t => t*t*(3-2*t);

function box(color, serial) {
  return `<div class="steel steel-${color}">
    <div class="corrugation"></div><span class="box-trim"></span>
    <span class="box-code">PSHU ${String(380027 + serial * 97)}<br>22G1</span>
    <svg aria-hidden="true" class="box-sign" viewBox="0 0 120 50" fill="currentColor">
      <path fill-rule="evenodd" d="M8 4h46l6 6-5 23-6 5H25l-2 9H0Zm21 11-2 12h11l3-12Z"/>
      <path d="M70 4h48l-2 11H81l-1 5h24l6 6-3 15-7 6H53l2-11h34l1-5H67l-7-6 3-15Z"/>
    </svg>
    <i></i><i></i>
  </div>`;
}

function spray(target, success) {
  const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!motion) return;
  const dust = ['#ffe089','#ffab30','#fffbde','#a0f6fd'];
  for (let i=0; i<14; i++) {
    const spark = document.createElement('i');
    spark.className = 'dust';
    spark.style.cssText = `left:${i%2 ? '95%' : '5%'};background:${success ? dust[i%4] : '#ff845a'}`;
    target.append(spark);
    const dx = (i%2 ? 1 : -1) * (12 + Math.random()*43);
    const dy = -(8 + Math.random()*42);
    spark.animate([
      { transform:'scale(.7)' },
      { transform:`translate(${dx*.6}px,${dy}px) rotate(90deg)`, opacity:1, offset:.45 },
      { transform:`translate(${dx}px,10px) rotate(180deg) scale(.4)`, opacity:0 }
    ],{ duration:400+Math.random()*240, easing:'ease-out' }).finished.then(() => spark.remove());
  }
}

export function operateCrane(root, port, seed, finish) {
  const order = schedule(port.count, seed);
  const stacks = [[], [], []];
  const rig = makeRig();
  let state = 'moving';
  let drops = 0, misses = 0, points = 0, perfects = 0;
  let travel = 0;
  let action;
  root.className = 'yard-scene';
  root.innerHTML = `
    <div class="yard-status">
      <span>${icon('crane')}<b id="stack-count"></b></span>
      <span class="hearts" role="img"></span>
    </div>
    <div class="field">
      <div class="railway"><span></span></div>
      <div id="gantry">
        <div class="motor"><i></i><i></i></div>
        <svg class="cables" aria-hidden="true">
          <line/><line/><line/><line/>
        </svg>
        <div class="rig">
          <div class="spreader"><i></i><i></i></div>
          <div class="suspended"></div>
        </div>
        <div class="plumb"></div>
        <div class="pile"></div>
        <div class="landing"></div>
        <div class="try-message" aria-live="polite"></div>
        <div class="pier">${lanes.map((lane,i)=>`<span style="--lane:${lane}">${'ABC'[i]}</span>`).join('')}</div>
      </div>
    </div>
    <div class="crane-tools">
      <div class="crane-hint"></div>
      <button class="gold release">${icon('down')}내리기 <kbd>Space</kbd></button>
    </div>`;

  const gantry = root.querySelector('#gantry');
  const rigEl = gantry.querySelector('.rig');
  const motor = gantry.querySelector('.motor');
  const guide = gantry.querySelector('.plumb');
  const landing = gantry.querySelector('.landing');
  const lifted = gantry.querySelector('.suspended');
  const pile = gantry.querySelector('.pile');
  const cables = [...gantry.querySelectorAll('line')];
  const message = gantry.querySelector('.try-message');
  const hearts = root.querySelector('.hearts');
  const release = root.querySelector('.release');
  const craneHint = root.querySelector('.crane-hint');
  const marks = gantry.querySelectorAll('.pier span');
  const boxHeight = .44;
  let unit, sky, baseline, top;
  let layer = 0, bay, gx, gy;

  function stats() {
    root.querySelector('#stack-count').textContent = `${drops} / ${port.count}개`;
    hearts.innerHTML = Array.from({length:maxMisses},(_,i) => icon('heart', i < maxMisses - misses ? 'left' : 'lost')).join('');
    hearts.setAttribute('aria-label', `남은 기회 ${maxMisses - misses}회`);
  }

  function setTarget() {
    bay = order[drops];
    layer = stacks[bay].length;
    gx = lanes[bay];
    gy = baseline - (layer+1)*boxHeight*unit;
    const style = landing.style;
    style.transform = `translate3d(${gx*unit-unit/2}px,${gy}px,0)`;
    landing.innerHTML = icon('down') + '<b>' + 'ABC'[bay] + '</b>';
    marks.forEach((mark,i) => mark.classList.toggle('chosen', i === bay));
    craneHint.innerHTML = `<b>${'ABC'[bay]} 구역</b> 위에서 초록색으로 바뀔 때 내리세요.`;
  }

  function measure() {
    sky = gantry.clientHeight;
    baseline = sky - 32;
    unit = Math.min(gantry.clientWidth / 4.32, (baseline - 8) / 2.8, 275);
    top = Math.max(unit*.56+12, baseline*.245);
    gantry.style.setProperty('--unit', unit + 'px');
    gantry.style.setProperty('--box-h', unit*boxHeight + 'px');
    if (drops < port.count) setTarget();
    draw();
  }

  function prepare() {
    lifted.innerHTML = box(drops ? paint[(drops+seed)%paint.length] : port.color, seed+drops);
    lifted.style.visibility = 'visible';
    setTarget();
    state = 'moving';
    release.disabled = false;
    guide.hidden = false;
    landing.hidden = false;
    release.classList.remove('ready');
    draw();
  }

  function moveTo(x, y, motorX) {
    const left = x * unit;
    const hook = unit * .36;
    const carriage = motorX * unit;
    motor.style.transform = `translate3d(${carriage}px,0,0)`;
    rigEl.style.transform = `translate3d(${left - unit/2}px,${y}px,0)`;
    for(let i=0; i<cables.length; i++) {
      const side = i<2 ? -1:1;
      const cable = cables[i];
      cable.setAttribute('x1', String(carriage + side * (.16 + .048*(i%2))*unit));
      cable.setAttribute('y1','9');
      cable.setAttribute('x2', String(left + side * (hook + .05*(i%2)*unit)));
      cable.setAttribute('y2', String(y - 3));
    }
    guide.style.transform = `translate3d(${left}px,${y + boxHeight*unit}px,0)`;
    guide.style.height = Math.max(0, gy - y - boxHeight*unit) + 'px';
  }

  function draw() {
    if (state === 'moving') {
      const over = evaluateDrop(rig.x,bay,port.level).hit;
      landing.classList.toggle('aligned', over);
      release.classList.toggle('ready', over);
      guide.classList.toggle('aligned', over);
      moveTo(rig.x,top,rig.rail);
      return;
    }
    const t = Math.min(1,travel/action.duration);
    const f = state === 'lowering' ? smooth(t) : 1 - smooth(t);
    const y = baseline - (action.level+1)*boxHeight*unit;
    const x = action.hit ? action.from + (gx-action.from)*smooth(Math.max(0,(f-.58)/.42)) : action.from;
    moveTo(x, top + (y-top)*f, rig.rail);
  }

  function lower() {
    if (state !== 'moving') return;
    const result = evaluateDrop(rig.x,bay,port.level);
    // A missed crane lift stops at the first surface beneath the load.
    let surface = 0;
    stacks.forEach((column,i) => {
      if (Math.abs(rig.x - lanes[i]) < .99) surface = Math.max(surface,column.length);
    });
    action = {...result, level:result.hit ? layer : surface, from:rig.x, duration:.54-.065*surface};
    state = 'lowering';
    travel = 0;
    release.disabled = true;
    guide.hidden = true;
    audio.play('drop');
  }

  function impact() {
    const {hit, perfect, value} = action;
    if (hit) {
      const steel = lifted.firstElementChild;
      const item = document.createElement('div');
      item.className = 'resting';
      item.style.cssText = `--lane:${gx};--height:${layer}`;
      item.append(steel);
      pile.append(item);
      stacks[bay].push(item);
      points += value;
      drops++;
      if (perfect) perfects++;
      audio.play(perfect ? 'perfect' : 'land');
      landing.hidden = true;
      spray(item,true);
    } else {
      misses++;
      audio.play('fail');
      spray(rigEl,false);
    }
    message.className = 'try-message ' + (hit ? 'hit' : 'miss');
    message.textContent = hit ? (perfect ? '정중앙!' : '안착!') + '  +' + value : '위치가 빗나갔어요!';
    message.animate([{opacity:0,transform:'translateY(16px)'},{opacity:1,transform:'translateY(0)',offset:.15},
      {opacity:1,offset:.69},{opacity:0,transform:'translateY(-18px)'}],{duration:1050,easing:'ease-out'});
    stats();
    state = 'raising';
    action.duration = .5;
    travel = 0;
  }

  function tick(dt) {
    if (state === 'moving') {
      advance(rig,dt,port.speed*(1+.035*layer));
    } else {
      travel += dt;
      if (travel >= action.duration) {
        if (state === 'lowering') {
          draw();
          impact();
        } else if (drops === port.count || misses === maxMisses) {
          finish({failed:misses === maxMisses, stacked:drops, score:craneScore(points,port.count,misses),
            detail:`정중앙 ${perfects}회 · 실수 ${misses}회`});
          return;
        } else {
          // Send the trolley toward the next bay, so there is no long empty return.
          const phase = Math.asin(Math.max(-1,Math.min(1,rig.rail/1.51)));
          rig.phase = lanes[order[drops]] < rig.x ? Math.PI-phase : phase;
          prepare();
        }
      }
    }
    draw();
  }

  // Immediate pointer response matters when crossing a narrow landing zone.
  root.addEventListener('pointerdown', e => {
    if (e.isPrimary && e.button === 0) lower();
  });
  release.addEventListener('click', e => { if (e.detail === 0) lower(); });
  const resize = new ResizeObserver(measure);
  resize.observe(gantry);
  measure();
  stats();
  prepare();

  return { tick,
    key(e) {
      if (e.code !== 'Space' || e.ctrlKey || e.metaKey) return;
      if (e.target.closest('.hud button') && e.target.matches(':focus-visible')) return;
      e.preventDefault();
      if (!e.repeat) lower();
    },
    destroy() { resize.disconnect(); },
  };
}
