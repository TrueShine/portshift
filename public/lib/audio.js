// All sounds are synthesized locally. Frequencies are in hertz and times in seconds.
const cues = {
  click: [580], select: [392, 523], rotate: [466, 622], place: [196, 294],
  remove: [349, 262], fail: [165, 139], drop: [233, 165, 110],
  land: [98], perfect: [523, 659, 784], clear: [392, 494, 587, 784],
  win: [392, 494, 587, 784, 988], star: [784, 1047], port: [294, 392, 494],
};

const melodies = {
  menu: [0, null, 7, 9, null, 4, 2, null],
  pack: [4, null, 7, null, 2, 4, null, 0],
  crane: [0, 2, null, 7, 4, null, 2, null],
  result: [7, null, 9, 12, null, 7, 4, null],
};
const doc = globalThis.document;
let ctx, sfxBus, musicBus, wave;
let soundOn = true, musicOn = false, currentScene = 'menu';
let timer, beat = 0;

function tone(bus, hz, start, duration, level, type = 'sine', endHz = hz) {
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(hz, start);
  oscillator.frequency.exponentialRampToValueAtTime(endHz, start + duration);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(level, start + 0.009);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain).connect(bus);
  oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
  oscillator.start(start);
  oscillator.stop(start + duration + 0.01);
}

function softSurf(start) {
  const source = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  source.buffer = wave;
  filter.type = 'lowpass';
  filter.frequency.value = 680;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(0.035, start + 0.55);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.5);
  source.connect(filter).connect(gain).connect(musicBus);
  source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); };
  source.start(start);
}

function tick() {
  timer = undefined;
  if (!musicOn || doc?.hidden || ctx?.state !== 'running') return;
  const t = ctx.currentTime + 0.025;
  const root = [196, 146.83, 164.81, 174.61][Math.floor(beat / 8) % 4];
  const step = melodies[currentScene][beat % 8];
  if (step !== null) tone(musicBus, root * 2 * 2 ** (step / 12), t, 0.55, 0.045, 'triangle');
  if (beat % 4 === 0) tone(musicBus, root / 2, t, 1.1, 0.06);
  if (beat % 16 === 0) softSurf(t);
  beat++;
  timer = setTimeout(tick, currentScene === 'crane' ? 430 : 510);
}

function sync() {
  clearTimeout(timer);
  timer = undefined;
  if (!ctx) return;
  sfxBus.gain.value = soundOn ? 0.6 : 0;
  musicBus.gain.value = musicOn ? 0.7 : 0;
  if (doc?.hidden || (!musicOn && !soundOn)) {
    ctx.suspend().catch(() => {});
  } else if (ctx.state === 'running') {
    tick();
  } else {
    ctx.resume().catch(() => {});
  }
}

function unlock() {
  if (doc?.hidden) return;
  if (!ctx) {
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Audio) return;
    try {
      ctx = new Audio();
      sfxBus = ctx.createGain();
      musicBus = ctx.createGain();
      sfxBus.connect(ctx.destination);
      musicBus.connect(ctx.destination);
      wave = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 1.5), ctx.sampleRate);
      const data = wave.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      ctx.onstatechange = () => {
        if (ctx.state === 'running' && timer === undefined) tick();
      };
      doc?.addEventListener('visibilitychange', sync);
      sync();
    } catch { ctx = undefined; }
  } else if (ctx.state !== 'running') sync();
}

export const audio = {
  unlock,
  setSound(value) { soundOn = Boolean(value); sync(); },
  setMusic(value) { musicOn = Boolean(value); sync(); },
  scene(name) { if (Object.hasOwn(melodies, name)) currentScene = name; },
  play(name) {
    if (!ctx || !soundOn || doc?.hidden || !Object.hasOwn(cues, name)) return;
    const percussive = ['place', 'land', 'click', 'drop'].includes(name);
    const spacing = percussive ? 0.045 : 0.085;
    cues[name].forEach((hz, i) => {
      tone(sfxBus, hz, ctx.currentTime + i * spacing, percussive ? 0.11 : 0.19,
        name === 'land' ? 0.23 : 0.12, 'triangle', percussive ? hz * 0.58 : hz);
    });
  },
};
