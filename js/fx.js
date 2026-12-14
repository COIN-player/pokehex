// 기술 이펙트: 속성별 색·이모지·움직임으로 날아가고 터지는 연출 (SVG 레이어 #gFloat + 상단 배너)
const Fx = (() => {
  const NS = 'http://www.w3.org/2000/svg';
  const fx = { enabled: true, ts: 1 };   // ts: 시간 배율 (테스트용 슬로모션)
  const later = (f, ms) => setTimeout(f, ms * fx.ts);
  const wait = ms => new Promise(r => later(r, ms));
  const rr = (a, b) => a + Math.random() * (b - a);
  const layer = () => document.getElementById('gFloat');

  // mode: burst(사방으로 튐) rise(위로) fall(위에서 아래로) spin(회전하며) swirl(소용돌이) implode(모여듦)
  const STYLE = {
    normal:   { e: ['⭐', '💥', '✦'], mode: 'burst', n: 12 },
    fire:     { e: ['🔥', '🔥', '✨'], mode: 'rise', n: 14 },
    water:    { e: ['💧', '💦', '🫧'], mode: 'fall', n: 14 },
    electric: { e: ['⚡', '✦'], mode: 'burst', n: 10, bolt: true },
    grass:    { e: ['🍃', '🌿', '🍀'], mode: 'spin', n: 12 },
    ice:      { e: ['❄️', '✦', '🧊'], mode: 'fall', n: 12 },
    fighting: { e: ['💥', '👊', '✦'], mode: 'burst', n: 10 },
    poison:   { e: ['☠️', '🫧', '🟣'], mode: 'rise', n: 12 },
    ground:   { e: ['🪨', '🟫', '💨'], mode: 'burst', n: 12 },
    flying:   { e: ['💨', '🪶', '🌪️'], mode: 'swirl', n: 12 },
    psychic:  { e: ['🌀', '✨', '🔮'], mode: 'swirl', n: 12 },
    bug:      { e: ['🐛', '🦟', '✦'], mode: 'burst', n: 10 },
    rock:     { e: ['🪨', '🪨', '💥'], mode: 'fall', n: 10 },
    ghost:    { e: ['👻', '💀', '🌫️'], mode: 'rise', n: 10 },
    dragon:   { e: ['🐉', '🔥', '✨'], mode: 'swirl', n: 12 },
    dark:     { e: ['🌑', '✦', '💢'], mode: 'implode', n: 12 },
    steel:    { e: ['✦', '⚙️', '💥'], mode: 'burst', n: 10, slash: true },
    fairy:    { e: ['✨', '💖', '🌸'], mode: 'rise', n: 14 },
  };
  const col = t => TYPE_COLOR[t] || '#fff';
  // 타일 중심(유닛 가슴 높이)
  const pos = t => { const [x, y] = hexCenter(t); return [x, y - t.h * HSTEP - 14]; };

  function mk(tag, attrs, parent) {
    const el = document.createElementNS(NS, tag);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    el.style.transformBox = 'fill-box'; el.style.transformOrigin = 'center';
    (parent || layer()).appendChild(el);
    return el;
  }
  function anim(el, frames, opt) {
    const o = Object.assign({ fill: 'forwards', easing: 'ease-out' }, opt); o.duration *= fx.ts;
    const a = el.animate(frames, o);
    a.onfinish = () => el.remove();
    return a;
  }

  function ring(x, y, color, r1 = 52, ms = 520, w = 5) {
    const c = mk('circle', { cx: x, cy: y, r: 6, fill: 'none', stroke: color, 'stroke-width': w });
    c.style.filter = `drop-shadow(0 0 8px ${color})`;
    anim(c, [{ r: 6, opacity: 1, strokeWidth: w }, { r: r1, opacity: 0, strokeWidth: 1 }], { duration: ms });
  }
  function glow(x, y, color, r = 30, ms = 420) {
    const c = mk('circle', { cx: x, cy: y, r, fill: color });
    c.style.filter = `blur(6px)`;
    anim(c, [{ opacity: .9, transform: 'scale(.4)' }, { opacity: 0, transform: 'scale(1.7)' }], { duration: ms });
  }

  // 입자 한 번 터뜨리기
  function burst(x, y, type, scale = 1) {
    const st = STYLE[type] || STYLE.normal, color = col(type);
    ring(x, y, color, 46 * scale);
    glow(x, y, color, 24 * scale);
    const n = Math.round(st.n * scale);
    for (let i = 0; i < n; i++) {
      const t = mk('text', { x, y, 'text-anchor': 'middle', 'font-size': rr(14, 26) * (0.8 + scale * .3) });
      t.textContent = st.e[i % st.e.length];
      t.style.pointerEvents = 'none';
      const a = rr(0, Math.PI * 2), d = rr(26, 62) * scale, dur = rr(550, 950);
      let frames;
      const ox = `${x}px ${y}px`;
      if (st.mode === 'rise') frames = [{ transform: `translate(${rr(-14, 14)}px, 8px) scale(.5)`, opacity: 0 }, { opacity: 1, offset: .25 }, { transform: `translate(${rr(-26, 26)}px, ${-rr(34, 70)}px) scale(1.15)`, opacity: 0 }];
      else if (st.mode === 'fall') frames = [{ transform: `translate(${rr(-30, 30)}px, -56px) scale(.8)`, opacity: 0 }, { opacity: 1, offset: .3 }, { transform: `translate(${rr(-34, 34)}px, ${rr(4, 22)}px) scale(1)`, opacity: 0 }];
      else if (st.mode === 'spin') frames = [{ transform: 'translate(0,0) rotate(0) scale(.4)', opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d - 10}px) rotate(${rr(220, 520)}deg) scale(1.1)`, opacity: 0 }];
      else if (st.mode === 'swirl') {
        const f = []; for (let k = 0; k <= 6; k++) { const aa = a + k * .9, rad = d * (k / 6) * 1.1; f.push({ transform: `translate(${Math.cos(aa) * rad}px, ${Math.sin(aa) * rad * .7}px) scale(${.6 + k * .1})`, opacity: k === 6 ? 0 : 1 }); }
        frames = f;
      } else if (st.mode === 'implode') frames = [{ transform: `translate(${Math.cos(a) * d * 1.4}px, ${Math.sin(a) * d * 1.4}px) scale(1.2)`, opacity: 0 }, { opacity: 1, offset: .3 }, { transform: 'translate(0,0) scale(.3)', opacity: 0 }];
      else frames = [{ transform: 'translate(0,0) scale(.3)', opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d}px) scale(1.15)`, opacity: 0 }];
      anim(t, frames, { duration: dur, easing: 'cubic-bezier(.2,.8,.3,1)' });
    }
  }

  // 번개: 지그재그 선을 깜빡이며 그린다
  function bolt(x0, y0, x1, y1, color) {
    const n = 7, pts = [];
    for (let i = 0; i <= n; i++) {
      const k = i / n, nx = -(y1 - y0), ny = (x1 - x0), len = Math.hypot(nx, ny) || 1, j = i === 0 || i === n ? 0 : rr(-14, 14);
      pts.push([x0 + (x1 - x0) * k + nx / len * j, y0 + (y1 - y0) * k + ny / len * j]);
    }
    for (let f = 0; f < 3; f++) {
      later(() => {
        const p = mk('polyline', { points: pts.map(q => (q[0] + rr(-4, 4)).toFixed(1) + ',' + (q[1] + rr(-4, 4)).toFixed(1)).join(' '), fill: 'none', stroke: f % 2 ? '#fff' : color, 'stroke-width': f % 2 ? 3 : 6, 'stroke-linejoin': 'round' });
        p.style.filter = `drop-shadow(0 0 7px ${color})`;
        anim(p, [{ opacity: 1 }, { opacity: 0 }], { duration: 160 });
      }, f * 90);
    }
  }

  // 구슬이 날아간다 (꼬리 잔상 포함)
  function orb(x0, y0, x1, y1, type, ms) {
    const color = col(type), st = STYLE[type] || STYLE.normal;
    const g = mk('g', {});
    const c = mk('circle', { cx: 0, cy: 0, r: 11, fill: color, stroke: '#fff', 'stroke-width': 2.5 }, g);
    mk('circle', { cx: 0, cy: 0, r: 5, fill: '#fff', opacity: .85 }, g);
    g.style.filter = `drop-shadow(0 0 10px ${color}) drop-shadow(0 0 4px #fff)`;
    const ang = Math.atan2(y1 - y0, x1 - x0) * 180 / Math.PI;
    const a = g.animate([{ transform: `translate(${x0}px, ${y0}px) scale(.5)` }, { transform: `translate(${x1}px, ${y1}px) scale(1.15)` }], { duration: ms * fx.ts, easing: 'cubic-bezier(.4,0,.8,.6)', fill: 'forwards' });
    a.onfinish = () => g.remove();
    const steps = Math.max(4, Math.round(ms / 45));
    for (let i = 1; i <= steps; i++) {
      later(() => {
        const k = Math.min(1, (i / steps) ** 1.4), px = x0 + (x1 - x0) * k, py = y0 + (y1 - y0) * k;
        if (st.mode === 'rise' || st.mode === 'fall' || st.mode === 'swirl' || st.mode === 'spin') {
          const t = mk('text', { x: px, y: py, 'text-anchor': 'middle', 'font-size': 16 });
          t.textContent = st.e[i % st.e.length];
          anim(t, [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: `translateY(${rr(-14, 14)}px) scale(.4)` }], { duration: 380 });
        } else {
          const d = mk('circle', { cx: px, cy: py, r: 8, fill: color });
          d.style.filter = `blur(1px)`;
          anim(d, [{ opacity: .75, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(.2)' }], { duration: 360 });
        }
      }, (ms / steps) * i * .85);
    }
  }

  // 근접 베기/타격: 대상 위에 굵은 호 세 줄
  function slash(x, y, color) {
    for (let i = 0; i < 3; i++) {
      later(() => {
        const a = rr(-50, 50), l = 34;
        const p = mk('path', { d: `M ${x - l} ${y + l * .5} Q ${x} ${y - l * .2} ${x + l} ${y - l * .6}`, fill: 'none', stroke: i === 1 ? '#fff' : color, 'stroke-width': 6 - i, 'stroke-linecap': 'round', transform: `rotate(${a} ${x} ${y})` });
        p.style.filter = `drop-shadow(0 0 6px ${color})`;
        anim(p, [{ opacity: 1, strokeDasharray: '0 120' }, { opacity: 1, strokeDasharray: '120 0', offset: .4 }, { opacity: 0, strokeDasharray: '120 0' }], { duration: 300 });
      }, i * 70);
    }
  }

  function banner(text, type) {
    const el = document.getElementById('mvBanner');
    if (!el) return;
    el.textContent = text;
    el.style.setProperty('--c', col(type));
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  }
  function shake(power = 1) {
    const w = document.querySelector('.boardwrap');
    if (!w) return;
    w.style.setProperty('--sk', (5 * power) + 'px');
    w.classList.remove('shake'); void w.offsetWidth; w.classList.add('shake');
    later(() => w.classList.remove('shake'), 380);
  }

  // 기술 한 번 연출. targets: 맞는 유닛들, tiles: 범위 타일
  // 돌진: 출발 칸에서 도착 칸까지 속도선
  fx.dash = async function (from, to) {
    if (!fx.enabled || !layer() || !from || !to) return;
    const [x1, y1] = pos(from), [x2, y2] = pos(to);
    for (let i = -1; i <= 1; i++) {
      const l = mk('line', { x1, y1: y1 + i * 7, x2, y2: y2 + i * 7, stroke: i ? '#ffffffaa' : '#fff', 'stroke-width': i ? 3 : 5, 'stroke-linecap': 'round' }, layer());
      anim(l, [{ opacity: .9 }, { opacity: 0 }], { duration: 320 });
      later(() => l.remove(), 340);
    }
    await wait(260);
  };

  fx.cast = async function (user, mv, tiles, targets, opts = {}) {
    if (!fx.enabled || !layer()) return;
    const type = mv.type, color = col(type), st = STYLE[type] || STYLE.normal;
    const me = G.board.tiles.get(key(user.q, user.r)), [ux, uy] = pos(me);
    banner(`${(STYLE[type] || STYLE.normal).e[0]} ${user.ko}의 ${mv.ko}!`, type);
    // 1) 기 모으기
    ring(ux, uy, color, 40, 380, 4); glow(ux, uy, color, 22, 380);
    await wait(260);
    const dmg = mv.cls !== 'status';
    let travel = 0;
    if (mv.shape === 'self') {
      for (let i = 0; i < 8; i++) { const t = mk('text', { x: ux + rr(-22, 22), y: uy + 8, 'text-anchor': 'middle', 'font-size': 20 }); t.textContent = i % 2 ? '✨' : st.e[0]; anim(t, [{ opacity: 0, transform: 'translateY(0)' }, { opacity: 1, offset: .3 }, { opacity: 0, transform: `translateY(${-rr(36, 70)}px)` }], { duration: rr(600, 900) }); }
      ring(ux, uy, color, 56, 640, 6);
      await wait(520);
      return;
    }
    // 2) 날아가기
    const far = tiles.length ? tiles.slice().sort((a, b) => hexDist(me, b) - hexDist(me, a)) : [];
    let aims = [];
    if (mv.shape === 'line') aims = far.length ? [far[0]] : [];
    else if (mv.shape === 'cone') { const dmax = far.length ? hexDist(me, far[0]) : 0; aims = far.filter(t => hexDist(me, t) === dmax).slice(0, 5); }
    else if (mv.shape === 'circle') {
      if (mv.selfCenter) aims = [];
      else if (tiles.length) {
        const cq = tiles.reduce((s, t) => s + t.q, 0) / tiles.length, cr = tiles.reduce((s, t) => s + t.r, 0) / tiles.length;
        aims = [tiles.slice().sort((a, b) => (Math.abs(a.q - cq) + Math.abs(a.r - cr)) - (Math.abs(b.q - cq) + Math.abs(b.r - cr)))[0]];
      }
    }
    const melee = mv.shape === 'line' && (mv.range <= 1 || !!mv.contact);
    if (mv.shape === 'circle' && mv.selfCenter) {
      ring(ux, uy, color, 90, 700, 8); ring(ux, uy, '#fff', 60, 560, 3);
      travel = 320;
    } else if (!melee) {
      travel = Math.min(520, 230 + 55 * (aims[0] ? hexDist(me, aims[0]) : 1));
      aims.forEach(t => {
        const [tx, ty] = pos(t);
        if (st.bolt) bolt(ux, uy, tx, ty, color); else orb(ux, uy, tx, ty, type, travel);
      });
    } else travel = 120;
    await wait(travel);
    // 3) 맞은 곳 폭발
    const hitKeys = new Set(targets.map(t => key(t.q, t.r)));
    tiles.forEach(t => {
      const [x, y] = pos(t), hit = hitKeys.has(key(t.q, t.r));
      if (hit) {
        burst(x, y, type, dmg ? 1.1 : .9);
        if (melee || st.slash) slash(x, y, color);
        const c = mk('circle', { cx: x, cy: y, r: 26, fill: '#fff' });
        anim(c, [{ opacity: .85 }, { opacity: 0 }], { duration: 220 });
      } else if (Math.random() < 0.55) burst(x, y, type, .35);
    });
    if (dmg && targets.length) shake(1 + Math.min(2, targets.length * .4));
    await wait(540);
  };

  // ---- 유닛 반응 연출 ----
  // 유닛 스프라이트와 같은 위치에 복제본을 띄워 흔들거나 사라지게 한다 (원본은 보드를 다시 그리면 바뀌므로 복제본을 쓴다)
  function ghost(u) {
    const t = G.board.tiles.get(key(u.q, u.r)); if (!t) return null;
    const [cx, cy0] = hexCenter(t), cy = cy0 - t.h * HSTEP;
    const im = mk('image', { href: spr(u.dex), x: cx - SZ / 2, y: cy - SZ * 0.72, width: SZ, height: SZ });
    im.style.imageRendering = 'pixelated'; im.style.pointerEvents = 'none';
    return { im, cx, cy, t };
  }
  // 맞았을 때: 하얗게 번쩍이며 뒤로 밀렸다 돌아온다. 급소/효과 굉장함이면 더 크게
  fx.hit = function (u, power = 1) {
    if (!fx.enabled || !layer()) return;
    const g = ghost(u); if (!g) return;
    const k = 5 * power;
    g.im.style.filter = 'brightness(5) saturate(0) drop-shadow(0 0 8px #fff)';
    anim(g.im, [
      { transform: 'translate(0,0)', opacity: .95 }, { transform: `translate(${k}px,${-k * .4}px)`, opacity: .9, offset: .15 }, { transform: `translate(${-k}px,${k * .3}px)`, opacity: .8, offset: .35 },
      { transform: `translate(${k * .6}px,0)`, opacity: .6, offset: .55 }, { transform: 'translate(0,0)', opacity: 0 }], { duration: 520, easing: 'linear' });
    burst(g.cx, g.cy - 22, 'normal', .35 * power);
  };
  // 쓰러질 때: 빙글 돌며 위로 날아가 사라진다
  fx.faint = function (u) {
    if (!fx.enabled || !layer()) return;
    const g = ghost(u); if (!g) return;
    anim(g.im, [{ transform: 'translateY(0) rotate(0) scale(1)', opacity: 1 }, { transform: 'translateY(-14px) rotate(20deg) scale(1)', opacity: 1, offset: .3 }, { transform: 'translateY(-70px) rotate(240deg) scale(.3)', opacity: 0 }], { duration: 950, easing: 'ease-in' });
    for (let i = 0; i < 6; i++) { const t = mk('text', { x: g.cx + rr(-22, 22), y: g.cy - 20, 'text-anchor': 'middle', 'font-size': 16 }); t.textContent = i % 2 ? '💫' : '⭐'; anim(t, [{ opacity: 1, transform: 'translateY(0)' }, { opacity: 0, transform: `translateY(${-rr(40, 80)}px) rotate(${rr(-90, 90)}deg)` }], { duration: rr(700, 1100) }); }
    ring(g.cx, g.cy - 14, '#fff', 40, 600, 4);
  };
  // 능력 변화: 초록 ▲ / 빨강 ▼ 화살표가 줄지어 오르내린다
  fx.stat = function (u, up) {
    if (!fx.enabled || !layer()) return;
    const t = G.board.tiles.get(key(u.q, u.r)); if (!t) return;
    const [x, y] = pos(t), c = up ? '#4ade80' : '#f87171';
    ring(x, y, c, 36, 600, 4);
    for (let i = 0; i < 6; i++) {
      later(() => {
        const a = mk('text', { x: x + (i % 3 - 1) * 16, y: up ? y + 18 : y - 30, 'text-anchor': 'middle', 'font-size': 22, 'font-weight': 900, fill: c });
        a.textContent = up ? '▲' : '▼'; a.style.stroke = '#000'; a.style.strokeWidth = '2px'; a.style.paintOrder = 'stroke';
        anim(a, [{ opacity: 0, transform: 'translateY(0)' }, { opacity: 1, offset: .25 }, { opacity: 0, transform: `translateY(${up ? -46 : 46}px)` }], { duration: 800 });
      }, i * 80);
    }
  };
  fx.heal = function (u) {
    if (!fx.enabled || !layer()) return;
    const t = G.board.tiles.get(key(u.q, u.r)); if (!t) return;
    const [x, y] = pos(t);
    ring(x, y, '#4ade80', 42, 700, 5); glow(x, y, '#86efac', 26, 600);
    for (let i = 0; i < 9; i++) { const p = mk('text', { x: x + rr(-24, 24), y: y + 10, 'text-anchor': 'middle', 'font-size': rr(14, 24), 'font-weight': 900, fill: '#86efac' }); p.textContent = i % 3 ? '✚' : '✨'; p.style.stroke = '#14532d'; p.style.strokeWidth = '1.5px'; p.style.paintOrder = 'stroke'; anim(p, [{ opacity: 0, transform: 'translateY(0)' }, { opacity: 1, offset: .3 }, { opacity: 0, transform: `translateY(${-rr(34, 70)}px)` }], { duration: rr(700, 1100) }); }
  };
  const ST_FX = { brn: ['🔥', '#f97316'], par: ['⚡', '#facc15'], psn: ['☠️', '#a855f7'], slp: ['💤', '#93c5fd'], frz: ['❄️', '#67e8f9'], cnf: ['💫', '#f472b6'] };
  fx.status = function (u, st) {
    if (!fx.enabled || !layer() || !ST_FX[st]) return;
    const t = G.board.tiles.get(key(u.q, u.r)); if (!t) return;
    const [x, y] = pos(t), [e, c] = ST_FX[st];
    ring(x, y, c, 38, 650, 4); glow(x, y, c, 22, 500);
    for (let i = 0; i < 7; i++) {
      const p = mk('text', { x, y, 'text-anchor': 'middle', 'font-size': 20 }); p.textContent = e;
      const a = (i / 7) * Math.PI * 2;
      anim(p, [{ opacity: 0, transform: `translate(${Math.cos(a) * 30}px, ${Math.sin(a) * 18}px) scale(.5)` }, { opacity: 1, offset: .3 }, { opacity: 0, transform: `translate(${Math.cos(a + 1.4) * 34}px, ${Math.sin(a + 1.4) * 20 - 30}px) scale(1.2)` }], { duration: 950 });
    }
  };
  // 진화: 빛기둥 + 번지는 링 + 반짝임
  fx.evolve = function (u) {
    if (!fx.enabled || !layer()) return;
    const t = G.board.tiles.get(key(u.q, u.r)); if (!t) return;
    const [x, y] = pos(t);
    const col = mk('rect', { x: x - 26, y: y - 130, width: 52, height: 150, rx: 26, fill: '#fff' });
    col.style.filter = 'blur(8px)';
    anim(col, [{ opacity: 0, transform: 'scaleY(.2)' }, { opacity: .95, transform: 'scaleY(1)', offset: .35 }, { opacity: 0, transform: 'scaleY(1.1) scaleX(1.8)' }], { duration: 1100 });
    for (let i = 0; i < 3; i++) later(() => ring(x, y + 6, ['#fde047', '#fff', '#93c5fd'][i], 70 + i * 16, 700, 5), i * 160);
    later(() => burst(x, y, 'fairy', 1.6), 300);
  };

  // 하나의 타일에 간단한 반짝임 (진화·획득 등 재사용)
  fx.sparkle = (u, type = 'fairy') => { if (!fx.enabled || !layer()) return; const t = G.board.tiles.get(key(u.q, u.r)); const [x, y] = pos(t); burst(x, y, type, 1.2); };
  return fx;
})();
