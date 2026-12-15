import { ensemble } from './music.js';

// All audio is local. The AudioContext is created on the first trusted input.
let ctx, music, effects, noise, beat;
let soundLevel=0, musicLevel=0, sceneName='menu';
let engine;
let timer, step=0, nextBeat=0;
const doc=globalThis.document;

function playNode(node, bus, t, duration, level, attack=.006, sustain=.20) {
  const env=ctx.createGain();
  env.gain.setValueAtTime(.0001,t);
  env.gain.exponentialRampToValueAtTime(level,t+attack);
  env.gain.exponentialRampToValueAtTime(level*.8,t+Math.max(attack,duration*sustain));
  env.gain.exponentialRampToValueAtTime(.0001,t+duration);
  node.connect(env).connect(bus);
  node.start(t);
  node.stop(t+duration+.02);
  node.onended=()=>{node.disconnect();env.disconnect();};
}

function tone(bus, frequency, t, length, level, end=frequency, wave='sine', attack=.006, sustain=.2) {
  const osc=ctx.createOscillator();
  osc.type=wave;
  osc.frequency.setValueAtTime(frequency,t);
  osc.frequency.exponentialRampToValueAtTime(end,t+length*.82);
  playNode(osc,bus,t,length,level,attack,sustain);
}

function hiss(bus, hz, t, length, level, type='bandpass', sustain=.08) {
  const source=ctx.createBufferSource();
  const filter=ctx.createBiquadFilter();
  source.buffer=noise;
  source.loop=true;
  filter.type=type;
  filter.frequency.value=hz;
  filter.Q.value=.78;
  filter.connect(bus);
  playNode(source,filter,t,length,level,.003,sustain);
}

// One band-limited combustion oscillator carries the firing pulses. Shifts
// lower its pitch while preserving the truck's overall increase in speed.
function motor(speed, throttle=0) {
  if (!ctx || speed === null || !soundLevel || doc?.hidden || sceneName!=='drive') {
    if (engine) {
      const {voice, filter, gain} = engine;
      engine = undefined;
      const t = ctx.currentTime;
      gain.gain.cancelScheduledValues(t);
      gain.gain.setTargetAtTime(.0001,t,.017);
      voice.onended = () => { voice.disconnect(); filter.disconnect(); gain.disconnect(); };
      voice.stop(t+.08);
    }
    return;
  }
  const t = ctx.currentTime;
  if (!engine) {
    const voice=ctx.createOscillator(), filter=ctx.createBiquadFilter(), gain=ctx.createGain();
    const harmonics = new Float32Array([0,.47,1,.37,.64,.19,.25,.11,.15,.1,.07,.04]);
    voice.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(harmonics.length), harmonics));
    filter.type='lowpass';
    filter.Q.value=.48;
    gain.gain.value=.0001;
    voice.connect(filter).connect(gain).connect(effects);
    voice.start(t);
    engine={voice,filter,gain,nextUpdate:t};
  }
  if(t<engine.nextUpdate) return;
  engine.nextUpdate=t+.045;
  const velocity=Math.min(24, Math.abs(speed));
  const gear=velocity<6 ? 1 : velocity<13 ? 2 : velocity<20 ? 3 : 4;
  const load=Math.min(1,Math.abs(throttle));
  const firing=28 + velocity*3.7/(1+.52*(gear-1)) + 8*load;
  engine.voice.frequency.setTargetAtTime(firing,t,.18);
  engine.filter.frequency.setTargetAtTime(270+firing*2+load*240,t,.13);
  engine.gain.gain.setTargetAtTime(.058+.032*load+.001*velocity,t,.08);
}

function percussion(voice,t,level) {
  if (voice==='kick') {
    tone(music,155,t,.29,level,43);
    tone(music,1100,t,.045,level*.18,120);
  } else if (voice==='rim') {
    hiss(music,2250,t,.14,level*1.2);
    tone(music,395,t,.105,level,230,'triangle');
    tone(music,782,t,.075,level*.32,535);
  } else hiss(music,6900,t,.076,level,'highpass');
}

function lock(t,level) {
  tone(effects,139,t,.35,.42*level,44);
  hiss(effects,360,t,.28,.5*level,'lowpass');
  hiss(effects,2040,t,.14,.27*level);
  [257,393,631,1282].forEach((f,i)=>tone(effects,f,t+.004,.39-i*.047,.092*level/(1+i*.48),f*.96));
  tone(effects,630,t+.074,.115,.079*level,411,'triangle');
  hiss(effects,1300,t+.075,.12,.14*level);
}

function winch(t, duration) {
  for (const [frequency,level] of [[92,.054],[185,.029],[370,.013]]) {
    const osc=ctx.createOscillator();
    osc.type='triangle';
    osc.frequency.setValueAtTime(frequency,t);
    osc.frequency.exponentialRampToValueAtTime(frequency*1.6,t+duration*.3);
    osc.frequency.exponentialRampToValueAtTime(frequency*.8,t+duration);
    playNode(osc,effects,t,duration,level,.045,.78);
  }
  hiss(effects,850,t,duration,.09,'bandpass',.72);
  for(let i=0;i<duration*.82;i+=.085) hiss(effects,2950,t+i,.04,.039);
}

function chime(pitches,t,spacing,level) {
  pitches.forEach((pitch,i)=>{
    const time=t+i*spacing;
    const f=440*2**((pitch-69)/12);
    tone(effects,f,time,.38,level);
    tone(effects,f*2.01,time,.14,level*.22);
  });
}

function play(cue) {
  if(!ctx || !soundLevel || doc?.hidden) return;
  const t=ctx.currentTime+.005;
  switch(cue) {
    case 'splash':
      tone(effects,112,t,.41,.31,38);
      hiss(effects,650,t,.66,.68,'lowpass',.26);
      hiss(effects,3200,t+.07,.55,.33,'bandpass',.25);
      hiss(effects,1250,t+.33,.83,.22,'bandpass',.32);
      [.48,.54,.68,.84,.93].forEach((delay,i)=>{
        const hz=245+42*i;
        tone(effects,hz,t+delay,.072,.049,hz*1.65);
      });
      break;
    case 'lamp-break':
      tone(effects,470,t,.18,.14,184,'triangle');
      hiss(effects,4300,t,.16,.36,'highpass');
      [1691,2579,3413,2137].forEach((hz,i)=>{
        tone(effects,hz,t+.019*i,.16,.042,hz*.987);
      });
      hiss(effects,2400,t+.12,.07,.15);
      break;
    case 'pole-land':
      tone(effects,191,t,.36,.17,138,'triangle');
      tone(effects,772,t,.46,.077,765);
      hiss(effects,1750,t,.14,.27);
      tone(effects,744,t+.19,.23,.053,737);
      break;
    case 'container-hit':
      tone(effects,129,t,.28,.28,67);
      hiss(effects,1020,t,.13,.31);
      [226,372,591,923].forEach((hz,i)=>{
        tone(effects,hz,t+.003*i,.62-.07*i,.13/(i+1),hz*.976);
      });
      break;
    case 'container-land':
      tone(effects,88,t,.44,.31,39);
      hiss(effects,680,t,.29,.4,'lowpass');
      tone(effects,167,t+.016,.46,.12,142,'triangle');
      hiss(effects,1580,t+.054,.2,.17);
      tone(effects,362,t+.094,.21,.062,351);
      break;
    case 'rescue':
      chime([62,69],t,.14,.085);
      break;
    case 'horn':
      for (const [start,length] of [[0,.20],[.25,.38]]) {
        for(const [frequency,level] of [[311,.12],[392,.082]]) {
          tone(effects,frequency*.968,t+start,length,level,frequency,'triangle',.028,.72);
          tone(effects,frequency*2,t+start,length,.022,frequency*1.995,'sine',.02,.68);
        }
      }
      break;
    case 'door':
      tone(effects,143,t,.18,.21,54);
      hiss(effects,620,t,.13,.27,'lowpass');
      tone(effects,653,t+.046,.08,.08,360,'triangle');
      break;
    case 'bump':
      tone(effects,105,t,.23,.23,42);
      hiss(effects,560,t,.19,.24,'lowpass');
      break;
    case 'cash':
      chime([74,78,81,85],t,.095,.125);
      break;
    case 'step':
      tone(effects,125+Math.random()*20,t,.085,.075,65);
      hiss(effects,900+Math.random()*400,t+.018,.092,.095,'bandpass');
      break;
    case 'air':
      hiss(effects,2200,t,.46,.16,'bandpass',.22);
      hiss(effects,4100,t+.07,.32,.07,'highpass');
      break;
    case 'click':
      tone(effects,730,t,.069,.115,390,'triangle');
      hiss(effects,3100,t,.057,.12);
      break;
    case 'select':
      chime([69,76],t,.046,.115);
      break;
    case 'rotate':
      [0,.045,.087].forEach((d,i)=>{
        tone(effects,420+i*120,t+d,.082,.102,250+i*100,'triangle');
        hiss(effects,2400,t+d,.055,.106);
      });
      break;
    case 'place':
      tone(effects,185,t,.235,.31,74);
      tone(effects,425,t+.012,.14,.128,163,'triangle');
      hiss(effects,870,t,.14,.22,'lowpass');
      hiss(effects,2800,t+.04,.069,.12);
      break;
    case 'remove':
      tone(effects,245,t,.164,.15,520,'triangle');
      hiss(effects,1200,t,.117,.089);
      break;
    case 'port':
      [174.61,261.63,349.23].forEach((f,i)=>tone(effects,f*.982,t,.69,.085-i*.021,f,'triangle',.084,.41));
      hiss(effects,730,t,.95,.05,'lowpass',.57);
      break;
    case 'drop': winch(t,.46); break;
    case 'transfer':
      winch(t,.47);
      lock(t+.48,.42);
      winch(t+.52,.89);
      break;
    case 'land': lock(t,1); break;
    case 'perfect':
      lock(t,.89);
      chime([76,79,84],t+.056,.07,.142);
      break;
    case 'fail':
      tone(effects,254,t,.27,.134,184,'triangle');
      tone(effects,174,t+.095,.39,.141,108,'triangle');
      break;
    case 'clear':
      chime([60,64,67,72,76],t,.08,.15);
      break;
    case 'win':
      chime([67,72,76,79,76,79,84],t,.092,.15);
      chime([60,64,67],t+.55,.025,.093);
      hiss(effects,6600,t+.56,.52,.072,'highpass');
      break;
  }
}

function schedule() {
  clearTimeout(timer);
  timer=undefined;
  if(!ctx || ctx.state!=='running' || doc?.hidden || !musicLevel) return;
  const time=ctx.currentTime;
  if(nextBeat<time) nextBeat=time+.025;
  while(nextBeat<time+.19) {
    nextBeat+=beat(sceneName,step,nextBeat);
    step=(step+1)%128;
  }
  timer=setTimeout(schedule,65);
}

function sync() {
  if(!ctx) return;
  const t=ctx.currentTime;
  if(doc?.hidden || !soundLevel) motor(null);
  music.gain.setTargetAtTime(musicLevel,t,.022);
  effects.gain.setTargetAtTime(soundLevel,t,.01);
  if(doc?.hidden || (!musicLevel && !soundLevel)) {
    clearTimeout(timer);
    timer=undefined;
    ctx.suspend().catch(()=>{});
  } else if(ctx.state==='running') schedule();
  else ctx.resume().then(schedule).catch(()=>{});
}

function unlock() {
  if (doc?.hidden) return;
  if (ctx) {
    if(ctx.state!=='running' && (soundLevel || musicLevel)) sync();
    return;
  }
  const Audio=globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!Audio) return;
  try {
    ctx = new Audio();
    const master=ctx.createDynamicsCompressor();
    master.threshold.value=-12;
    master.ratio.value=4;
    master.knee.value=10;
    master.attack.value=.003;
    master.release.value=.15;
    master.connect(ctx.destination);
    effects=ctx.createGain(); music=ctx.createGain();
    music.gain.value=0;
    effects.gain.value=0;
    effects.connect(master); music.connect(master);
    noise=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);
    const data=noise.getChannelData(0);
    for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
    beat=ensemble(ctx,music,percussion);
    ctx.onstatechange=()=>{ if (ctx.state==='running' && timer===undefined) schedule(); };
    doc?.addEventListener('visibilitychange',sync);
    sync();
  } catch {
    ctx?.close().catch(()=>{});
    ctx=undefined;
  }
}

export const audio = {
  unlock, play, motor,
  setVolume(channel, percent) {
    const gain = percent / 100;
    if (channel === 'music') musicLevel = gain * .92;
    else if (channel === 'sound') soundLevel = gain * 1.2;
    sync();
  },
  scene(name) {
    if(sceneName===name) return;
    if(name!=='drive') motor(null);
    sceneName=name;
    step=0;
    if (ctx && musicLevel) schedule();
  },
};
