// 효과음: 음원 파일 없이 WebAudio로 직접 합성한다 (자체 제작음, 오프라인 동작).
// Sfx.play(이름) / Sfx.render(이름) 은 테스트용(소리를 버퍼로 그려 본다).
const Sfx = (() => {
  let ctx = null, master = null, noiseBuf = null;

  const makeNoise = c => {
    const b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  };
  // 음 하나: f(Hz) → to 로 미끄러짐, at 초 뒤 시작, dur 초 동안
  function tone(k, { f, to, at = 0, dur = .15, type = 'square', v = .2, a = .006 }) {
    const c = k.c, t = k.t + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g); g.connect(k.out); o.start(t); o.stop(t + dur + .02);
  }
  // 잡음: 바람·폭발·풀숲 같은 소리
  function noise(k, { at = 0, dur = .2, v = .2, f = 1200, to, q = 1, type = 'bandpass', a = .006 }) {
    const c = k.c, t = k.t + at, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = k.noise; s.loop = true;
    fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t);
    if (to) fl.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(k.out); s.start(t); s.stop(t + dur + .02);
  }
  const seq = (k, notes, step, o = {}) => notes.forEach((f, i) => f && tone(k, { f, at: i * step, dur: step * 1.6, ...o }));
  const times = (n, fn) => { for (let i = 0; i < n; i++) fn(i); };
  const rr = (a, b) => a + Math.random() * (b - a);

  // 이름 → [분류, 소리]
  const S = {
    click: ['ui', k => tone(k, { f: 660, to: 880, dur: .05, type: 'triangle', v: .12 })],
    turn: ['ui', k => seq(k, [523, 784], .08, { type: 'triangle', v: .16 })],
    move: ['ui', k => times(3, i => noise(k, { at: i * .09, dur: .05, f: 500, type: 'lowpass', v: .25 }))],
    victory: ['ui', k => seq(k, [523, 659, 784, 659, 784, 1047], .13, { v: .14 })],

    dice: ['dice', k => times(9, i => noise(k, { at: i * .075 + rr(0, .02), dur: .035, f: rr(1800, 3600), q: 4, v: .35 }))],
    land: ['dice', k => { tone(k, { f: 220, to: 110, dur: .12, type: 'triangle', v: .35 }); noise(k, { dur: .05, f: 2500, v: .2 }); }],
    check: ['dice', k => tone(k, { f: 1200, dur: .06, type: 'triangle', v: .1 })],

    cast_fire: ['skill', k => { noise(k, { dur: .6, f: 400, to: 2600, v: .4, q: .7 }); times(8, i => noise(k, { at: rr(0, .5), dur: .03, f: rr(2000, 5000), v: .2, q: 6 })); }],
    cast_water: ['skill', k => { noise(k, { dur: .55, f: 1800, to: 300, v: .35, type: 'lowpass' }); times(7, i => tone(k, { at: i * .07, f: rr(300, 500), to: rr(800, 1200), dur: .07, type: 'sine', v: .2 })); }],
    cast_electric: ['skill', k => { times(10, i => tone(k, { at: i * .045, f: rr(600, 2400), to: rr(100, 500), dur: .05, type: 'sawtooth', v: .16 })); noise(k, { dur: .45, f: 5000, v: .18, type: 'highpass' }); }],
    cast_grass: ['skill', k => { noise(k, { dur: .45, f: 3000, to: 900, v: .25, q: 2 }); seq(k, [392, 494, 587, 740], .07, { type: 'triangle', v: .13 }); }],
    cast_ice: ['skill', k => { times(8, i => tone(k, { at: i * .055, f: rr(1500, 3200), dur: .18, type: 'sine', v: .12 })); noise(k, { dur: .5, f: 6000, v: .1, type: 'highpass' }); }],
    cast_psychic: ['skill', k => { [440, 446, 660].forEach(f => tone(k, { f, to: f * 1.9, dur: .6, type: 'sine', v: .15, a: .12 })); }],
    cast_ghost: ['skill', k => { tone(k, { f: 300, to: 90, dur: .7, type: 'sawtooth', v: .14, a: .1 }); tone(k, { f: 307, to: 96, dur: .7, type: 'sine', v: .2, a: .1 }); }],
    cast_hit: ['skill', k => { noise(k, { dur: .22, f: 900, to: 3000, v: .35, q: 1.5 }); tone(k, { at: .12, f: 160, to: 70, dur: .12, type: 'square', v: .15 }); }],
    cast_earth: ['skill', k => { noise(k, { dur: .6, f: 260, to: 80, v: .6, type: 'lowpass' }); tone(k, { f: 90, to: 45, dur: .5, type: 'sine', v: .4 }); }],
    cast_wind: ['skill', k => noise(k, { dur: .6, f: 500, to: 2200, v: .35, q: 3, a: .2 })],
    cast_dragon: ['skill', k => { tone(k, { f: 110, to: 330, dur: .6, type: 'sawtooth', v: .18, a: .08 }); noise(k, { dur: .6, f: 300, to: 1500, v: .25 }); }],
    cast_metal: ['skill', k => [880, 1320, 1975].forEach((f, i) => tone(k, { at: i * .02, f, dur: .4, type: 'triangle', v: .14 }))],
    cast_fairy: ['skill', k => seq(k, [1047, 1319, 1568, 2093, 1760], .06, { type: 'sine', v: .13 })],
    dash: ['skill', k => noise(k, { dur: .25, f: 600, to: 3500, v: .35, q: 2 })],
    hit: ['skill', k => { noise(k, { dur: .12, f: 1500, v: .45, q: .8 }); tone(k, { f: 180, to: 60, dur: .15, type: 'square', v: .18 }); }],
    crit: ['skill', k => { noise(k, { dur: .2, f: 2500, v: .5 }); tone(k, { f: 300, to: 50, dur: .25, type: 'sawtooth', v: .25 }); tone(k, { at: .05, f: 1400, to: 700, dur: .15, v: .12 }); }],
    weak: ['skill', k => tone(k, { f: 140, to: 90, dur: .1, type: 'triangle', v: .3 })],
    miss: ['skill', k => noise(k, { dur: .2, f: 2500, to: 700, v: .2, q: 3 })],
    heal: ['skill', k => seq(k, [523, 659, 784, 1047], .09, { type: 'sine', v: .18 })],
    statUp: ['skill', k => seq(k, [330, 440, 554, 659], .055, { type: 'triangle', v: .15 })],
    statDown: ['skill', k => seq(k, [659, 554, 440, 330], .055, { type: 'triangle', v: .15 })],
    status: ['skill', k => { tone(k, { f: 250, to: 180, dur: .18, type: 'sawtooth', v: .14 }); tone(k, { at: .16, f: 200, to: 140, dur: .22, type: 'sawtooth', v: .14 }); }],
    faint: ['skill', k => tone(k, { f: 500, to: 60, dur: .7, type: 'square', v: .18 })],

    explore: ['explore', k => seq(k, [392, 523, 659], .11, { type: 'triangle', v: .16 })],
    rustle: ['explore', k => times(6, i => noise(k, { at: i * .13 + rr(0, .04), dur: .11, f: rr(2500, 6000), v: .22, q: 1.2 }))],
    found: ['explore', k => { seq(k, [659, 784, 988, 1319], .08, { v: .12 }); noise(k, { dur: .15, f: 3000, v: .15 }); }],
    fail: ['explore', k => seq(k, [330, 294, 247], .16, { type: 'triangle', v: .18 })],
    item: ['explore', k => seq(k, [784, 1047, 1568], .08, { type: 'triangle', v: .16 })],
    ally: ['explore', k => seq(k, [523, 523, 784, 659, 1047], .11, { v: .13 })],
    event: ['explore', k => [392, 466, 622].forEach((f, i) => tone(k, { at: i * .09, f, dur: .45, type: 'triangle', v: .14 }))],

    evoStart: ['evolve', k => { times(16, i => tone(k, { at: i * (.22 - i * .009), f: 330 * Math.pow(2, i / 12), dur: .2, type: 'triangle', v: .14 })); tone(k, { f: 110, to: 440, dur: 2.6, type: 'sine', v: .2, a: 1 }); }],
    evoFlash: ['evolve', k => { noise(k, { dur: .8, f: 800, to: 7000, v: .35, q: .6 }); tone(k, { f: 200, to: 1600, dur: .5, type: 'sine', v: .2 }); }],
    evoDone: ['evolve', k => { seq(k, [587, 740, 880, 1175], .12, { v: .12 }); [587, 740, 880, 1175].forEach(f => tone(k, { at: .5, f, dur: .9, type: 'triangle', v: .1 })); }],
  };
  const TYPE_CAST = {
    fire: 'fire', water: 'water', electric: 'electric', grass: 'grass', bug: 'grass', ice: 'ice', psychic: 'psychic', ghost: 'ghost', dark: 'ghost',
    poison: 'ghost', normal: 'hit', fighting: 'hit', ground: 'earth', rock: 'earth', flying: 'wind', dragon: 'dragon', steel: 'metal', fairy: 'fairy',
  };

  const cfg = key => (typeof Settings !== 'undefined' ? Settings.get('sound.' + key) : true);
  function ensure() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    if (!ctx) {
      ctx = new AC(); master = ctx.createGain(); master.connect(ctx.destination); noiseBuf = makeNoise(ctx);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return true;
  }
  function play(name) {
    const s = S[name];
    if (typeof simSpeed === 'function' && simSpeed() >= 1000) return;   // 최고속 시뮬레이션은 소리 생략
    if (!s || !cfg('on') || !cfg(s[0]) || !ctx || !ensure()) return;   // ctx 는 첫 터치/클릭에서 만들어진다
    master.gain.value = cfg('volume') / 100;
    s[1]({ c: ctx, t: ctx.currentTime + .01, out: master, noise: noiseBuf });
  }
  // 포켓몬 울음소리: sounds/cries/<도감번호>.mp3|m4a|ogg (PokeAPI/cries 게임 음원. 같은 번호의 mp3/m4a를 넣으면 그 파일이 우선)
  // 읽지 못하면(파일 없음, ogg 미지원 기기 등) 조용히 넘어가고 합성음만 난다.
  const cries = new Map();   // dex → Promise<AudioBuffer|null>
  function loadCry(dex) {
    if (!cries.has(dex)) cries.set(dex, (async () => {
      for (const ext of ['mp3', 'm4a', 'ogg']) {
        try {
          const r = await fetch(`sounds/cries/${dex}.${ext}`);
          if (r.ok) return await ctx.decodeAudioData(await r.arrayBuffer());
        } catch (_) {}
      }
      return null;
    })());
    return cries.get(dex);
  }
  async function cry(dex, delay = 0) {
    if (typeof simSpeed === 'function' && simSpeed() >= 1000) return false;
    if (typeof isMega === 'function' && isMega(dex)) dex = DEX[dex].megaBase;
    if (!cfg('on') || !cfg('cry') || !ctx || !ensure()) return false;
    const at = ctx.currentTime + delay, buf = await loadCry(dex);
    if (!buf) return false;
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = buf; g.gain.value = cfg('volume') / 100 * 0.6;   // 원음이 커서 줄인다
    s.connect(g); g.connect(ctx.destination); s.start(Math.max(at, ctx.currentTime));
    return true;
  }
  // 브라우저(특히 iOS)는 사용자가 한 번 누른 뒤에만 소리를 낼 수 있다
  ['pointerdown', 'keydown', 'touchend'].forEach(n => document.addEventListener(n, ensure, { capture: true, passive: true }));

  async function render(name) {
    const c = new OfflineAudioContext(1, 44100 * 3.5, 44100);
    S[name][1]({ c, t: 0, out: c.destination, noise: makeNoise(c) });
    const d = (await c.startRendering()).getChannelData(0);
    let peak = 0; for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
    return peak;
  }
  return { play, cry, render, cast: type => play('cast_' + (TYPE_CAST[type] || 'hit')), names: () => Object.keys(S) };
})();
