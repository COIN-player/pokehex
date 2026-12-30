// 카드 UI: 포켓몬 카드 / 기술 카드 / 도구 카드, 획득 연출(뒤집히는 카드), 하단 '카드 테이블'
// 오프라인 보드게임으로 옮길 때 그대로 인쇄할 수 있도록 카드에 필요한 모든 값(HP·등급·이동·기술 4칸)을 적어 둔다.
const Cards = (() => {
  const cd = {};
  const art = id => `images/artwork_m/${imgId(id)}.png`;
  const gsg = v => (v > 0 ? '+' + v : String(v));
  const $id = id => document.getElementById(id);
  const hexBg = types => {
    const a = TYPE_COLOR[types[0]], b = TYPE_COLOR[types[1] || types[0]];
    return `--c1:${a};--c2:${b}`;
  };
  const chips = types => types.map(x => typeChip(x)).join('');

  // ---- 기술 범위 미니 육각 도표 (오른쪽 방향으로 쐈을 때의 모습) ----
  function hexDiagram(mv) {
    if (mv.shape === 'self') return `<div class="mdiag self">자신에게 사용</div>`;
    const tiles = new Map();
    for (let q = -8; q <= 8; q++) for (let r = -8; r <= 8; r++) if (Math.abs(q + r) <= 8) tiles.set(key(q, r), { q, r, h: 0 });
    const board = { tiles };
    const me = { q: 0, r: 0 };
    const aim = mv.shape === 'circle' ? (mv.selfCenter ? null : { q: Math.min(mv.range, 6), r: 0 }) : 0;
    const area = areaTiles(board, me, mv, aim);
    const inArea = new Set(area.map(t => key(t.q, t.r)));
    const ctx = [...tiles.values()].filter(t => (t.q === 0 && t.r === 0) || area.some(a => hexDist(a, t) <= 1) || hexDist(me, t) <= 1);
    const S = 9, pts = (cx, cy) => [30, 90, 150, 210, 270, 330].map(a => `${(cx + (S - .6) * Math.cos(a * Math.PI / 180)).toFixed(1)},${(cy + (S - .6) * Math.sin(a * Math.PI / 180)).toFixed(1)}`).join(' ');
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, body = '';
    const col = TYPE_COLOR[mv.type];
    for (const t of ctx) {
      const cx = S * SQ3 * (t.q + t.r / 2), cy = S * 1.5 * t.r;
      x0 = Math.min(x0, cx - S); x1 = Math.max(x1, cx + S); y0 = Math.min(y0, cy - S); y1 = Math.max(y1, cy + S);
      const isMe = t.q === 0 && t.r === 0, hit = inArea.has(key(t.q, t.r));
      const aimed = aim && aim.q === t.q && aim.r === t.r;
      body += `<polygon points="${pts(cx, cy)}" fill="${isMe ? '#fff' : hit ? col : '#ffffff22'}" stroke="${isMe ? '#fde047' : hit ? '#ffffffaa' : '#ffffff33'}" stroke-width="${isMe ? 2 : 1}"/>`;
      if (isMe) body += `<circle cx="${cx}" cy="${cy}" r="3" fill="#1f2937"/>`;
      if (aimed) body += `<circle cx="${cx}" cy="${cy}" r="2.5" fill="#fff"/>`;
    }
    return `<svg class="mdiag" viewBox="${x0 - 2} ${y0 - 2} ${x1 - x0 + 4} ${y1 - y0 + 4}" preserveAspectRatio="xMidYMid meet">${body}</svg>`;
  }

  // ---- 포켓몬 카드 ----
  // o: { unit, mini, moves: [id|null ×4] }
  cd.pokemon = function (dex, o = {}) {
    const d = DEX[dex], u = o.unit, st = u ? u.stats : makeStats(dex);
    const hpNow = u ? u.hp : st.hp, hpR = hpNow / st.hp;
    const slots = u ? u.slots : (o.moves || freeMoves(dex)).map(id => (id ? { id } : null));
    const evo = evolutionsOf(dex).map(i => DEX[i].ko).join(' / ');
    const dead = u && !u.alive;
    const teamCol = u ? TEAM_COLOR[u.team] : null;
    const stat = u ? [u.status ? ST_KO[u.status] : '', u.cnf > 0 ? '혼란' : ''].filter(Boolean).map(s => `<i class="pc-st">${s}</i>`).join('') : '';
    if (o.mini) {
      return `<div class="pcard mini ${dead ? 'dead' : ''} ${o.cls || ''}" style="${hexBg(d.types)}${teamCol ? `;--tc:${teamCol}` : ''}" data-uid="${u ? u.id : ''}">
        <div class="pc-head"><span class="pc-name">${d.ko}</span></div>
        <div class="pc-art"><img src="${art(dex)}" alt="">${dead ? '<b class="pc-x">기절</b>' : ''}${stat}</div>
        <div class="pc-hpbar"><i style="width:${hpR * 100}%;background:${hpR > .5 ? '#4ade80' : hpR > .2 ? '#facc15' : '#ef4444'}"></i></div>
        <div class="pc-mini-foot"><span>HP ${hpNow}</span><span>${d.types.map(t => TYPE_KO[t]).join('/')}</span></div>
      </div>`;
    }
    // 기술 슬롯 4칸: 공격 2 / 변화 2. 인쇄된 기본 기술이 꽂혀 있고, 빈 자리에는 기술 카드를 올려 장착한다.
    const SK_NAME = { attack: '공격 슬롯', status: '변화 슬롯' };
    const moves = slots.map((s, i) => {
      const k = SLOT_KIND[i];
      if (!s) return `<div class="sk sk-${k} empty"><i class="sk-tag">${SK_NAME[k]}</i><span class="sk-empty">＋ 기술 카드를<br>올려 놓기</span></div>`;
      const m = MOVES[s.id], p = m.power ? `위력 ${m.power}` : (m.fx && (m.fx.fixed || m.fx.ohko) ? '고정 피해' : CLS_KO[m.cls]);
      const rng = m.shape === 'self' ? '자신' : (m.contact ? `돌진${m.range}` : `${SHAPE_KO[m.shape]}${m.range}`);
      return `<div class="sk sk-${k}"><i class="sk-tag">${SK_NAME[k]}</i><b class="sk-name" style="--tc:${TYPE_COLOR[m.type]}">${m.ko}</b><span class="sk-meta">${TYPE_KO[m.type]} · ${p} · ${rng}</span></div>`;
    }).join('');
    return `<div class="pcard ${dead ? 'dead' : ''}" style="${hexBg(d.types)}${teamCol ? `;--tc:${teamCol}` : ''}">
      <div class="pc-head"><span class="pc-name">${d.ko}</span><span class="pc-hp">HP <b>${u ? hpNow + '/' : ''}${st.hp}</b></span></div>
      ${u ? `<div class="pc-hpbar big"><i style="width:${hpR * 100}%;background:${hpR > .5 ? '#4ade80' : hpR > .2 ? '#facc15' : '#ef4444'}"></i></div>` : ''}
      <div class="pc-art"><img src="${art(dex)}" alt=""><span class="pc-no">No.${String(dex).padStart(3, '0')}</span>${stat}</div>
      <div class="pc-types">${chips(d.types)}</div>
      <div class="pc-grades"><span>명중<b>${gsg(st.atk)}</b></span><span>방어<b>${gsg(st.def)}</b></span><span>스피드<b>${gsg(st.spe)}</b></span><span>이동<b>${CFG.MOVE_POINTS + st.spe}</b></span></div>
      <div class="pc-ab"><b>특성 ${u ? (u.ab || '-') : (abilityOf(dex) || '-')}</b><span>${abText(u ? u.ab : abilityOf(dex))}</span></div>
      <div class="pc-slots-h">기술 슬롯 <small>공격 2 · 변화 2</small></div>
      <div class="pc-slots">${moves}</div>
      <div class="pc-foot">${dex === EEVEE ? '시간이 지나면 무작위로 진화' : isEeveelution(dex) ? '진화의 돌: 다른 형태로 변경' : evo ? `진화(진화의 돌): ${evo}` : megaOf(dex).length ? `메가진화(진화의 돌): ${megaOf(dex).map(i => DEX[i].ko).join(' / ')}` : isMega(dex) ? '메가진화' : '최종 진화'}</div>
    </div>`;
  };

  // ---- 기술 카드 ----
  cd.move = function (id) {
    const m = MOVES[id], c = TYPE_COLOR[m.type];
    const p = m.power ? m.power : (m.fx && (m.fx.fixed || m.fx.ohko) ? '고정' : '—');
    const acc = m.acc == null ? '필중' : (m.fx && m.fx.ohko ? `${m.acc}%` : '기본');
    return `<div class="mcardx" style="--c1:${c};--c2:${c}">
      <div class="pc-head"><span class="pc-name">${m.ko}</span><span class="pc-hp">${TYPE_KO[m.type]}</span></div>
      <div class="mc-kind">${CLS_KO[m.cls]} 기술 · 장착 가능 슬롯: <i class="sl sl-${m.cls === 'status' ? 'status' : 'attack'}">${m.cls === 'status' ? '변화' : '공격'}</i></div>
      <div class="mc-power"><span>위력</span><b>${p}</b></div>
      ${hexDiagram(m)}
      <div class="mc-info"><span>${moveRangeText(m)}</span><span>명중 ${acc}</span></div>
      <div class="mc-fx">${fxText(m) || (m.cls === 'status' ? '' : '피해를 준다')}</div>
    </div>`;
  };

  // ---- 도구 카드 ----
  const ITEM_ICON = { 'potion': '🧪', 'evolution-stone': '💎', 'full-heal': '💊', 'speed-up': '⚡', 'attack-up': '⚔️', 'defense-up': '🛡️' };
  const ITEM_COLOR = { 'potion': '#3aa0d8', 'evolution-stone': '#8e6cd1', 'full-heal': '#e0a030', 'speed-up': '#16a34a', 'attack-up': '#dc2626', 'defense-up': '#2563eb' };
  cd.tool = function (id) {
    const it = ITEMS[id];
    return `<div class="mcardx tool" style="--c1:${ITEM_COLOR[id]};--c2:${ITEM_COLOR[id]}">
      <div class="pc-head"><span class="pc-name">${it.ko}</span><span class="pc-hp">도구</span></div>
      <div class="tool-ic">${ITEM_ICON[id]}</div>
      <div class="mc-fx big">${it.desc}</div>
      <div class="mc-info"><span>자신/인접 아군에게</span><span>${it.buff ? '1회용 · ' : ''}행동 소모 없음</span></div>
    </div>`;
  };
  // 특수 이벤트 카드 (탐험 권한이 없는 포켓몬이 뽑는다)
  cd.event = function (ev) {
    const c = EVENT_COLOR[ev.kind];
    return `<div class="mcardx tool event" style="--c1:${c};--c2:${c}">
      <div class="pc-head"><span class="pc-name">${ev.ko}</span><span class="pc-hp">${EVENT_KIND_KO[ev.kind]}</span></div>
      <div class="tool-ic">${ev.icon}</div>
      <div class="mc-fx big">${ev.text}</div>
      <div class="mc-info">${ev.kind === 'comeback' ? '<span>역전 카드</span><span>내 차례에 사용 · 행동 소모 없음</span>' : '<span>특수 이벤트</span><span>이벤트 탐험(토큰 2)으로 뽑는다</span>'}</div>
    </div>`;
  };
  cd.back = () => `<div class="cardback"><div class="cb-ball"></div><div class="cb-t">POKÉ HEX</div></div>`;

  // ---- 획득 연출: 카드 뒷면이 뒤집히며 앞면이 나타난다 ----
  cd.reveal = function ({ html, title, sub, color, auto = 3000 }) {
    const el = $id('reveal');
    if (!el || (typeof simSpeed === 'function' && simSpeed() > 1)) return Promise.resolve();   // 배속 중에는 카드 연출 생략
    if (el._close) el._close(true);   // 이전 연출이 남아 있으면 먼저 끝낸다
    el.classList.remove('detail');
    return new Promise(resolve => {
      let done = false;
      const close = instant => {
        if (done) return; done = true; el._close = null;
        el.classList.remove('show', 'flipped'); el.onclick = null;
        if (instant === true) { resolve(); return; }
        setTimeout(() => { if (!el._close) { el.classList.add('hidden'); el.innerHTML = ''; } resolve(); }, 220);
      };
      el._close = close;
      el.style.setProperty('--rc', color || '#fde047');
      el.innerHTML = `<div class="rv-title">${title || ''}</div>
        <div class="flip"><div class="face back">${cd.back()}</div><div class="face front">${html}</div></div>
        <div class="rv-sub">${sub || ''}</div><div class="rv-hint">클릭하면 닫힙니다</div>
        ${Array.from({ length: 14 }, (_, i) => `<i class="spk" style="--a:${i * 25.7}deg;--d:${rr(120, 260)}px;--w:${rr(0, .5)}s"></i>`).join('')}`;
      el.classList.remove('hidden'); void el.offsetWidth; el.classList.add('show');
      setTimeout(() => { if (!done) el.classList.add('flipped'); }, 350);
      setTimeout(() => { if (!done) el.onclick = () => close(); }, 900);
      setTimeout(() => close(), auto + 900);
    });
  };
  const rr = (a, b) => (a + Math.random() * (b - a)).toFixed(2);

  // ---- 카드 상세 보기 (클릭하면 닫힘) ----
  // 진화 계통 문자열 (현재 단계 강조)
  const famText = (dex, cur) => {
    const walk = d => `<span class="${d === cur ? 'cur' : ''}">${DEX[d].ko}</span>` + (evolutionsOf(d).length ? ' → ' + evolutionsOf(d).map(walk).join(' / ') : '');
    return walk(EXP.root[dex] || dex);
  };
  const accText = m => (m.acc == null ? '필중' : m.fx && m.fx.ohko ? `${m.acc}%` : `기본 ${CFG.BASE_ACC - ctrlPenalty(m)}% ± 등급차×5%`);
  const matchups = types => {
    const b = { 4: [], 2: [], 0.5: [], 0.25: [], 0: [] };
    TYPE_DIE.forEach(t => { const m = typeMult(t, types); if (b[m]) b[m].push(t); });
    const row = (label, k, cls) => (b[k].length ? `<div class="mu ${cls}"><b>${label}</b>${b[k].map(t => typeChip(t)).join('')}</div>` : '');
    return row('×4', 4, 'w') + row('×2', 2, 'w') + row('×½', 0.5, 'r') + row('×¼', 0.25, 'r') + row('무효', 0, 'n') || '<div class="mu">특별한 상성 없음</div>';
  };
  // 상세 데이터 패널 (웹 버전): 카드를 클릭하면 열린다
  function dataPanel(u) {
    const d = DEX[u.dex], bs = d.stats, tile = G && G.board.tiles.get(key(u.q, u.r));
    const eff = [['명중', u.stats.atk, effAttack(u)], ['방어', u.stats.def, effDefense(u)], ['스피드', u.stats.spe, effSpeed(u)]];
    const hpR = u.hp / u.stats.hp;
    const slotsRows = u.slots.map((s, i) => {
      const k = SLOT_KIND[i];
      if (!s) return `<tr><td><i class="sl sl-${k}">${SLOT_LABEL[k]}</i></td><td colspan="5" class="dim">비어 있음 (기술 카드를 얻으면 장착)</td></tr>`;
      const m = MOVES[s.id];
      return `<tr><td><i class="sl sl-${k}">${SLOT_LABEL[k]}</i></td><td><b style="color:${TYPE_COLOR[m.type]}">${m.ko}</b><br><small>${TYPE_KO[m.type]} · ${CLS_KO[m.cls]}</small></td>` +
        `<td>${m.power || (m.fx && (m.fx.fixed || m.fx.ohko) ? '고정' : '—')}</td><td>${moveRangeText(m)}</td><td>${accText(m)}</td></tr>` +
        (fxText(m) ? `<tr class="fxr"><td></td><td colspan="5">${fxText(m)}</td></tr>` : '');
    }).join('');
    return `<div class="dtp">
      <h3>${d.ko} <small>No.${String(u.dex).padStart(3, '0')} · ${chips(d.types)}</small></h3>
      <div class="dsec"><b style="color:${TEAM_COLOR[u.team]}">${TEAM_NAME[u.team]}</b> · ${u.alive ? `위치 높이 ${tile ? tile.h : '-'}` : '기절'} · 이동력 ${movePoints(u)}
        <div class="hpbar" style="margin:4px 0"><i style="width:${hpR * 100}%;background:${hpR > .5 ? '#4ade80' : hpR > .2 ? '#facc15' : '#ef4444'}"></i></div>
        HP <b>${u.hp}/${u.stats.hp}</b> ${u.status ? ` · ${ST_KO[u.status]}` : ''}${u.cnf > 0 ? ' · 혼란' : ''}</div>
      <div class="dsec"><table class="dtab"><tr><th>능력</th><th>기본 등급</th><th>현재(보정 포함)</th></tr>
        ${eff.map(([n, b, e]) => `<tr><td>${n}</td><td>${gsg(b)}</td><td class="${e > b ? 'up' : e < b ? 'dn' : ''}">${gsg(e)}</td></tr>`).join('')}</table>
      </div>
      <div class="dsec"><h4>타입 상성 (받는 피해)</h4>${matchups(d.types)}</div>
      <div class="dsec"><h4>기술 슬롯</h4><table class="dtab mv"><tr><th>슬롯</th><th>기술</th><th>위력</th><th>범위</th><th>명중</th></tr>${slotsRows}</table></div>
      <div class="dsec"><h4>진화 계통</h4><div class="fam">${famText(u.dex, u.dex)}</div></div>
      <div class="dsec"><h4>특성</h4><b style="color:#fde047">${u.ab || '-'}</b></div>
    </div>`;
  }

  cd.detail = function (u) {
    const el = $id('reveal'); if (!el) return;
    if (el._close) el._close(true);
    el.style.setProperty('--rc', TEAM_COLOR[u.team]);
    el.innerHTML = `<div class="dt"><div class="dt-card"><div class="rv-title" style="color:${TEAM_COLOR[u.team]};transform:none;font-size:20px">${TEAM_NAME[u.team]}의 카드</div>${cd.pokemon(u.dex, { unit: u })}</div>${dataPanel(u)}</div><div class="rv-hint">카드 바깥을 클릭하면 닫힙니다 <button class="mobonly dt-x">닫기 ✕</button></div>`;
    el.classList.add('detail'); el.classList.remove('hidden'); void el.offsetWidth; el.classList.add('show', 'flipped');
    el.onclick = e => {
      if (e.target.closest('.dtp, .pcard')) return;
      el.classList.remove('show', 'flipped'); el.onclick = null; setTimeout(() => { el.classList.add('hidden'); el.classList.remove('detail'); el.innerHTML = ''; }, 200);
    };
  };

  // ---- 하단 카드 테이블: 양 팀이 가진 포켓몬 카드 ----
  cd.renderHand = function () {
    const el = $id('hand'); if (!el || !G) return;
    const act = G.turn && G.turn.unit;
    const row = team => {
      const us = G.units.filter(u => u.team === team).concat(G.bench ? G.bench[team] : [], (G.fallen || []).filter(u => u.team === team));
      return `<div class="hteam" style="--tc:${TEAM_COLOR[team]}"><div class="hlabel">${TEAM_NAME[team]} · ${isQuick() ? `출전 ${us.filter(u => u.alive && !u.benched).length} · 대기 ${G.bench[team].length} · 처치 ${G.kos[team]}/${Math.min(QUICK.koWin, G.partySize[1 - team])}` : `보유 카드 ${us.filter(u => u.alive).length}/6 · 역전 카드 ${G.hands ? G.hands[team].length : 0}장`}</div><div class="hcards">${
        us.map(u => cd.pokemon(u.dex, { unit: u, mini: true, cls: (u === act ? 'active ' : '') + ((u.waitFor || u.benched) && u.alive ? 'waiting' : '') })).join('') || '<span class="hempty">카드 없음</span>'}</div></div>`;
    };
    el.innerHTML = row(0) + row(1);
  };
  cd.bind = function () {
    const ord = $id('order');
    const act = $id('active');
    if (act) act.addEventListener('click', e => { const s = e.target.closest('[data-uid]'); if (s && G && G.units[+s.dataset.uid]) cd.detail(G.units[+s.dataset.uid]); });
    if (ord) ord.addEventListener('click', e => { const s = e.target.closest('[data-uid]'); if (s && G && G.units[+s.dataset.uid]) cd.detail(G.units[+s.dataset.uid]); });
    const el = $id('hand'); if (!el) return;
    el.addEventListener('click', e => {
      const c = e.target.closest('.pcard[data-uid]'); if (!c || c.dataset.uid === '') return;
      const u = G.units[+c.dataset.uid]; if (!u) return;
      if (u.alive) centerOn(u);
      cd.detail(u);
    });
  };
  // ---- 진화 연출: 화면 가운데에서 실루엣이 빛나며 번갈아 깜빡이다가 새 모습으로 바뀐다 ----
  cd.evolve = function (fromId, toId, { onFlash } = {}) {
    const off = typeof Settings !== 'undefined' && !Settings.get('view.evolution');   // 설정에서 진화 장면을 끈 경우
    if (off || (typeof simSpeed === 'function' && simSpeed() > 1)) { if (onFlash) onFlash(); return Promise.resolve(); }
    const real = (f, ms) => window.setTimeout(f, ms);
    const wait = ms => new Promise(r => real(r, ms));
    const F = DEX[fromId], T = DEX[toId], color = TYPE_COLOR[T.types[0]] || '#fde047';
    const el = document.createElement('div'); el.id = 'evoScene'; el.style.setProperty('--ec', color);
    el.innerHTML = `<div class="ev-rays"></div><div class="ev-msg"></div>
      <div class="ev-stage"><div class="ev-glow"></div><img class="ev-img" alt="" src="${art(fromId)}"></div>
      <div class="ev-name"></div>
      ${Array.from({ length: 22 }, (_, i) => `<i class="ev-sp" style="--a:${i * 16.4}deg;--d:${rr(140, 330)}px;--w:${rr(0, .6)}s"></i>`).join('')}`;
    document.body.appendChild(el);
    const img = el.querySelector('.ev-img'), msg = el.querySelector('.ev-msg'), nm = el.querySelector('.ev-name');
    const pre = new Image(); pre.src = art(toId);
    return new Promise(async resolve => {
      let skip = false; el.onclick = () => { skip = true; };
      const w = async ms => { const t0 = Date.now(); while (Date.now() - t0 < ms && !(skip && ms > 700)) await wait(40); };
      void el.offsetWidth; el.classList.add('on');
      msg.textContent = `어라...? ${F.ko}의 모습이...!`; await w(1500);
      el.classList.add('glow'); img.classList.add('sil');           // 하얀 실루엣
      // 점점 빨라지는 깜빡임: 이전 모습 ↔ 새 모습의 실루엣
      let showTo = false;
      for (const gap of [420, 380, 340, 300, 260, 220, 190, 160, 140, 120, 100, 90, 80, 70, 60]) {
        showTo = !showTo; img.src = art(showTo ? toId : fromId); img.classList.toggle('big', showTo);
        await wait(gap);
      }
      img.src = art(toId); img.classList.remove('big');
      el.classList.add('flash'); await wait(520);                    // 번쩍!
      if (onFlash) onFlash();
      img.classList.remove('sil'); img.classList.add('pop');
      el.classList.remove('glow'); el.classList.add('burst');
      msg.textContent = '축하합니다!';
      nm.innerHTML = `${F.ko}은(는) <b>${T.ko}</b>(으)로 진화했다!`;
      el.classList.add('done'); await wait(400); el.classList.remove('flash');
      await w(2600);
      el.classList.remove('on'); await wait(350);
      el.remove(); resolve();
    });
  };
  return cd;
})();
