// "Blue Berth" — original eight-bar themes. Each pair is an eighth-note
// position and a MIDI pitch. The second pass answers with a lighter arrangement.
const phrases = {
  menu: [
    [[0,76],[1,79],[3,81],[6,79]],
    [[0,76],[2,72],[3,74],[5,76]],
    [[1,72],[3,76],[4,74],[6,72]],
    [[0,69],[3,67],[6,69],[7,72]],
    [[0,74],[2,77],[3,81],[6,79]],
    [[0,76],[3,72],[5,76],[7,81]],
    [[0,79],[2,76],[4,74],[5,72]],
    [[0,71],[2,74],[4,67],[7,74]]
  ],
  drive: [
    [[1,73],[4,76],[6,78]], [[0,76],[3,71],[6,68]],
    [[1,66],[3,69],[6,73]], [[0,71],[4,68]],
    [[0,76],[3,78],[5,80]], [[1,76],[4,73],[7,69]],
    [[0,66],[2,69],[4,73],[7,71]], [[1,68],[4,66],[6,68]],
  ],
  pack: [
    [[1,72],[3,69],[6,67]],
    [[0,64],[4,67],[7,71]],
    [[1,72],[4,76],[6,72]],
    [[0,69],[4,64]],
    [[1,65],[3,69],[6,72]],
    [[0,76],[3,72],[6,67]],
    [[1,76],[3,74],[5,72]],
    [[0,67],[4,71],[6,74]]
  ],
  crane: [
    [[0,69],[2,72],[3,76],[5,79],[6,76]],
    [[0,74],[3,71],[4,67],[6,64]],
    [[0,69],[1,72],[3,76],[5,72],[7,69]],
    [[0,67],[3,64],[6,67],[7,69]],
    [[0,72],[2,77],[3,81],[5,77],[7,72]],
    [[0,71],[1,72],[3,76],[6,79]],
    [[1,81],[2,79],[4,76],[6,72]],
    [[0,74],[2,71],[3,67],[6,74],[7,72]]
  ],
  yard: [
    [[0,72],[3,69],[4,72],[6,76]],
    [[1,71],[3,67],[5,64]],
    [[0,69],[3,72],[5,76],[6,79]],
    [[1,76],[4,72],[6,69]],
    [[0,65],[2,69],[3,72],[5,77]],
    [[1,76],[4,71],[7,74]],
    [[0,72],[2,76],[5,67],[6,64]],
    [[0,62],[3,67],[5,71],[7,74]]
  ],
};
const progression = [
  [41,53,57,60,64],[40,52,55,59,62],[38,53,57,60,64],[33,52,55,60,64],
  [38,50,53,57,60],[40,52,55,59,62],[41,53,57,60,64],[43,53,55,59,62]
];
const coast = [
  [45,57,61,64,68],[44,56,59,64,68],[42,54,57,61,64],[40,56,59,62,66],
  [45,57,61,64,68],[49,56,59,61,64],[42,54,57,61,64],[40,56,59,62,66]
];
const tempo = {drive:100,menu:102,pack:90,crane:118,yard:106,result:96};
const hz = pitch => 440*2**((pitch-69)/12);

export function ensemble(ctx, output, drum) {
  const waves = {};
  for (const [id, harmonics] of Object.entries({
    keys:[0,1,.29,.13,.055,.045,.023],
    bass:[0,1,.61,.28,.13,.075,.045,.03,.02],
    bell:[0,1,.15,.019,.105,.016,.01,.035],
    reed:[0,1,.31,.26,.08,.045,.02,.017],
  })) {
    waves[id]=ctx.createPeriodicWave(new Float32Array(harmonics.length),new Float32Array(harmonics));
  }
  const delay = ctx.createDelay(1);
  const feedback = ctx.createGain();
  delay.delayTime.value=.32;
  feedback.gain.value=.17;
  delay.connect(feedback).connect(delay);
  feedback.connect(output);

  function note(kind,pitch,t,length,volume,pan=0) {
    const voice=ctx.createOscillator(), amp=ctx.createGain(), position=ctx.createStereoPanner();
    voice.setPeriodicWave(waves[kind]);
    voice.frequency.value=hz(pitch);
    position.pan.value=pan;
    const end = t+length;
    amp.gain.setValueAtTime(.0001,t);
    amp.gain.exponentialRampToValueAtTime(volume,t+.009);
    amp.gain.exponentialRampToValueAtTime(volume*.45,t+length*.28);
    amp.gain.exponentialRampToValueAtTime(.0001,end);
    voice.connect(amp).connect(position).connect(output);
    if (kind==='bell' || kind==='reed') position.connect(delay);
    voice.onended=()=>{voice.disconnect();amp.disconnect();position.disconnect();};
    voice.start(t);
    voice.stop(end+.02);
  }

  function beat(scene,step,t) {
    const speed=30/tempo[scene];
    const bar=Math.floor(step/8)%8, slot=step%8;
    const variation=step%128>=64;
    const harmony = scene==='drive' ? coast : progression;
    const [bass,...chord]=harmony[bar];
    const chill=scene==='pack'||scene==='result';
    const bright=scene==='crane';
    const swing=t+(slot%2===1 ? speed*(bright ? .03 : .10) : 0);
    const phrase=phrases[scene] || phrases.menu;
    if (slot===0 || slot===(chill?5:3) || (!chill && slot===6)) {
      const duration=slot===0 ? speed*6 : speed*3;
      chord.forEach((p,i) => note('keys',p,swing+i*.009,duration,slot===0 ? .065 : .04,-.35+i*.11));
    }
    if (slot===0 || slot===4 || (slot===7 && (bright || bar%2))) {
      const root = slot===7 ? harmony[(bar+1)%8][0]+7 : bass + (slot===4 && !chill ? 7 : 0);
      note('bass',root,swing,speed*(slot===7?1.2:3.7),.175);
    }
    if (scene==='drive' && (slot===1 || slot===5)) {
      note('keys',chord[1]+12,swing,speed*.85,.065,.38);
      note('keys',chord[3]+12,swing+.012,speed*.9,.045,.30);
    }
    const lead = phrase[bar].find(([at])=>at===slot);
    if (lead && !(variation && (bar===1||bar===3||bar===6))) {
      const kind = bright || (scene==='yard' && !variation) ? 'reed' : 'bell';
      note(kind,lead[1],swing,speed*(chill ? 5 : 3.35),kind==='reed' ? .105 : .117,.16);
      if (slot===0 && bar%2===0) note('bell',lead[1]-12,swing,speed*3,.055,-.16);
    } else if (variation && slot%2===1) {
      note('keys',chord[(bar+slot)%4]+12,swing,speed*2.2,.078,-.26);
    }
    if (scene!=='result') {
      if (slot===0 || (!chill && slot===4) || (bright && slot===7)) drum('kick',swing,.145);
      if (slot===2 || slot===6) drum('rim',swing,chill ? .048 : .083);
      if (!chill || slot%2) drum('hat',swing,slot%2 ? .037 : .019);
      if (bright && slot%2===0) drum('hat',swing+speed*.5,.017);
    }
    return speed;
  }
  return beat;
}
