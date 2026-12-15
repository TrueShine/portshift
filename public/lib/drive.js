import { round, icon, toast } from './ui.js';
import { ports } from './ports.js';
import { audio } from './audio.js';
import { driveRenderer } from './drive-renderer.js';
import { harborWorld } from './drive-world.js';
import { drawMap, routeTo, drawOverhead } from './drive-map.js';
import { hauling } from './haul.js';

const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const money=n=>'₩'+n.toLocaleString('ko-KR');
const distance=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
const diff=(x,y)=>Math.atan2(Math.sin(x-y),Math.cos(x-y));
const codes=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD','Space','ShiftLeft','ShiftRight'];

// Keep a chase camera out of the buildings, even when reversing into a corner.
function clipCamera(eye,aim,obstacles) {
  let arm=1;
  for(const b of obstacles) {
    if(b.disabled || b.h<1)continue;
    let near=0,far=1;
    for(const i of [0,2,1]) {
      const mid=i===0?b.x:i===1?b.h/2:b.z;
      const r=(i===0?b.w:i===1?b.h:b.d)*.5+.26;
      const d=eye[i]-aim[i],delta=mid-aim[i];
      if(Math.abs(d)<.001) {
        if(Math.abs(delta)>r){far=-1;break;}
      } else {
        near=Math.max(near,(delta-r*Math.sign(d))/d);
        far=Math.min(far,(delta+r*Math.sign(d))/d);
        if(far<near)break;
      }
    }
    if(near>0 && near<far)arm=Math.min(arm,near);
  }
  return eye.map((n,i)=>aim[i]+(n-aim[i])*arm);
}

export function freeDrive(root,port,record,saveRecord) {
  const index=ports.indexOf(port);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const touch=matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints>0;
  const controller=new AbortController();
  const listen=(el,type,fn)=>el.addEventListener(type,fn,{signal:controller.signal});
  const keys=new Set();
  const pointers=new Map();
  let engine,render,mapOpen=false,drag=null,stick=null;
  let yaw=.535,tilt=0,lastCamera=-10,high=false,lastDraw=-1;
  let previousAction='',lastHorn=-10,currentGoal=null,route=[],mapTime=-1;
  let receiptUntil=0,suppressGas=false,waterView=0;
  const sim=hauling(index,record,event);
  const s=sim.state;
  const {truck,person}=s;
  const get=selector=>root.querySelector(selector);

  root.className='drive'+(touch?' touch':'');
  root.innerHTML=`
    <canvas class="street-view" aria-label="${port.name} 자유 주행"></canvas>
    <div class="drive-dim"></div>
    <div class="drive-top">
      ${round('pause','일시 정지')}
      <button class="job" data-go="orders" aria-label="운송 의뢰와 지도 열기">
        <span class="job-symbol">${icon('truck')}</span>
        <div><small>${port.name} · <span class="job-tag"></span></small>
          <b class="job-title" aria-live="polite"></b>
          <span class="job-detail"></span>
        </div>
      </button>
      <div class="funds"><b></b><small></small></div>
      ${round('help','자유 주행 방법')}
    </div>
    <div class="dispatch">
      <button class="drive-map" data-go="map" aria-label="배차 지도 열기" aria-expanded="false">
        <canvas></canvas><span>배차 ${icon('fullscreen')}</span>
      </button>
      <section class="dispatch-board" aria-label="운송 의뢰">
        <small>${icon('pin')} ${port.name} · 배차 지도</small>
        <h2></h2>
        <div class="offers"></div>
        <div class="map-legend"><span>현재 경로</span><span>배송 경로</span></div>
        <button class="gold" data-go="back">지도 닫기 ${icon('arrow')}</button>
      </section>
    </div>
    <div class="drive-pin" aria-hidden="true"><div>${icon('pin')}<b></b></div><span></span></div>
    <div class="drive-receipt" role="status"></div>
    <div class="speed"><small>정차</small><b>0</b><span>km/h</span><i></i></div>
    <div class="drive-actions">
      <div class="rescue-info" role="status" hidden>
        <strong>트럭이 바다에 빠졌어요</strong>
        <span></span><i></i>
      </div>
      <button class="gold interact" data-go="action"><kbd>E</kbd><span></span></button>
      <div class="drive-hint"></div>
    </div>
    <div class="drive-tools">
      <button data-go="camera" title="시점 변경 (C)" aria-label="시점 변경">${icon('camera')}</button>
      <button data-go="recover" title="도로 복귀 (R)" aria-label="도로 복귀">${icon('rotate')}</button>
      <button data-go="horn" title="경적 (H)" aria-label="경적">${icon('sound')}</button>
    </div>
    <div class="drive-touch">
      <div class="joystick" aria-label="걷기"><i></i></div>
      <div class="wheel-controls">
        <button aria-label="왼쪽" data-hold="KeyA">${icon('left')}</button>
        <button aria-label="오른쪽" data-hold="KeyD">${icon('right')}</button>
      </div>
      <div class="pedals">
        <button data-hold="KeyS" aria-label="후진">후진</button>
        <button data-hold="Space" aria-label="브레이크">정지</button>
        <button data-hold="KeyW" aria-label="가속">가속</button>
      </div>
    </div>`;
  const viewport=get('.street-view'),map=get('.drive-map'),mapCanvas=get('.drive-map canvas');
  const board=get('.dispatch-board');
  const pin=get('.drive-pin'),receipt=get('.drive-receipt');
  const action=get('.interact'),hint=get('.drive-hint'),pad=get('.joystick');
  const rescue=get('.rescue-info');
  const title=get('.job-title'),detail=get('.job-detail'),tag=get('.job-tag');
  const speed=get('.speed');
  let flatMap;
  function graphics() {
    try {
      engine=driveRenderer(viewport,index);
      if(engine)render=harborWorld(engine,index,s.plan);
    } catch(error) {
      console.warn('자유 주행 3D 렌더링 오류',error);
      engine=null;
    }
    root.classList.toggle('chart',!engine);
    if(!engine){
      if(!flatMap) {
        flatMap=document.createElement('canvas');
        flatMap.className='drive-chart';
        root.prepend(flatMap);
      }
      toast('이 기기에서는 평면 항구 지도로 운전할 수 있어요.',3200);
    }
  }
  listen(viewport,'webglcontextlost',e=>{
    e.preventDefault();
    stopInput();
    engine=null;
    root.classList.add('chart');
    if(!flatMap){flatMap=document.createElement('canvas');flatMap.className='drive-chart';root.prepend(flatMap);}
  });
  listen(viewport,'webglcontextrestored',graphics);
  graphics();

  function event(name,value) {
    if(name==='note')toast(value,2400);
    else if(name==='overboard'){
      toast('');
      const normal=Math.atan2(s.water.dx,-s.water.dz);
      waterView=normal+(diff(yaw,normal)<0?-1.4:1.4);
      receiptUntil=0;
      stopInput();
    } else if(name==='rescue'){
      yaw=truck.yaw;tilt=0;lastCamera=-10;
      mapTime=-1;
      stopInput();
      audio.play(name);
    } else if(name==='paid'){
      saveRecord({...s.record});
      audio.play('cash');
      suppressGas=true;
      receipt.innerHTML=`<span>배송 완료${value.bonus?' · 무사고 보너스 포함':''}</span>
        <strong>+${money(value.fare)}</strong><small>다음 상차지 · ${s.contract.from.label}</small>`;
      receiptUntil=s.now+3.8;
      receipt.classList.add('visible');
    } else audio.play(name);
  }
  function stopInput(){
    keys.clear();
    pointers.clear();
    for(const el of root.querySelectorAll('[data-hold]'))el.classList.remove('held');
    stick=drag=null;
    pad.firstElementChild.style.translate='';
    audio.motor(null);
  }

  function offers() {
    board.querySelector('h2').textContent=s.loaded ? '진행 중인 운송' : '운송 의뢰 선택';
    const list=board.querySelector('.offers');
    list.innerHTML=(s.loaded?[s.contract]:s.jobs).map((job,i)=>`
      <button data-contract="${i}" aria-pressed="${job===s.contract}" ${s.loaded?'disabled':''}>
        <span>${job.from.label} ${icon('arrow')} ${job.to.label}</span>
        <small>${job.cargo}</small><b>${money(job.fee)}</b>
      </button>`).join('');
    board.querySelector('.map-legend').hidden=s.loaded;
  }
  function toggleMap(next=!mapOpen) {
    if(next && (s.transfer || s.water))return;
    mapOpen=next;
    root.classList.toggle('map-open',mapOpen);
    if(mapOpen)offers();
    map.setAttribute('aria-expanded',String(mapOpen));
    map.setAttribute('aria-label',mapOpen?'지도 닫기':'배차 지도 열기');
    mapTime=-1;
    stopInput();
    updateHud();
  }
  function act(id) {
    if(s.water && id!=='recover' && id!=='action')return;
    if(id==='map' || id==='orders'){toggleMap();return;}
    if(mapOpen){toggleMap(false);return;}
    if(id==='camera'){
      high=!high;tilt=0;
      yaw=s.driving?truck.yaw:person.yaw;
      lastCamera=-10;
    } else if(id==='horn') {
      if(s.driving && s.now-lastHorn>.75){audio.play('horn');lastHorn=s.now;}
    } else if(id==='recover') {
      sim.recover();
      yaw=truck.yaw;tilt=0;
      lastCamera=-10;
      stopInput();
    } else if(id==='action' || id==='exit') {
      const wasDriving=s.driving;
      sim.interact(id==='exit');
      if(wasDriving!==s.driving) {
        stopInput();
        yaw=s.driving ? truck.yaw : truck.yaw+.56;
        tilt=0;
        high=false;
      }
      mapTime=-1;
    }
    updateHud();
  }

  listen(root,'click',e=>{
    const job=e.target.closest('[data-contract]');
    if(job && mapOpen && sim.selectJob(Number(job.dataset.contract))) {
      for(const el of board.querySelectorAll('[data-contract]'))el.setAttribute('aria-pressed',String(el===job));
      audio.play('select');
      mapTime=-1;
      updateHud();
      return;
    }
    const button=e.target.closest('[data-go]');
    if(button){act(button.dataset.go);button.blur();}
  });
  listen(window,'blur',stopInput);
  listen(window,'keyup',e=>keys.delete(e.code));
  function key(e) {
    if(e.metaKey || e.ctrlKey || e.altKey)return;
    const command={KeyE:'action',KeyF:'exit',KeyC:'camera',KeyR:'recover',KeyM:'map',KeyH:'horn'}[e.code];
    if(command){
      e.preventDefault();
      if(!e.repeat)act(command);
    } else if(codes.includes(e.code)){
      if(e.code==='Space' && e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible'))return;
      e.preventDefault();
      if(!mapOpen && !s.water && !e.repeat)keys.add(e.code);
    }
  }
  listen(viewport,'pointerdown',e=>{
    if(mapOpen){toggleMap(false);return;}
    if(e.button!==0 || drag || s.water)return;
    viewport.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,tilt};
  });
  listen(viewport,'pointermove',e=>{
    if(drag?.id!==e.pointerId)return;
    yaw=drag.yaw-(e.clientX-drag.x)*.006;
    tilt=clamp(drag.tilt+(e.clientY-drag.y)*.016,-1.15,4.8);
    lastCamera=s.now;
  });
  function endLook(e){if(drag?.id===e.pointerId)drag=null;}
  listen(viewport,'lostpointercapture',endLook);
  listen(viewport,'pointerup',endLook);
  listen(viewport,'pointercancel',endLook);

  for(const button of root.querySelectorAll('[data-hold]')){
    listen(button,'pointerdown',e=>{
      e.preventDefault();
      if(s.water)return;
      button.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId,button.dataset.hold);
      button.classList.add('held');
    });
    const end=e=>{pointers.delete(e.pointerId);button.classList.remove('held');};
    for(const event of ['pointerup','lostpointercapture','pointercancel'])listen(button,event,end);
  }
  function moveStick(e) {
    if(stick?.id!==e.pointerId)return;
    const r=pad.getBoundingClientRect();
    const dx=(e.clientX-r.left-r.width/2)/(r.width*.32),dz=(e.clientY-r.top-r.height/2)/(r.height*.32);
    const scale=1/Math.max(1,Math.hypot(dx,dz));
    stick.dx=dx*scale;stick.dz=dz*scale;
    pad.firstElementChild.style.translate=stick.dx*76+'% '+stick.dz*76+'%';
  }
  listen(pad,'pointerdown',e=>{
    pad.setPointerCapture(e.pointerId);
    stick={id:e.pointerId,dx:0,dz:0};
    moveStick(e);
  });
  listen(pad,'pointermove',moveStick);
  listen(pad,'lostpointercapture',()=>{stick=null;pad.firstElementChild.style.translate='';});

  function controls() {
    const buttons=[...pointers.values()];
    const held=(code,alt='')=>keys.has(code)||keys.has(alt)||buttons.includes(code);
    const forward=held('KeyW','ArrowUp');
    if(!forward)suppressGas=false;
    return {
      throttle:stick ? -stick.dz : Number(forward && !suppressGas)-Number(held('KeyS','ArrowDown')),
      steer:stick ? stick.dx : Number(held('KeyD','ArrowRight'))-Number(held('KeyA','ArrowLeft')),
      brake:held('Space')||suppressGas,
      run:held('ShiftLeft','ShiftRight') || !!stick,
      yaw:engine ? yaw : 0
    };
  }

  let lastTitle='',lastTag='',lastDetail='',digits=-1,lastBalance=-1;
  function updateHud() {
    const p=sim.prompt();
    const goal=sim.goal();
    const meters=Math.round(distance(s.driving?truck:person,goal));
    const status=s.driving ? (s.loaded?'배송':'상차') : '도보';
    const heading=s.transfer ? (s.loaded?'화물을 내리는 중':'컨테이너를 싣는 중') :
      !s.driving ? (p?'트럭에 탑승하세요':'트럭으로 돌아가세요') :
      goal.label+' · '+(s.loaded?'화물 배송':'화물 상차');
    const text=s.driving ? s.contract.cargo+' · '+money(s.contract.fee) :
      (p ? (s.loaded?'배송지 · '+s.contract.to.label:'상차지 · '+s.contract.from.label) : '운전석까지 '+meters+' m');
    if(lastTitle!==heading){title.textContent=heading;lastTitle=heading;}
    if(lastTag!==status){tag.textContent=status;lastTag=status;}
    if(lastDetail!==text){detail.textContent=text;lastDetail=text;}
    if(s.record.won!==lastBalance) {
      get('.funds b').textContent=money(s.record.won);
      get('.funds small').textContent='운송 '+s.record.runs+'건';
      lastBalance=s.record.won;
    }
    root.classList.toggle('aboard',s.driving);
    root.classList.toggle('moving-box',!!s.transfer);
    root.classList.toggle('laden',s.loaded);
    root.classList.toggle('overboard',!!s.water);
    rescue.hidden=!s.water;
    if(s.water){
      const left=Math.max(0,s.water.duration-s.water.elapsed);
      const status=Math.ceil(left)+'초 후 자동 복귀'+(s.loaded?' · 화물 유지':'');
      const label=rescue.querySelector('span');
      if(label.textContent!==status)label.textContent=status;
      rescue.style.setProperty('--left',(left/s.water.duration*100)+'%');
    }
    if(p!==previousAction || !hint.textContent) {
      previousAction=p;
      action.hidden=!p || !!s.transfer;
      action.querySelector('span').textContent=p;
      action.classList.toggle('secondary',p==='트럭에서 내리기');
      hint.textContent=s.transfer || s.water ? '' : !s.driving ?
        'WASD 이동　 Shift 달리기　 드래그로 시점 변경' :
        'WASD 운전　 Space 정지　 F 하차　 C 시점　 M 배차';
    }
    const kph=Math.round(Math.abs(truck.speed)*3.6);
    if(digits!==kph){
      digits=kph;
      speed.querySelector('b').textContent=kph;
      speed.querySelector('small').textContent=kph ? (truck.speed<0?'R':'D') : 'P';
      speed.style.setProperty('--gas',Math.min(100,kph*100/85)+'%');
    }
    if(s.now>=receiptUntil)receipt.classList.remove('visible');
    if(goal.label!==currentGoal || s.now-mapTime>(engine ? .085 : .033) || mapTime<0){
      mapTime=s.now;
      currentGoal=goal.label;
      route=sim.route();
      const target=mapOpen ? (s.loaded?s.contract.to:s.contract.from) : goal;
      const data={player:s.driving?truck:person,truck,points:s.points,target,
        route:mapOpen?routeTo(truck,target):route,expanded:mapOpen,
        freight:mapOpen && !s.loaded?routeTo(s.contract.from,s.contract.to):[]};
      if(engine || mapOpen)drawMap(mapCanvas,data);
      if(!engine)drawOverhead(flatMap,s,route,goal);
    }
  }

  function marker() {
    const pt=sim.goal();
    const range=distance(s.driving?truck:person,pt);
    const show=engine && !s.transfer && !s.water && range>(s.driving ? 8.8 : 3.6);
    pin.hidden=!show;
    if(!show)return;
    const p=engine.project(pt.x,s.driving?4.3:3.5,pt.z);
    const w=viewport.clientWidth,h=viewport.clientHeight;
    const off=p.d<0 || p.x<45 || p.x>w-45;
    const toLeft=p.side<0;
    const x=off ? (toLeft?48:w-48) : p.x;
    const y=off ? h*.4 : clamp(p.y,Math.min(132,h*.32),h*.68);
    pin.style.left=x+'px';pin.style.top=y+'px';
    pin.classList.toggle('left',off && toLeft);
    pin.classList.toggle('right',off && !toLeft);
    const label=Math.round(range)+' m';
    if(pin.querySelector('b').textContent!==label)pin.querySelector('b').textContent=label;
  }

  function draw(dt) {
    if(!engine){marker();return;}
    const portrait=viewport.clientWidth<viewport.clientHeight*.89;
    const pos=s.driving?truck:person;
    if(s.driving && !s.water && !drag && s.now-lastCamera>1.6) {
      yaw+=diff(truck.yaw,yaw)*(1-Math.exp(-dt*(reduced?20:6)));
      tilt*=Math.exp(-dt*3);
    }
    const loading=s.transfer && !reduced ? Math.sin(Math.PI*s.transfer.elapsed/s.transfer.duration)**2 : 0;
    const water=s.water;
    const plunge=water?clamp(water.elapsed*1.7,0,1):0;
    const cut=plunge*plunge*(3-2*plunge);
    const focus=s.focus;
    const age=focus?s.now-focus.at:10;
    const blend=!reduced && !drag && s.driving && !water && focus && age<2.9 && !loading && s.now-lastCamera>1.6
      ? Math.min(1,age*1.65,(2.9-age)*1.24,Math.max(0,(15-distance(focus,pos))*.14)) : 0;
    const response=blend*blend*(3-2*blend);
    const swing=response?clamp(diff(focus.heading,yaw),-1.18,1.18)*response:0;
    const angle=yaw+loading*.81+swing+(reduced?0:diff(waterView,yaw)*cut);
    const dx=Math.sin(angle),dz=-Math.cos(angle);
    const ahead=s.driving ? 2-3*loading : 1.19;
    const height=s.driving ? (high?13:5.8)+loading*3.2+response*2.8 : high?6.8:3.05;
    const dist=(s.driving ? (high?16:13.5)+response*(portrait?5.2:1.1)-cut*2 : 6.9)*(portrait?1.16:1);
    const aim=[pos.x+dx*ahead,s.driving?(s.loaded?2.05:1.62)+loading*1.9:1.42,pos.z+dz*ahead];
    if(response) {
      aim[0]+=(focus.x-aim[0])*response*.52;
      aim[1]+=response*1.19;
      aim[2]+=(focus.z-aim[2])*response*.52;
    }
    if(water){
      aim[0]-=dx*ahead*cut;
      aim[1]+=(Math.max(-1.22,water.height+1.25)-aim[1])*cut;
      aim[2]-=dz*ahead*cut;
    }
    const shake=reduced?0:s.shock;
    const eye=clipCamera([pos.x-dx*dist+.23*shake*Math.sin(s.now*69),
      (height+tilt)*(1-cut)+7.2*cut+.27*shake*Math.cos(s.now*58),pos.z-dz*dist],aim,s.plan.obstacles);
    render(s,eye,aim,portrait?1.23:1.045,route);
    marker();
  }

  function tick(dt) {
    if(mapOpen) {
      if(mapTime<0)updateHud();
      return;
    }
    engine?.budget(dt);
    const input=controls();
    sim.step(input,dt);
    if(s.driving && !s.water)audio.motor(truck.speed,input.throttle);
    if(s.now-lastDraw>=1/65 || lastDraw<0 || dt===0) {
      updateHud();draw(dt);
      lastDraw=s.now;
    }
  }
  const resize=new ResizeObserver(()=>{mapTime=lastDraw=-1;});
  resize.observe(root);
  resize.observe(map);
  tick(0);
  return {
    key,clock(){},tick,
    closeMap(){if(!mapOpen)return false;toggleMap(false);return true;},
    cancelDrag(){if(mapOpen)toggleMap(false);stopInput();},
    destroy(){
      controller.abort();resize.disconnect();stopInput();engine?.destroy();
    },
  };
}
