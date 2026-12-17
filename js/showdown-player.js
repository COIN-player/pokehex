// Showdown 기술 연출(js/showdown-anims.js)을 우리 배틀 화면에서 재생하는 작은 재생기.
// jQuery 없이: 연출 스크립트가 쌓은 움직임을 시간표로 모았다가 한 번에 그린다.
// 좌표: Showdown 의 (x, y, z) → 내 쪽(z=0)은 화면의 내 포켓몬, 상대 쪽(z=200)은 상대 포켓몬에 맞춘다.
const ShowdownFx = (() => {
  const NEAR = [210, 245], FAR = [430, 135];   // Showdown 화면에서 두 포켓몬의 중심
  // 사용 조건이 달라 받지 않은 그림은 직접 그린 것으로 대신한다
  const svg = body => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${body}</svg>`);
  const rock = c => svg(`<path d="M14 72 L22 30 L52 12 L84 34 L90 70 L60 90 Z" fill="${c}" stroke="#4a3f2a" stroke-width="4"/><path d="M22 30 L50 48 L84 34 M50 48 L60 90" fill="none" stroke="#4a3f2a" stroke-width="2.5"/>`);
  const OWN = {
    'icicle.png': svg('<path d="M50 4 L68 40 L50 96 L32 40 Z" fill="#cdf3ff" stroke="#5bb5d6" stroke-width="4"/>'),
    'lightning.png': svg('<path d="M60 2 L22 56 L44 56 L34 98 L80 38 L56 38 Z" fill="#ffe45c" stroke="#d99a00" stroke-width="4"/>'),
    'rocks.png': rock('#a8926a'), 'rock1.png': rock('#9c8761'), 'rock2.png': rock('#b39d74'),
    'bone.png': svg('<path d="M24 66 L66 24 M24 66 l-8 -2 M24 66 l2 9 M66 24 l8 2 M66 24 l-2 -9" stroke="#f1ead8" stroke-width="15" stroke-linecap="round" fill="none"/>'),
  };
  // 배경 그림(jpg)은 받지 않았으므로 색으로 대신한다
  const BG = { 'bg-space': 'radial-gradient(#3b2f6b, #05040f)', 'weather-sunnyday': 'radial-gradient(#fff3b0, #ffb347)' };

  const EASE = {
    linear: x => x, swing: x => .5 - Math.cos(x * Math.PI) / 2,
    ballisticUp: x => -3 * x * x + 4 * x, ballisticDown: x => { const y = 1 - x; return 1 - (-3 * y * y + 4 * y); },
    quadUp: x => 1 - (1 - x) * (1 - x), quadDown: x => x * x,
  };

  // Showdown 위치(loc) → 가상 화면의 사각형 (원본 engine 의 pos 계산과 동일)
  function pos(loc, obj) {
    const l = { x: 0, y: 0, z: 0, scale: 1, opacity: 1, ...loc };
    const xs = l.xscale || l.xscale === 0 ? l.xscale : l.scale, ys = l.yscale || l.yscale === 0 ? l.yscale : l.scale;
    const s = Math.max(.1, 1.5 - .5 * (l.z / 200));
    const cx = 210 + 220 * (l.z / 200) + Math.floor(l.x * s), cy = 245 - 110 * (l.z / 200) - Math.floor(l.y * s);
    const w = obj.w * s * xs, h = obj.h * s * ys;
    const hoff = (obj.h - (obj.y || 0) * 2) * s * ys;
    return { left: cx - w / 2, top: cy - hoff / 2, width: w, height: h, opacity: l.opacity };
  }
  const easings = (from, to, z, tr) => {
    const e = { left: 'linear', top: 'linear', width: 'linear', height: 'linear', opacity: 'linear' };
    const all = n => { e.left = e.top = e.width = e.height = n; };
    if (tr === 'ballistic') e.top = to.top < from.top ? 'ballisticUp' : 'ballisticDown';
    else if (tr === 'ballisticUnder') e.top = to.top < from.top ? 'ballisticDown' : 'ballisticUp';
    else if (tr === 'ballistic2') e.top = to.top < from.top ? 'quadUp' : 'quadDown';
    else if (tr === 'ballistic2Back') e.top = z > 0 ? 'quadUp' : 'quadDown';
    else if (tr === 'ballistic2Under') e.top = to.top < from.top ? 'quadDown' : 'quadUp';
    else if (tr === 'swing') all('swing');
    else if (tr === 'accel') all('quadDown');
    else if (tr === 'decel') all('quadUp');
    return e;
  };

  // 움직임 시간표 하나 (jQuery 의 요소별 대기열과 같은 순서)
  const track = (init, at = 0) => ({ init, segs: [], t: at, last: init });
  const delay = (tr, ms) => { tr.t += ms; return tr; };
  const move = (tr, to, dur, ease) => { const target = { ...tr.last, ...to }; tr.segs.push({ t0: tr.t, t1: tr.t + dur, from: tr.last, to: target, ease }); tr.t += dur; tr.last = target; return tr; };
  function sample(tr, t) {
    let cur = tr.init;
    for (const s of tr.segs) {
      if (t < s.t0) break;
      if (t >= s.t1) { cur = s.to; continue; }
      const k = (t - s.t0) / (s.t1 - s.t0 || 1), out = {};
      for (const key in s.to) out[key] = s.from[key] + (s.to[key] - s.from[key]) * EASE[(s.ease && s.ease[key]) || 'linear'](k);
      return out;
    }
    return cur;
  }

  function makeScene(rec) {
    const scene = {
      timeOffset: 0, animating: true, acceleration: 1,
      battle: { mySide: { x: 0, y: 0, z: 0 } },
      wait(ms) { this.timeOffset += ms; },
      showEffect(effect, start, end, transition, after) {
        const sp = typeof effect === 'string' ? SHOWDOWN.effects[effect] : effect;
        if (!sp) return null;
        const tr = track({ left: 0, top: 0, width: 0, height: 0, opacity: 0 });
        rec.effects.push({ sp, tr });
        return this.animateEffect(tr, sp, start, end, transition, after);
      },
      animateEffect(tr, effect, start, end, transition, after) {
        const sp = typeof effect === 'string' ? SHOWDOWN.effects[effect] : effect;
        if (!tr || !sp) return tr;
        const s = { ...start }, e0 = { ...end };
        s.time = (s.time || 0) + this.timeOffset;
        e0.time = e0.time ? e0.time + this.timeOffset : s.time + 500;
        for (const k of ['scale', 'xscale', 'yscale']) if (!e0[k] && e0[k] !== 0 && s[k]) e0[k] = s[k];
        const e = { ...s, ...e0 };
        const from = pos(s, sp), to = pos(e, sp);
        if (s.time > tr.t) { tr.segs.push({ t0: tr.t, t1: tr.t, from: tr.last, to: { ...from, opacity: 0 } }); tr.last = { ...from, opacity: 0 }; tr.t = s.time; }
        move(tr, from, 1);
        move(tr, to, Math.max(1, e.time - s.time), easings(from, to, e.z || 0, transition));
        if (after === 'fade') move(tr, { opacity: 0 }, 100);
        if (after === 'explode') {
          for (const k of ['scale', 'xscale', 'yscale']) if (e[k]) e[k] *= 3;
          e.opacity = 0; move(tr, pos(e, sp), 200);
        }
        return tr;
      },
      backgroundEffect(bg, duration, opacity = 1, delayMs = 0) {
        const named = /url\(['"]?fx\/([\w-]+)\.jpg/.exec(bg);
        const tr = track({ opacity: 0 });
        delay(tr, delayMs + this.timeOffset); move(tr, { opacity }, 250); delay(tr, Math.max(0, duration - 250)); move(tr, { opacity: 0 }, 250);
        rec.bgs.push({ bg: named ? BG[named[1]] || '#0006' : bg, tr });
      },
    };
    // 화면 흔들기 (scene.$bg.animate(...).animate(...))
    const shake = track({ x: 0, y: 0 });
    rec.shake = shake;
    scene.$bg = {
      animate(p, d = 100) { move(shake, { x: p.left === undefined ? shake.last.x : parseFloat(p.left), y: p.top === undefined ? shake.last.y : parseFloat(p.top) + 0 }, typeof d === 'number' ? d : 100); return this; },
      delay(ms) { delay(shake, ms); return this; },
    };
    return scene;
  }

  // 포켓몬 대역: 연출 스크립트의 attacker / defender
  function makeMon(rec, scene, isFar, sprite) {
    const home = { x: 0, y: 0, z: isFar ? 200 : 0 };
    const dir = isFar ? 1 : -1;
    const tr = track(pos(home, sprite));
    const mon = {
      ...home, sp: sprite, scene, isFrontSprite: isFar, isMissedPokemon: false, isSubActive: false,
      anim(end, transition) {
        const e = { x: home.x, y: home.y, z: home.z, scale: 1, opacity: 1, time: 500, ...end };
        const to = pos(e, sprite);
        if (e.time === 0) { move(tr, to, 1); return this; }
        move(tr, to, e.time, easings(pos(home, sprite), to, e.z, transition));
        return this;
      },
      delay(ms) { delay(tr, ms); return this; },
      behindx(o) { return this.x + dir * o; },
      behindy(o) { return this.y - dir * o; },
      leftof(o) { return this.x + dir * o; },
      behind(o) { return this.z + dir * o; },
    };
    rec.mons.push({ mon, tr, home: pos(home, sprite) });
    return mon;
  }

  const idOf = moveId => String(moveId).replace(/[^a-z0-9]/g, '');
  const has = moveId => typeof SHOWDOWN !== 'undefined' && !!SHOWDOWN.moves[idOf(moveId)];

  // 연출 스크립트를 실행해 시간표를 만든다. 반환: { effects, bgs, mons, shake, duration }
  function record(moveId, { userFar = false, self = false, contact = false, status = false } = {}) {
    const rec = { effects: [], bgs: [], mons: [] };
    const entry = SHOWDOWN.moves[idOf(moveId)];
    const scene = makeScene(rec);
    const sprite = () => ({ url: '', w: 96, h: 96 });
    const attacker = makeMon(rec, scene, userFar, sprite());
    const defender = self ? attacker : makeMon(rec, scene, !userFar, sprite());
    entry.anim(scene, [attacker, defender]);
    const tracks = [...rec.effects.map(e => e.tr), ...rec.bgs.map(b => b.tr), ...rec.mons.map(m => m.tr), rec.shake];
    rec.duration = Math.min(4000, Math.max(300, ...tracks.map(t => t.t)));
    return rec;
  }

  // stage 위에 재생한다. anchors: { user: [x,y], target: [x,y], userEl, targetEl, userImg(src) }
  function play(stage, moveId, anchors, opts = {}) {
    if (!has(moveId)) return null;
    let rec;
    try { rec = record(moveId, opts); } catch (err) { console.warn('연출 실행 실패', moveId, err); return null; }
    if (!rec.effects.length && !rec.bgs.length && !rec.mons.some(m => m.tr.segs.length)) return null;

    const userFar = !!opts.userFar;
    const nearPt = userFar ? anchors.target : anchors.user, farPt = userFar ? anchors.user : anchors.target;
    const sx = (farPt[0] - nearPt[0]) / (FAR[0] - NEAR[0]), sy = (farPt[1] - nearPt[1]) / (FAR[1] - NEAR[1]);
    const s = Math.max(.45, Math.min(1.6, (Math.abs(sx) + Math.abs(sy)) / 2));   // 그림 크기 배율
    const map = r => {   // 가상 좌표의 사각형 → 화면 사각형
      const cx = nearPt[0] + (r.left + r.width / 2 - NEAR[0]) * sx, cy = nearPt[1] + (r.top + r.height / 2 - NEAR[1]) * sy;
      return { left: cx - r.width * s / 2, top: cy - r.height * s / 2, width: r.width * s, height: r.height * s };
    };
    const add = (tag, cls) => { const el = document.createElement(tag); el.className = cls; stage.appendChild(el); return el; };
    const bgs = rec.bgs.map(b => { const el = add('div', 'sd-bg'); el.style.background = b.bg; return { el, tr: b.tr }; });
    const effects = rec.effects.map(({ sp, tr }) => {
      let el;
      if (sp.rawHTML) el = add('div', 'sd-fx sd-shield');
      else {
        el = add('img', 'sd-fx'); el.alt = '';
        el.onerror = () => { el.style.display = 'none'; };
        el.src = sp.url ? OWN[sp.url] || 'fx/' + sp.url : anchors.userImg;   // 빈 url = 사용자의 분신(잔상)
        if (!sp.url && !userFar) el.style.scale = '-1 1';
      }
      return { el, tr };
    });
    const bodies = [anchors.userEl, opts.self ? null : anchors.targetEl];

    function render(t) {
      for (const { el, tr } of bgs) el.style.opacity = sample(tr, t).opacity;
      for (const { el, tr } of effects) {
        const v = sample(tr, t);
        if (!(v.opacity > 0) || !(v.width > 0)) { el.style.opacity = 0; continue; }
        const r = map(v);
        el.style.cssText += `;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;opacity:${Math.min(1, v.opacity)}`;
      }
      rec.mons.forEach(({ tr, home }, i) => {
        const el = bodies[i]; if (!el || !tr.segs.length) return;
        const v = sample(tr, t);
        const dx = (v.left + v.width / 2 - home.left - home.width / 2) * sx, dy = (v.top + v.height / 2 - home.top - home.height / 2) * sy;
        el.style.transform = `translate(${dx}px, ${dy}px) scale(${v.width / home.width}, ${v.height / home.height})`;
        el.style.opacity = Math.min(1, v.opacity);
      });
      const sh = sample(rec.shake, t);
      stage.style.translate = `${sh.x || 0}px ${sh.y || 0}px`;
    }
    function cleanup() {
      [...bgs, ...effects].forEach(o => o.el.remove());
      bodies.forEach(el => { if (el) { el.style.transform = ''; el.style.opacity = ''; } });
      stage.style.translate = '';
    }
    return { duration: rec.duration, render, cleanup };
  }

  return { has, play, record };
})();
