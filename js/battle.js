// 기술 배틀 화면: 사용하는 포켓몬이 상대를 향해 기술을 발사하는 연출.
//  Battle.play(user, mv, targets)  : 화면을 열고 발사까지 (끝나면 resolve)
//  Battle.finish()                 : 피해·효과 결과를 보여 주고 닫는다
// 화면을 누르면 빨리 넘어간다. 사람의 포켓몬은 왼쪽 아래, 컴퓨터의 공격은 오른쪽 위에서 날아온다.
const Battle = (() => {
  let el = null, st = null;
  const rr = (a, b) => a + Math.random() * (b - a);
  const wait = ms => new Promise(r => setTimeout(r, st && st.fast ? ms * .25 : ms));
  const ICON = { normal: '✦', fire: '🔥', water: '💧', electric: '⚡', grass: '🍃', ice: '❄️', fighting: '👊', poison: '🫧', ground: '🪨', flying: '🌀', psychic: '🔮', bug: '✳️', rock: '🪨', ghost: '👻', dragon: '🐉', dark: '🌑', steel: '⚙️', fairy: '✨' };
  const hpColor = r => (r > .5 ? '#4ade80' : r > .2 ? '#facc15' : '#ef4444');

  const card = (u, side) => {
    const r = u.hp / u.stats.hp;
    return `<div class="bt-mon ${side}" data-id="${u.id}">
      <div class="bt-hp"><b style="color:${TEAM_COLOR[u.team]}">${u.ko}</b><div class="bt-bar"><i style="width:${r * 100}%;background:${hpColor(r)}"></i></div><small>${u.hp}/${u.stats.hp}</small></div>
      <div class="bt-pad"></div><div class="bt-body"><img src="images/artwork_m/${imgId(u.dex)}.png" alt=""></div></div>`;
  };
  const nodeOf = u => el && el.querySelector(`.bt-mon[data-id="${u.id}"]`);
  const say = text => { const m = el && el.querySelector('.bt-msg'); if (m) m.textContent = text; };
  const center = n => { const s = el.querySelector('.bt-stage').getBoundingClientRect(), r = n.querySelector('.bt-body').getBoundingClientRect(); return [r.left + r.width / 2 - s.left, r.top + r.height / 2 - s.top]; };

  // 조각 하나를 from → to 로 날린다 (arc: 포물선 높이)
  function shot(from, to, { text = '', cls = '', color, delay = 0, dur = 450, arc = 0, size = 26, spin = 0 }) {
    const p = document.createElement('div'); p.className = 'bt-shot ' + cls; p.textContent = text;
    p.style.setProperty('--c', color); p.style.fontSize = size + 'px';
    el.querySelector('.bt-stage').appendChild(p);
    const at = ([x, y], s, rot) => `translate(${x}px, ${y}px) translate(-50%,-50%) scale(${s}) rotate(${rot}deg)`;
    const mid = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 - arc];
    const k = st && st.fast ? .25 : 1;
    p.animate([{ transform: at(from, .5, 0), opacity: 0 }, { transform: at(mid, 1.1, spin / 2), opacity: 1, offset: .5 }, { transform: at(to, 1, spin), opacity: 1 }], { duration: dur * k, delay: delay * k, fill: 'both', easing: 'ease-in' });
    setTimeout(() => p.remove(), (delay + dur) * k + 60);
  }
  const burst = (at, color, icon) => { for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; shot(at, [at[0] + Math.cos(a) * rr(35, 80), at[1] + Math.sin(a) * rr(35, 80)], { text: i % 3 ? '' : icon, cls: i % 3 ? 'orb' : '', color, dur: 380, size: 18 }); } };

  async function attack(user, mv, targets) {
    const color = TYPE_COLOR[mv.type], icon = ICON[mv.type] || '✦';
    const me = nodeOf(user), from = center(me), foes = targets.map(nodeOf).filter(Boolean);
    me.classList.add('charge'); await wait(280); me.classList.remove('charge');
    if (mv.shape === 'self') {   // 자신에게 쓰는 기술: 몸 주위로 기운이 모인다
      for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; shot([from[0] + Math.cos(a) * 90, from[1] + Math.sin(a) * 90], from, { text: i % 2 ? '' : icon, cls: i % 2 ? 'orb' : '', color, delay: i * 25, dur: 420, size: 20 }); }
      me.classList.add('aura'); me.style.setProperty('--c', color); await wait(850); me.classList.remove('aura');
      return;
    }
    const w = el.querySelector('.bt-stage').clientWidth, h = el.querySelector('.bt-stage').clientHeight;
    const empty = st.userSide === 'near' ? [w * .8, h * .28] : [w * .2, h * .65];
    const goals = foes.length ? foes.map(center) : [empty];
    if (mv.contact) {   // 돌진: 몸으로 부딪친다
      const to = goals[0], body = me.querySelector('.bt-body'), k = st.fast ? .25 : 1;
      body.animate([{ transform: 'translate(0,0)' }, { transform: `translate(${(to[0] - from[0]) * .82}px, ${(to[1] - from[1]) * .82}px) scale(1.1)`, offset: .55 }, { transform: 'translate(0,0)' }], { duration: 640 * k, easing: 'ease-in' });
      await wait(350); burst(to, color, icon); foes.forEach(f => f.classList.add('struck')); await wait(450);
    } else if (mv.cls === 'status') {   // 변화 기술: 물결이 퍼져 상대를 감싼다
      goals.forEach(to => { for (let i = 0; i < 6; i++) shot(from, to, { cls: 'ring', color, delay: i * 90, dur: 620, size: 20 }); });
      await wait(1100); foes.forEach(f => f.classList.add('struck'));
    } else {   // 발사: 빛줄기 + 타입 조각
      goals.forEach(to => {
        const arc = mv.shape === 'circle' ? 120 : 0, spread = mv.shape === 'cone' ? 60 : 16;
        if (mv.shape === 'line') {
          const beam = document.createElement('div'); beam.className = 'bt-beam'; beam.style.setProperty('--c', color);
          const dx = to[0] - from[0], dy = to[1] - from[1];
          beam.style.cssText += `left:${from[0]}px;top:${from[1]}px;width:${Math.hypot(dx, dy)}px;transform:rotate(${Math.atan2(dy, dx)}rad)`;
          el.querySelector('.bt-stage').appendChild(beam); setTimeout(() => beam.remove(), 800);
        }
        for (let i = 0; i < 14; i++) shot(from, [to[0] + rr(-spread, spread), to[1] + rr(-spread, spread)], { text: i % 2 ? '' : icon, cls: i % 2 ? 'orb' : '', color, delay: i * 35, dur: 440, arc, size: rr(20, 34), spin: rr(-200, 200) });
      });
      await wait(560); goals.forEach(to => burst(to, color, icon)); foes.forEach(f => f.classList.add('struck')); await wait(420);
    }
    foes.forEach(f => f.classList.remove('struck'));
  }

  // 기술 전용 연출(Showdown)이 있으면 그것을 재생한다. 없거나 실패하면 false → 타입별 공통 연출
  async function special(user, mv, targets) {
    const stage = el.querySelector('.bt-stage'), me = nodeOf(user), foe = targets.map(nodeOf).filter(Boolean)[0];
    const self = mv.shape === 'self';
    const w = stage.clientWidth, h = stage.clientHeight;
    const empty = st.userSide === 'near' ? [w * .8, h * .3] : [w * .2, h * .62];
    const anim = ShowdownFx.play(stage, mv.id, {
      user: center(me), target: self || !foe ? empty : center(foe),
      userEl: me.querySelector('.bt-body'), targetEl: foe && foe.querySelector('.bt-body'),
      userImg: me.querySelector('img').src,
    }, { userFar: st.userSide === 'far', self });
    if (!anim) return false;
    await new Promise(done => {
      let t = 0, last = performance.now();
      const step = () => {
        const now = performance.now(); t += (now - last) * (st && st.fast ? 4 : 1); last = now;
        if (!el) return done();
        anim.render(Math.min(t, anim.duration));
        if (t >= anim.duration) return done();
        setTimeout(step, 16);
      };
      step();
    });
    anim.cleanup();
    const foes = targets.map(nodeOf).filter(Boolean);
    foes.forEach(f => f.classList.add('struck')); await wait(260); foes.forEach(f => f.classList.remove('struck'));
    return true;
  }

  const snap = u => ({ u, hp: u.hp, state: JSON.stringify([u.status, u.cnf > 0, u.stages]) });

  async function play(user, mv, targets) {
    close();
    const userSide = isHumanTeam(user.team) ? 'near' : 'far', foeSide = userSide === 'near' ? 'far' : 'near';
    st = { user, mv, userSide, fast: false, snaps: [user, ...targets].map(snap) };
    el = document.createElement('div'); el.id = 'battle';
    el.innerHTML = `<div class="bt-stage"><div class="bt-row far"></div><div class="bt-row near"></div><div class="bt-msg"></div></div>`;
    el.querySelector('.bt-row.' + userSide).innerHTML = card(user, 'user');
    el.querySelector('.bt-row.' + foeSide).innerHTML = targets.map(t => card(t, 'foe')).join('');
    el.dataset.many = targets.length > 2 ? '1' : '';
    el.onclick = () => { if (st) st.fast = true; };
    document.body.appendChild(el);
    void el.offsetWidth; el.classList.add('on');
    say(`${user.ko}의 ${mv.ko}!`);
    await wait(420);
    if (!(await special(user, mv, targets)) && el) await attack(user, mv, targets);
  }

  async function finish() {
    if (!el || !st) return;
    const { mv, user } = st;
    const notes = [];
    let changed = false;
    for (const { u, hp, state } of st.snaps) {
      const n = nodeOf(u); if (!n) continue;
      const d = u.hp - hp, r = u.hp / u.stats.hp, isFoe = u !== user;
      const stateChanged = state !== JSON.stringify([u.status, u.cnf > 0, u.stages]);
      let tag = '';
      if (d < 0) { tag = `-${-d}`; n.classList.add('hurt'); }
      else if (d > 0) tag = `+${d}`;
      else if (isFoe && mv.cls !== 'status') tag = '빗나감';
      else if (isFoe && !stateChanged) tag = '실패';
      if (d || stateChanged) changed = true;
      n.querySelector('.bt-bar i').style.width = r * 100 + '%'; n.querySelector('.bt-bar i').style.background = hpColor(r);
      n.querySelector('.bt-hp small').textContent = `${u.hp}/${u.stats.hp}`;
      if (tag) { const f = document.createElement('div'); f.className = 'bt-num ' + (d < 0 ? 'bad' : d > 0 ? 'good' : ''); f.textContent = tag; n.appendChild(f); }
      if (isFoe && d < 0 && u.hp > 0) { const m = typeMult(abMoveType(user, mv), u.types); if (m > 1) notes.push('효과가 굉장했다!'); else if (m < 1) notes.push('효과가 별로인 듯하다…'); }
      if (u.hp <= 0) { n.classList.add('fainted'); notes.push(`${u.ko}은(는) 쓰러졌다!`); }
    }
    if (st.snaps.length === 1 && mv.shape !== 'self') notes.push('하지만 아무도 맞지 않았다!');
    else if (mv.shape === 'self' && changed) notes.push('효과가 나타났다!');
    if (notes.length) say([...new Set(notes)].join(' '));
    await wait(1100);
    el.classList.remove('on'); await wait(220);
    close();
  }
  function close() { if (el) el.remove(); el = null; st = null; }
  return { play, finish, close, isOpen: () => !!el };
})();
