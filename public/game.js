import { audio } from './lib/audio.js';
import { icon, round, stars, toast, clockText } from './lib/ui.js';
import { ports, portAt, levels, modeLabels, modeId, code, bestOf, rating } from './lib/ports.js';
import { loadCargo } from './lib/load.js';
import { operateCrane } from './lib/yard.js';
import { sortYard } from './lib/terminal.js';
import { freeDrive } from './lib/drive.js';

const app = document.getElementById('app');
const harbor = document.querySelector('#harbor');
const modal = document.querySelector('dialog');
const storageKey = 'portshift-progress-v1';
const save = { port: 'pus', sound: true, music: true, volume: {sound:75, music:75}, records: {}, freight: {} };
try {
  const saved = JSON.parse(localStorage.getItem(storageKey) || '{}');
  if (ports.some(p => p.id === saved.port)) save.port = saved.port;
  save.sound = saved.sound !== false;
  save.music = saved.music !== false;
  for (const channel of ['sound', 'music']) {
    const level = saved.volume?.[channel];
    if (Number.isInteger(level) && level > 0 && level <= 100) save.volume[channel] = level;
  }
  for (const [id, record] of Object.entries(saved.records || {})) {
    if (Number.isInteger(record?.score) && record.score > 0 && record.score <= 1000 &&
        Number.isInteger(record.seconds) && record.seconds >= 0) save.records[id] = record;
  }
  for (const p of ports) {
    const r = saved.freight?.[p.id];
    if (Number.isSafeInteger(r?.runs) && r.runs >= 0 && Number.isSafeInteger(r.won) && r.won >= 0) {
      save.freight[p.id] = {runs:r.runs,won:r.won};
    }
  }
} catch { /* Private browsing still supports play in memory. */ }

function volume(channel) {
  return save[channel] ? save.volume[channel] : 0;
}

audio.setVolume('sound', volume('sound'));
audio.setVolume('music', volume('music'));
let port = ports.find(p => p.id === save.port);
let stage;
let mission;
let active;
let overlay = '';
let returnOverlay;
let recordMode = 'shift';
let lastFrame;
let seedCounter = 0;
let backgroundId = '';
let interacted = false;

function persist() {
  try { localStorage.setItem(storageKey, JSON.stringify(save)); }
  catch { toast('이 브라우저에서는 기록이 창을 닫을 때까지만 유지돼요.'); }
}

function showPort() {
  if (backgroundId === port.id) return;
  backgroundId = port.id;
  document.body.dataset.port = port.id;
  const img = new Image();
  img.alt = '';
  img.src = 'art/' + port.id + '.webp';
  img.onload = () => {
    if (img.getAttribute('src') !== 'art/' + backgroundId + '.webp') return;
    const prior = harbor.querySelector('img:last-of-type');
    harbor.replaceChildren(...(prior ? [prior] : []), img);
    img.className = 'port-view';
    if (prior) {
      img.animate([{opacity: 0}, {opacity: 1}], {duration: 420}).finished.then(() => prior.remove());
    }
  };
}

function changePort(target) {
  port = target;
  save.port = port.id;
  showPort();
  persist();
  const picker = document.querySelector('#port-picker');
  if (picker) picker.innerHTML = portButton();
}

function adjacent(direction) {
  changePort(portAt(ports.indexOf(port) + direction));
  audio.play('port');
}

function portButton() {
  return `${icon('pin')}<span><b>${port.name}</b><small>${port.city} · ${port.flag}</small></span>
    <span class="switch-label">항구 선택 ${icon('grid')}</span>`;
}

function resetScreen(name) {
  dismiss();
  toast('');
  active?.destroy?.();
  active = null;
  stage = name;
  document.body.dataset.scene = name;
  app.innerHTML = '';
  audio.scene(name);
  app.focus({preventScroll:true});
  lastFrame = undefined;
}

function menu() {
  resetScreen('menu');
  mission = null;
  showPort();
  app.innerHTML = `
    <nav class="utility" aria-label="게임 메뉴">
      ${round('records','나의 기록','trophy')}
      ${round('help','게임 방법')}
      ${round('quick-music','배경 음악 재생','music')}
      ${round('settings','설정')}
    </nav>
    <div class="home">
      <h1><img src="art/wordmark.svg" alt="PORT SHIFT" width="470" height="251"></h1>
      <div class="subtitle"><i></i>항만 물류 시뮬레이션<i></i></div>
      <div class="launch">
        <button data-act="drive" class="gold start">${icon('truck')}<span>트럭 자유 주행</span></button>
        <div class="shortcuts jobs">
          <button data-act="shift" class="blue">${icon('play')}항구 미션</button>
          <button data-act="yard" class="blue sort-launch">${icon('yard')}3D 야적장</button>
        </div>
        <div class="practice">연습 모드</div>
        <div class="shortcuts">
          <button class="blue" data-act="pack">${icon('pack')}화물 적재</button>
          <button class="blue" data-act="crane">${icon('crane')}컨테이너 쌓기</button>
        </div>
      </div>
    </div>
    <section class="port-switch" aria-label="항구 변경">
      <button data-act="prev-port" aria-label="이전 항구">${icon('left')}</button>
      <button id="port-picker" data-act="ports" aria-live="polite">${portButton()}</button>
      <button data-act="next-port" aria-label="다음 항구">${icon('right')}</button>
    </section>
    <div class="sparkle" aria-hidden="true">${Array.from({length:16}, (_,i) =>
      `<i style="left:${32 + (i * 37 % 15)}%;top:${69 + (i * 23 % 17)}%;animation-delay:-${i * 0.61}s"></i>`).join('')}</div>`;
  updateMusicButton();
}

function updateMusicButton() {
  const btn = app.querySelector('[data-act=quick-music]');
  if (!(btn instanceof HTMLButtonElement)) return;
  const playing = save.music && interacted;
  btn.title = playing ? '배경 음악 끄기' : '배경 음악 재생';
  btn.setAttribute('aria-label',btn.title);
  btn.setAttribute('aria-pressed',String(playing));
}

function dialog(kind, title, content, cls = '') {
  if (stage === 'drive') active?.cancelDrag?.();
  overlay = kind;
  modal.className = cls;
  modal.innerHTML = `<header class="modal-head"><h2 id="modal-title">${title}</h2>${round('close', '닫기')}</header>${content}`;
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
  modal.querySelector('button').focus({preventScroll:true});
}

function dismiss() {
  modal.close();
  modal.replaceChildren();
  overlay = '';
  lastFrame = undefined;
}

function back() {
  if (overlay === 'settings' && returnOverlay) {
    pause();
  } else dismiss();
}

function selectPort() {
  dialog('ports', '항구 선택', `<div class="ports-grid">${ports.map(p => {
    const best = save.records[modeId(p, 'shift')];
    return `<button data-act="choose" data-port="${p.id}" aria-pressed="${port.id === p.id}" class="port-card">
      <img src="art/${p.id}.webp" alt="">
      <span class="locode">${code(p)}</span>${p.id === port.id ? icon('check', 'current') : ''}
      <span class="port-info"><b>${p.name}</b><span>${p.country}</span>
      <span class="level l${p.level}">${levels[p.level]} · ${p.count}개</span>${stars(best ? rating(best.score) : 0)}</span>
    </button>`;
  }).join('')}</div>`, 'port-dialog');
}

function settings() {
  returnOverlay = overlay === 'pause';
  const toggle = (act, glyph, text, on) => `<button class="option" data-act="${act}" role="switch" aria-checked="${on}">${icon(glyph)}${text}<span class="toggle"></span></button>`;
  const mixer = (channel, label) => `<div class="mixer">
    ${toggle(channel, channel, label, save[channel])}
    <div class="volume">
      <input type="range" data-volume="${channel}" min="0" max="100" step="5" value="${volume(channel)}" aria-label="${label} 음량">
      <span aria-hidden="true">${volume(channel)}%</span>
    </div>
  </div>`;
  dialog('settings', '설정', `<div class="settings">
    ${mixer('sound', '효과음')}
    ${mixer('music', '배경 음악')}
    ${document.fullscreenEnabled ? toggle('full', 'fullscreen', '전체 화면', !!document.fullscreenElement) : ''}
    </div><p class="note">설정과 기록은 이 브라우저에 저장돼요.</p>`, 'settings-dialog');
}

function records() {
  const freight = recordMode === 'drive';
  dialog('records', '나의 기록', `<div class="record-tabs">${Object.entries({drive:'자유 주행',...modeLabels}).map(([key, label]) =>
    `<button data-act="tab" aria-pressed="${key === recordMode}" data-mode="${key}">${label}</button>`).join('')}</div>
    <div class="records">${ports.map(p => {
      const record = save.records[modeId(p, recordMode)];
      const haul = save.freight[p.id];
      return `<div><img src="art/${p.id}.webp" alt=""><b>${p.name}</b>
        ${freight && haul ? `<strong>₩${haul.won.toLocaleString('ko-KR')} <small>${haul.runs}건</small></strong>` :
          record ? `${stars(rating(record.score))}<strong>${record.score}점 <small>${clockText(record.seconds)}</small></strong>` : '<span>기록 없음</span>'}
        </div>`;
    }).join('')}</div>
    <p class="note">${freight?'항구별로 완료한 운송과 누적 운송료입니다.':'최고 점수가 같으면 더 짧은 작업 시간을 기록해요.'}</p>`, 'records-dialog');
}

function help() {
  const driveHelp = `<section><div>${icon('truck')}</div><div><h3>트럭 자유 주행</h3>
    <p>운전석 옆에서 탑승하고 노란 화살표를 따라가세요. 부두에서 컨테이너를 싣고 민트색 도착 지점에서 배송하면 운송료를 받아요.</p>
    <small>WASD 또는 방향키로 이동 · E 탑승과 상하차 · F 내리기 · Space 정지</small></div></section>`;
  if (stage === 'drive') {
    dialog('help','자유 주행 방법',`<div class="how">${driveHelp}
      <section><div>${icon('pin')}</div><div><h3>항구 탐색</h3><p>미니맵을 누르면 전체 지도가 열립니다. 화면을 드래그해 주위를 둘러보세요. 길이 막히면 회전 화살표로 가까운 도로에 복귀하세요.</p>
      <small>M 지도 · C 시점 · H 경적 · R 도로 복귀 · Shift 달리기</small></div></section>
      <section><div>${icon('anchor')}</div><div><h3>충돌과 구조</h3>
      <p>세게 부딪히면 가로등이 꺾이고 컨테이너가 무너져요. 바다에 빠지면 약 4초 후 화물과 함께 복귀해요.</p>
      <small>바로 복귀하려면 R이나 화면의 도로 복귀 버튼을 누르세요.</small></div></section>
      <p class="note">목표 지점에서 자동으로 감속해요. 상차 후 큰 충돌이나 추락 없이 배송하면 10,000원을 더 받아요.</p></div>
      <button class="gold" data-act="close">확인</button>`,'help-dialog');
    return;
  }
  const yardHelp = `<section><div>${icon('yard')}</div><div><h3>3D 야적장</h3>
    <p>컨테이너나 구역 번호를 눌러 맨 위 화물을 고르세요. 민트색으로 표시된 빈자리나 같은 색 위에 옮길 수 있어요. 같은 색을 목표 높이까지 모으면 완성입니다.</p>
    <small>드래그로 회전 · 휠로 확대 · 숫자 1~6으로 선택 · H로 힌트</small></div></section>`;
  if (stage === 'yard') {
    dialog('help','게임 방법',`<div class="how">${yardHelp}<p class="note">목표보다 한 번 더 옮길 때마다 35점, 힌트 한 번에 60점이 차감돼요. 되돌려도 이동 횟수는 유지됩니다.</p></div><button class="gold" data-act="close">확인</button>`,'help-dialog');
    return;
  }
  dialog('help', '게임 방법', `<div class="how">
    ${stage==='menu'?driveHelp:''}
    <p>시작 화면에서 항구를 선택하세요. <b>항구 미션</b>을 누르면 두 작업을 이어서 진행합니다.</p>
    <section><div>${icon('pack')}</div><div><h3>01 &nbsp;화물 적재</h3>
    <p>화물을 끌어 빈칸에 놓거나, 화물을 선택하고 놓을 칸을 누르세요. 회전 버튼으로 방향을 바꿔 빈틈없이 채우세요.</p>
    <small>회전 R · 되돌리기 Ctrl + Z · 힌트 H</small></div></section>
    <section><div>${icon('crane')}</div><div><h3>02 &nbsp;컨테이너 쌓기</h3>
    <p>크레인이 노란 목표 칸 위에 올 때 화면을 누르세요. 중심에 가까울수록 높은 점수를 얻습니다. 세 번 놓치면 쌓기를 다시 시도할 수 있어요.</p>
    <small>내리기 Space · 일시 정지 Esc</small></div></section>
    ${stage==='menu' ? yardHelp : ''}
    <p class="note">각 작업은 1,000점 만점입니다. 두 점수의 평균이 700점이면 별 2개, 900점이면 별 3개를 받아요.</p>
    </div><button class="gold" data-act="close">확인</button>`, 'help-dialog');
}

function pause() {
  if (!active || active.done) return;
  active.cancelDrag?.();
  dialog('pause','일시 정지',`<p class="note">${port.name} · ${stage==='drive'?'자유 주행':modeLabels[stage]}</p>
    <div class="pause-list">
      <button class="gold" data-act="resume">${icon('play')}계속하기</button>
      <button class="blue" data-act="restart">${icon('rotate')}${stage==='drive'?'부두에서 다시 시작':'현재 작업 다시 하기'}</button>
      <button class="blue" data-act="settings">${icon('settings')}설정</button>
      <button class="blue" data-act="menu">${icon('home')}첫 화면으로</button>
    </div>`);
}

function start(mode, repeat = false) {
  const seed = repeat ? mission.seed : ports.indexOf(port) * 43 + seedCounter++;
  mission = { mode, seed, packed: null, packSeconds: 0 };
  task(mode === 'shift' ? 'pack' : mode);
}

function task(type) {
  resetScreen(type);
  if (type === 'drive') {
    app.innerHTML='<section id="drive"></section>';
    active=freeDrive(app.firstElementChild,port,save.freight[port.id] || {runs:0,won:0},record=>{
      save.freight[port.id]=record;
      persist();
    });
    return;
  }
  const linked = mission.mode === 'shift';
  const isPack = type === 'pack';
  app.innerHTML = `<section class="work">
    <header class="hud">
      ${round('pause','일시 정지')}
      <div class="location">${icon('pin')}<b>${port.name}</b><span>${code(port)}</span></div>
      <div class="steps">${linked ?
        `<span class="${isPack ? 'here' : 'finished'}">${isPack ? '01' : icon('check')} 화물 적재</span>${icon('right')}<span class="${!isPack ? 'here' : ''}">02 컨테이너 쌓기</span>`
        : `<span class="here">${type==='yard' ? '' : '연습 모드 · '}${modeLabels[type]}</span>`}</div>
      <div class="clock">${icon('time')}<time>00:00</time></div>
      ${round('help','게임 방법')}
    </header>
    <div id="task"></div>
  </section>`;
  const root = document.querySelector('#task');
  const build = {pack:loadCargo, crane:operateCrane, yard:sortYard}[type];
  const timer = document.querySelector('time');
  let elapsed = 0;
  active = build(root, port, mission.seed, (result) => {
    active.done = true;
    const seconds = Math.floor(elapsed);
    if (linked && isPack) {
      mission.packed = result;
      mission.packSeconds = seconds;
      intermission(result, seconds);
    } else finish(result, seconds);
  });
  active.clock = dt => {
    const then = Math.floor(elapsed);
    elapsed += dt;
    if (Math.floor(elapsed) !== then) timer.textContent = clockText(elapsed);
  };
}

function intermission(result, seconds) {
  resetScreen('result');
  audio.play('clear');
  app.innerHTML = `<section class="summary panel">
    <small class="kicker">${port.name} &nbsp; / &nbsp; 01 완료</small>
    <h2>화물 적재 완료!</h2>
    ${stars(rating(result.score))}
    <div class="points">${result.score}<small>점</small></div>
    <p class="details">${result.detail} · ${clockText(seconds)}</p>
    <p class="next-info">${icon('crane')}이제 적재한 컨테이너를 포함해 총 ${port.count}개를 쌓으세요.</p>
    <button class="gold" data-act="continue">컨테이너 쌓기 ${icon('arrow')}</button>
    <button class="subtle" data-act="menu">첫 화면으로</button>
  </section>`;
}

function finish(result, seconds) {
  const label = stage;
  const pack = mission.packed;
  const failed = result.failed;
  const score = pack ? Math.round((pack.score + result.score) / 2) : result.score;
  const record = {score, seconds: seconds + mission.packSeconds};
  const key = modeId(port, mission.mode);
  const next = portAt(ports.indexOf(port) + 1);
  const onward = pack && !failed;
  let newBest = false;
  if (!failed) {
    save.records[key] = bestOf(save.records[key], record);
    newBest = save.records[key] === record;
    persist();
  }
  resetScreen('result');
  audio.play(failed ? 'fail' : 'win');
  const title = failed ? '다시 도전!' : pack ? '항구 미션 완료!' : modeLabels[label] + ' 완료!';
  app.innerHTML = `<section class="summary panel">
    <small class="kicker">${port.name} &nbsp; / &nbsp; ${modeLabels[mission.mode]}</small>
    <h2>${title}</h2>
    ${failed ? `<div class="failure">${icon('crane')}</div>
      <p>컨테이너 ${port.count}개 중 ${result.stacked}개를 쌓았어요.</p>
      <p class="note">${pack ? '화물 적재 점수는 유지됩니다.' : '노란 칸과 위치가 맞으면 초록색으로 바뀌어요.'}</p>`
    : `${stars(rating(score))}
      <div class="points">${score}<small>점</small></div>
      <p class="details">${newBest ? '최고 기록!' : '최고 ' + save.records[key].score + '점'} &nbsp; · &nbsp; ${clockText(record.seconds)}</p>
      <div class="breakdown">${pack ? `<div><b>화물 적재</b><span>${pack.detail}</span><b>${pack.score}점</b></div>` : ''}
      <div><b>${modeLabels[label]}</b><span>${result.detail}</span><b>${result.score}점</b></div></div>`}
    <button class="gold" data-act="${onward ? 'onward' : failed ? 'retry' : 'play-more'}">
      ${onward ? next.name + '으로 이동 ' + icon('arrow') : icon('rotate') + (failed ? '쌓기 다시 도전' : '한 번 더')}
    </button>
    <div class="summary-links"><button class="subtle" data-act="menu">첫 화면으로</button>
      ${failed ? '' : '<button class="subtle" data-act="repeat">같은 미션 다시 하기</button>'}</div>
    </section>`;
}

const actions = {
  'prev-port': () => adjacent(-1),
  'next-port': () => adjacent(1),
  'ports': selectPort,
  choose(button) {
    changePort(ports.find(p => p.id === button.dataset.port));
    audio.play('port');
    dismiss();
  },
  settings, records, help, pause, menu,
  close: back, resume: dismiss,
  tab(button) {
    recordMode = button.dataset.mode;
    records();
    const tab = modal.querySelector('button[aria-pressed=true]');
    if (tab instanceof HTMLButtonElement) tab.focus();
  },
  sound: () => toggleSetting('sound'),
  music: () => toggleSetting('music'),
  'quick-music'() {
    if (interacted || !save.music) toggleSetting('music');
  },
  full: async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { toast('전체 화면으로 전환할 수 없어요.'); }
  },
  drive: () => start('drive'), shift: () => start('shift'), crane: () => start('crane'), pack: () => start('pack'), yard: () => start('yard'),
  continue: () => task('crane'), retry: () => task('crane'), restart: () => task(stage),
  onward() {
    changePort(portAt(ports.indexOf(port) + 1));
    start('shift');
  },
  repeat: () => start(mission.mode, true),
  'play-more': () => start(mission.mode),
};

function setVolume(channel, level) {
  save[channel] = level > 0;
  if (level > 0) save.volume[channel] = level;
  audio.setVolume(channel, level);
  modal.querySelector('[data-act=' + channel + ']')?.setAttribute('aria-checked', String(save[channel]));
  const slider = modal.querySelector('[data-volume=' + channel + ']');
  if (slider instanceof HTMLInputElement) {
    slider.value = String(level);
    slider.nextElementSibling.textContent = level + '%';
  }
  updateMusicButton();
}

function toggleSetting(channel) {
  setVolume(channel, save[channel] ? 0 : save.volume[channel]);
  if (channel === 'sound' && save.sound) audio.play('click');
  persist();
}

modal.addEventListener('input', event => {
  const slider = event.target;
  if (slider instanceof HTMLInputElement && slider.dataset.volume) {
    setVolume(slider.dataset.volume, slider.valueAsNumber);
  }
});
modal.addEventListener('change', event => {
  const slider = event.target;
  if (!(slider instanceof HTMLInputElement) || !slider.dataset.volume) return;
  if (slider.dataset.volume === 'sound') audio.play('place');
  persist();
});

document.addEventListener('fullscreenchange', () => {
  modal.querySelector('[data-act=full]')?.setAttribute('aria-checked', String(!!document.fullscreenElement));
});
document.addEventListener('pointerdown', event => {
  audio.unlock();
  if (event.target instanceof Element && !event.target.closest('[data-act=quick-music]')) {
    interacted=true;
    updateMusicButton();
  }
}, {capture:true});
document.addEventListener('click', e => {
  if (!(e.target instanceof Element)) return;
  const btn = e.target.closest('button[data-act]');
  if (!(btn instanceof HTMLButtonElement) || btn.disabled) return;
  audio.unlock();
  const act = btn.dataset.act;
  if (actions[act]) {
    if (!act.includes('port') && act !== 'choose') audio.play('click');
    actions[act](btn);
    interacted = true;
    updateMusicButton();
  }
});

modal.addEventListener('cancel', e => { e.preventDefault(); back(); });
modal.addEventListener('click', e => {
  if (e.target !== modal) return;
  const r = modal.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) back();
});

document.addEventListener('keydown', e => {
  if (e.defaultPrevented || e.altKey || modal.open || e.isComposing) return;
  audio.unlock();
  if (e.key !== 'Enter' && e.code !== 'Space') {
    interacted = true;
    updateMusicButton();
  }
  if (stage === 'menu' && ['ArrowLeft','ArrowRight'].includes(e.key)) {
    adjacent(e.key === 'ArrowLeft' ? -1 : 1);
    e.preventDefault();
  } else if (e.key === 'Escape' && !e.repeat) {
    // Keep the same key from closing the dialog that it just opened.
    e.preventDefault();
    if(!active?.closeMap?.())pause();
  } else if (active) {
    active.key?.(e);
  }
});

document.addEventListener('visibilitychange', () => {
  lastFrame = undefined;
  if (document.hidden && !modal.open) pause();
});

function frame(now) {
  if (active && !active.done && !modal.open && !document.hidden) {
    const dt = Math.max(0, (now - (lastFrame ?? now)) / 1000);
    active.clock(dt);
    active.tick?.(Math.min(stage==='drive' ? .1 : .06, dt));
  }
  lastFrame = now;
  requestAnimationFrame(frame);
}

if (location.hash === '#drive') start('drive');
else menu();
requestAnimationFrame(frame);
