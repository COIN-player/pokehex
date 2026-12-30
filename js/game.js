// 게임 진행 / 화면 / 입력
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
// 컴퓨터 vs 컴퓨터 진행 속도: 1배 / 4배 / 최고속(연출·소리 생략)
const SPEEDS = { '1': 1, '4': 4, 'max': 1000 };
const simSpeed = () => (SETUP.mode === 'cvc' ? SPEEDS[SETUP.speed] || 1 : 1);
const sleep = ms => new Promise(r => setTimeout(r, ms / simSpeed()));
function applySpeed() {
  DiceFx.enabled = simSpeed() < 1000;
  DiceFx.fast = simSpeed() > 1;
  Fx.enabled = simSpeed() < 1000;
  Fx.ts = 1 / simSpeed();
}
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const spr = id => `images/sprite/${imgId(id)}.png`;

// ====================== 설정 / 팀 구성 ======================
// radius: 중심을 뺀 반경. 화면에는 "칸 수" = radius + 1 로 표시 (기본 15칸 = radius 14, 타일 631개)
const SETUP = { v: 3, teams: [[], []], mode: 'ai', speed: '4', variant: 'strategy', rule: 'explore', radius: 14, blocks: 631, ff: true };
const BLOCK_DENSITY = 1.0;  // 맵 크기가 바뀔 때 높이 블록 수 자동 설정 비율 (타일 수 대비)
const TEAM_NAME = ['플레이어 1 (파랑)', '플레이어 2 (빨강)'];
const TEAM_COLOR = ['#3b82f6', '#ef4444'];
let picker = null;

function loadSaved() {
  try {
    const s = JSON.parse(localStorage.getItem('pkbg_setup_v2') || 'null');
    if (s) {
      if (s.v !== 3) { delete s.radius; delete s.blocks; }  // 이전 버전의 작은 맵 설정은 버린다
      Object.assign(SETUP, s, { v: 2 });
    }
  } catch (e) { /* ignore */ }
  SETUP.teams.forEach(t => t.forEach(m => { if (!DEX[m.dex]) t.length = 0; }));
}
const saveSetup = () => localStorage.setItem('pkbg_setup_v2', JSON.stringify(SETUP));

function randomTeam(n = 6, other = []) {
  const taken = new Set(other.map(m => m.dex));   // 상대 팀과 겹치지 않게
  const ids = DATA.pokemon.map(p => p.id).filter(id => !taken.has(id)).sort(() => Math.random() - 0.5).slice(0, n);
  return ids.map(dex => ({ dex, moves: freeMoves(dex) }));
}

function moveOptions(dex, slot, current) {
  const ids = new Set(DEX[dex].learn);
  freeMoves(dex).concat(startMoves(dex)).forEach(m => m && ids.add(m));           // 기본 기술(속성 대표기)도 고를 수 있다
  if (current) ids.add(current);
  const list = [...ids].map(n => MOVES[n]).filter(m => m && slotAllows(slot, m));
  list.sort((a, b) => (a.cls === 'status') - (b.cls === 'status') || (b.power || 0) - (a.power || 0));
  let html = `<option value="">(비어 있음)</option>`;
  for (const m of list) html += `<option value="${m.id}" ${m.id === current ? 'selected' : ''}>${moveSummary(m)}</option>`;
  return html;
}

function renderSetup() {
  for (let t = 0; t < 2; t++) {
    const box = $('#team' + t);
    let html = `<h3 style="color:${TEAM_COLOR[t]}">${TEAM_NAME[t]} <small>${SETUP.teams[t].length}/6</small></h3>
      <div class="tbtns"><button data-act="rand" data-t="${t}">랜덤 6마리</button><button data-act="clear" data-t="${t}">비우기</button></div>`;
    SETUP.teams[t].forEach((m, i) => {
      const d = DEX[m.dex];
      html += `<div class="mcard"><div class="mhead"><img src="${spr(d.id)}"><div><b>#${String(d.id).padStart(3, '0')} ${d.ko}</b>
        <div>${d.types.map(x => typeChip(x)).join('')}</div></div>
        <div class="mbtn"><button data-act="change" data-t="${t}" data-i="${i}">교체</button><button data-act="del" data-t="${t}" data-i="${i}">제거</button></div></div>
        <div class="stline">HP ${hpOf(d.id)} · 명중 ${sg(BG[d.id].attack)} · 방어 ${sg(BG[d.id].defense)} · 스피드 ${sg(BG[d.id].speed)} (이동 ${CFG.MOVE_POINTS + BG[d.id].speed})</div>`;
      for (let s = 0; s < SLOT_KIND.length; s++) {
        html += `<div class="slot"><span class="sl sl-${SLOT_KIND[s]}">${SLOT_LABEL[SLOT_KIND[s]]}</span>
          <select data-t="${t}" data-i="${i}" data-s="${s}">${moveOptions(m.dex, s, m.moves[s])}</select></div>`;
      }
      html += `</div>`;
    });
    if (SETUP.teams[t].length < 6) html += `<button class="addbtn" data-act="add" data-t="${t}">+ 포켓몬 추가</button>`;
    box.innerHTML = html;
  }
  const tiles = tileCount(SETUP.radius);
  $('#blocks').max = tiles * 2;
  $('#radius').value = SETUP.radius + 1; $('#blocks').value = SETUP.blocks;
  $('#radiusV').textContent = SETUP.radius + 1; $('#blocksV').textContent = SETUP.blocks;
  $('#tilesV').textContent = `(타일 ${tiles}개)`;
  $('#variant').value = SETUP.variant;
  $('#radius').closest('label').classList.toggle('hidden', isQuick()); $('#blocks').closest('label').classList.toggle('hidden', isQuick());
  $('#quickInfo').classList.toggle('hidden', !isQuick()); document.body.classList.toggle('quick', isQuick());
  $('#mode').value = SETUP.mode; $('#ff').checked = SETUP.ff; $('#rule').value = SETUP.rule;
  const free = SETUP.rule === 'free';
  $('.teams').classList.toggle('hidden', !free); $('#slotInfo').classList.toggle('hidden', !free);
  $('#exploreInfo').classList.toggle('hidden', free || isQuick());
  const ok = !free || SETUP.teams.every(t => t.length > 0);
  $('#startBtn').disabled = !ok;
  $('#startHint').textContent = ok ? '' : '양 팀에 포켓몬을 1마리 이상 넣어주세요.';
  saveSetup();
}

function openPicker(t, i) {
  picker = { t, i };
  $('#pickSearch').value = '';
  renderPickerGrid('');
  $('#picker').classList.remove('hidden');
  $('#pickSearch').focus();
}
function renderPickerGrid(q) {
  q = q.trim().toLowerCase();
  $('#pickGrid').innerHTML = DATA.pokemon.filter(p => !q || p.ko.includes(q) || p.name.includes(q) || String(p.id) === q)
    .map(p => `<button class="pk" data-id="${p.id}" title="${p.ko}"><img src="${spr(p.id)}" loading="lazy"><span>${p.ko}</span></button>`).join('');
}

function bindSetup() {
  document.addEventListener('click', e => {
    const b = e.target.closest('button[data-act]');
    if (b) {
      const t = +b.dataset.t, i = +b.dataset.i, act = b.dataset.act;
      if (act === 'rand') SETUP.teams[t] = randomTeam(6, SETUP.teams[1 - t]);
      else if (act === 'clear') SETUP.teams[t] = [];
      else if (act === 'del') SETUP.teams[t].splice(i, 1);
      else if (act === 'add') return openPicker(t, SETUP.teams[t].length);
      else if (act === 'change') return openPicker(t, i);
      renderSetup();
    }
    const pk = e.target.closest('#pickGrid .pk');
    if (pk && picker) {
      const dex = +pk.dataset.id;
      SETUP.teams[picker.t][picker.i] = { dex, moves: freeMoves(dex) };
      $('#picker').classList.add('hidden'); picker = null; renderSetup();
    }
  });
  document.addEventListener('change', e => {
    const sel = e.target.closest('select[data-s]');
    if (sel) { SETUP.teams[+sel.dataset.t][+sel.dataset.i].moves[+sel.dataset.s] = sel.value || null; saveSetup(); }
  });
  $('#pickClose').onclick = () => { $('#picker').classList.add('hidden'); picker = null; };
  $('#pickSearch').oninput = e => renderPickerGrid(e.target.value);
  $('#radius').oninput = e => {
    SETUP.radius = +e.target.value - 1;
    SETUP.blocks = Math.round(tileCount(SETUP.radius) * BLOCK_DENSITY);  // 맵이 커지면 블록 수도 비례해서 증가
    renderSetup();
  };
  $('#blocks').oninput = e => { SETUP.blocks = +e.target.value; renderSetup(); };
  $('#mode').onchange = e => { SETUP.mode = e.target.value; saveSetup(); };
  $('#rule').onchange = e => { SETUP.rule = e.target.value; renderSetup(); };
  $('#variant').onchange = e => { SETUP.variant = e.target.value; renderSetup(); };
  $('#ff').onchange = e => { SETUP.ff = e.target.checked; saveSetup(); };
  $('#startBtn').onclick = startGame;
  $('#speed').onchange = e => { SETUP.speed = e.target.value; saveSetup(); if (G) applySpeed(); };
}

// ====================== 게임 상태 ======================
let G = null;
const UI = { mode: 'idle', move: null, item: null, hover: null, walking: null };
const HEX = 34, HSTEP = 13, SZ = 96;   // SZ: 말판의 포켓몬 그림 크기 (그림 파일은 96x96, 둘레 여백 포함)
const hexCenter = t => [HEX * SQ3 * (t.q + t.r / 2), HEX * 1.5 * t.r];
const isHumanTeam = team => SETUP.mode === 'hot' || (SETUP.mode === 'ai' && team === 0);
const isHuman = u => isHumanTeam(u.team);

// ---- 선택 창 (Promise): 사람 플레이어가 고르는 동안 게임이 기다린다 ----
// options: [{label, sub?, color?, disabled?}] -> 선택한 index
function askChoice(title, options, { sub = '', col = false } = {}) {
  return new Promise(resolve => {
    $('#choiceTitle').textContent = title;
    $('#choiceSub').textContent = sub;
    const body = $('#choiceBody');
    body.className = col ? 'col' : '';
    body.innerHTML = options.map((o, i) => `<button data-i="${i}" ${o.disabled ? 'disabled' : ''} ${o.color ? `style="border-left:6px solid ${o.color}"` : ''}>${o.label}${o.sub ? `<small>${o.sub}</small>` : ''}</button>`).join('');
    $('#choice').classList.remove('hidden');
    body.onclick = e => {
      const b = e.target.closest('button[data-i]'); if (!b) return;
      body.onclick = null; $('#choice').classList.add('hidden'); resolve(+b.dataset.i);
    };
  });
}

function log(msg, cls = '') {
  G.log.push({ msg, cls });
  const el = $('#log');
  const d = document.createElement('div');
  d.className = 'l ' + cls; d.textContent = msg; el.appendChild(d); el.scrollTop = el.scrollHeight;
}

async function startGame() {
  $('#setup').classList.add('hidden'); $('#game').classList.remove('hidden');
  const quick = isQuick();
  const board = quick ? makeBoard(QUICK.radius, 0, false) : makeBoard(SETUP.radius, SETUP.blocks);
  const free = SETUP.rule === 'free';
  G = {
    board, units: [], round: 0, order: [], idx: -1, turn: null, log: [], over: false, turnId: 0, busy: true,
    bags: free ? [newBag(2), newBag(2)] : [newBag(0), newBag(0)], ff: SETUP.ff,
    mdecks: {}, pdecks: {}, drawnP: new Set(),
    kos: [0, 0], faintDraws: [0, 0],
    tokens: quick ? null : [0, 0], stats: { cmds: {}, cards: {} },
  };
  UI.mode = 'idle'; UI.move = null; UI.item = null;
  $('#log').innerHTML = '';
  $('#overlay').classList.add('hidden');
  buildDecks(); buildEventDeck(); buildComebackDeck();
  const cvc = SETUP.mode === 'cvc';
  TEAM_NAME.splice(0, 2, cvc ? '컴퓨터 1 (파랑)' : '플레이어 1 (파랑)', cvc ? '컴퓨터 2 (빨강)' : '플레이어 2 (빨강)');
  applySpeed();
  $('#speed').classList.toggle('hidden', !cvc); $('#speed').value = SETUP.speed;
  if (quick) for (const bag of G.bags) bag['full-heal'] = bag['speed-up'] = 0;
  log(`전투 시작! ${quick ? '퀵모드' : '전략모드'} · 맵 ${board.radius + 1}칸(타일 ${board.tiles.size}개)${quick ? '' : `, 높이 블록 ${SETUP.blocks}개`}`, 'info');
  buildSvg();
  const my = G;
  if (quick) {
    await buildQuickParties(free);
    if (G !== my) return;
  } else if (free) {
    SETUP.teams.forEach((tm, team) => tm.forEach((m, i) => spawnUnit(team, m.dex, m.moves, startTile(team, i))));
  } else {
    // 탐험 규칙: 각자 속성 주사위(d20)를 굴리고, 그 속성 덱에서 무작위로 뽑은 1마리로 시작 (서로 겹치지 않는다)
    // 퀵모드처럼 두 팀이 번갈아 뽑아 3마리씩 꼭짓점 6곳에서 시작한다. 이후 탐험으로 6마리까지 늘릴 수 있다.
    log(`두 플레이어가 번갈아 속성 주사위를 굴려 ${QUICK.field}마리씩 정한다!`, 'round');
    for (let i = 0; i < QUICK.field; i++) for (const team of [0, 1]) {
      const dex = await draftPokemon(team, true);   // 후보 3마리 중 1마리를 고른다
      if (G !== my) return;
      const su =spawnUnit(team, dex, freeMoves(dex), startTile(team, i));
      renderBoard(); Cards.renderHand();
      await Cards.reveal({ html: Cards.pokemon(dex, { unit: su }), title: `${TEAM_NAME[team]}의 ${i + 1}번째 포켓몬!`, sub: DEX[dex].ko, color: TEAM_COLOR[team], auto: 1200 });
      if (G !== my) return;
      // 시작 포켓몬의 기술: 속성을 고르고 그 속성 기술 카드 3장 중 1장을 배운다
      log(`${su.ko}이(가) 배울 기술을 찾는다!`, 'info');
      await learnFromTop3(su, await chooseMoveType(su), true);
      if (G !== my) return;
    }
  }
  G.busy = false;
  startRound();
}

// ---- 유닛 / 카드 덱 ----
function spawnUnit(team, dex, moves6, tile) {
  const u = makeUnit(team, dex, moves6, tile);
  G.units.push(u);
  return u;
}
// 유닛 데이터만 만든다 (퀵모드의 대기 포켓몬은 필드 목록에 넣지 않는다)
function makeUnit(team, dex, moves6, tile) {
  if (isQuick()) { const basic = startMoves(dex); moves6 = moves6.map((m, i) => (m && quickUseless(m) ? (basic[i] && !quickUseless(basic[i]) ? basic[i] : null) : m)); }
  const d = DEX[dex], st = makeStats(dex);
  const u = {
    id: G.units.length, team, dex, ko: d.ko, types: d.types, stats: st, hp: st.hp, q: tile.q, r: tile.r,
    slots: SLOT_KIND.map((_, i) => (moves6[i] ? { id: moves6[i] } : null)),  // 슬롯 4칸 (0,1 공격 / 2,3 변화)
    status: null, slpT: 0, cnf: 0, stages: {}, alive: true, ab: abilityOf(dex),
    born: G.round || 0,   // 필드에 나온 라운드 (3라운드가 지나면 자동 진화)
    starter: !G.units.some(x => x.team === team),   // 팀의 시작 포켓몬 (표시용. 탐험 권한은 explorerOf = 살아 있는 첫 포켓몬)
  };
  syncMoves(u);
  G.drawnP.add(EXP.root[dex] || dex);   // 이 계열의 기본 단계는 이제 카드 덱에서 다시 나오지 않는다 (진화해도 마찬가지)
  return u;
}
const syncMoves = u => { u.moves = u.slots.filter(Boolean); };

function buildDecks() {
  for (const t of TYPE_DIE) { G.mdecks[t] = []; G.pdecks[t] = []; }
  [...MOVE_DECK].filter(id => !(isQuick() && quickUseless(id))).forEach(id => G.mdecks[MOVES[id].type].push(id));
  EXP.basic.forEach(id => DEX[id].types.forEach(t => G.pdecks[t].push(id)));  // 2속성 포켓몬은 두 덱에 모두 들어 있고, 뽑히면 둘 다에서 빠진다
  for (const t of TYPE_DIE) { shuffle(G.mdecks[t]); shuffle(G.pdecks[t]); }
}
// 실물 카드처럼: 가져간 기술 카드는 다시 나오지 않는다. 뽑았지만 고르지 않은 카드만 덱 맨 아래로 돌아간다
function drawMove(t) {
  return G.mdecks[t].pop() || null;  // 덱의 맨 위부터
}
const pokemonLeft = t => G.pdecks[t].some(id => !G.drawnP.has(id));
function drawPokemon(t) {
  const d = G.pdecks[t];
  while (d.length) { const id = d.pop(); if (!G.drawnP.has(id)) { G.drawnP.add(id); return id; } }
  return null;
}

// ---- 배울 기술의 속성 고르기 (시작 · 기술 · 기술 보급소 · 기술 교본 공통) ----
// 사람은 18종 중에서 고르고(덱에 카드가 없는 속성은 비활성), 컴퓨터는 자속 보정을 받는 자기 속성을 고른다.
async function chooseMoveType(u, title) {
  const has = t => G.mdecks[t].length > 0;
  let type;
  if (isHumanTeam(u.team)) {
    const i = await askChoice(title || `${u.ko}: 배우고 싶은 기술의 속성을 고르세요`, TYPE_DIE.map(t => ({ label: TYPE_KO[t], color: TYPE_COLOR[t], disabled: !has(t) })), { sub: `${u.ko}의 속성: ${u.types.map(t => TYPE_KO[t]).join(' · ')}` });
    type = TYPE_DIE[i];
  } else {
    const own = u.types.filter(has);
    type = own.length ? own[rnd(0, own.length - 1)] : TYPE_DIE.find(has) || u.types[0];
  }
  log(`${TEAM_NAME[u.team]}: ${u.ko}이(가) 배울 기술의 속성으로 ${TYPE_KO[type]}을(를) 골랐다.`, 'info');
  return type;
}

// ---- 속성 주사위 (d20): 1~18 속성, 19 다시 굴리기, 20 속성 선택 ----
// valid: 쓸 수 있는 속성 집합 (해당 속성 카드가 없으면 다시 굴린다)
async function rollTypeD20(team, valid, unit) {
  const my = G, who = TEAM_NAME[team];
  let rerolls = unit && ab(unit) === '통찰' ? 1 : 0;
  for (let i = 0; i < 80; i++) {
    DiceFx.manual = isHumanTeam(team);
    const d = rnd20();
    if (d <= TYPE_DIE.length) {
      const t = TYPE_DIE[d - 1];
      if (valid.has(t)) {
        await DiceFx.type(d, who, `d20 = ${d} → ${TYPE_KO[t]}`); log(`🎲 속성 주사위 d20=${d} → ${TYPE_KO[t]}`, 'info');
        if (rerolls > 0 && isHumanTeam(team) && (await askChoice(`${TYPE_KO[t]} 속성! 「통찰」로 속성 주사위를 다시 굴릴까요?`, [{ label: '그대로' }, { label: '다시 굴리기' }])) === 1) { rerolls--; abShow(unit, '통찰'); continue; }
        return t;
      }
      DiceFx.manual = isHumanTeam(team);
      await DiceFx.type(d, who, `d20 = ${d} → ${TYPE_KO[t]} (카드 없음, 다시)`);
      log(`🎲 d20=${d} → ${TYPE_KO[t]} (해당 속성은 없어서 다시 굴림)`, 'info');
      continue;
    }
    if (d === 19) { DiceFx.manual = isHumanTeam(team); await DiceFx.type(d, who, 'd20 = 19 → 다시 굴리기'); log('🎲 d20=19 → 다시 굴리기', 'info'); continue; }
    DiceFx.manual = isHumanTeam(team);
    await DiceFx.type(d, who, 'd20 = 20 → 원하는 속성 선택!');
    log('🎲 d20=20 → 원하는 속성을 고른다!', 'good');
    const types = TYPE_DIE.filter(t => valid.has(t));
    if (!isHumanTeam(team)) { const t = types[rnd(0, types.length - 1)]; log(`컴퓨터가 ${TYPE_KO[t]} 속성을 골랐다.`, 'info'); return t; }
    const idx = await askChoice('속성 주사위 20! 원하는 속성을 고르세요', types.map(t => ({ label: TYPE_KO[t], color: TYPE_COLOR[t] })));
    log(`${TEAM_NAME[team]}: ${TYPE_KO[types[idx]]} 속성을 골랐다.`, 'info');
    return types[idx];
  }
  return [...valid][0];
}

function unitMoves(u) {
  const base = u.moves;
  if (base.every(m => MOVES[m.id].cls === 'status')) return [...base, { id: 'struggle', virtual: true }];
  return base;
}
const mvOf = slot => MOVES[slot.id];
const alive = team => G.units.filter(u => u.alive && (team == null || u.team === team));
// 탐험 권한: 팀에서 살아 있는 첫 포켓몬(시작 포켓몬이 쓰러지면 그다음 포켓몬). 나머지는 탐험 대신 특수 이벤트 카드를 뽑는다.
const explorerOf = team => G.units.find(x => x.team === team && x.alive);
const canExplore = u => canFindPokemon(u.team);   // 새 동료를 더 데려올 수 있으면 포켓몬 탐험, 아니면 이벤트 카드
const teamActed = team => (isQuick() ? !G.teamActed || G.teamActed[team] : !!(G.turn && G.turn.cmd) || G.tokens[team] < 1);
const unitAt = (q, r) => G.units.find(u => u.alive && u.q === q && u.r === r);

const SLEEP_TURNS = 2;    // 잠듦·얼음으로 쉬는 차례의 최댓값
const EVOLVE_ROUNDS = 3;   // 필드 위에 이 라운드 수 이상 있었던 포켓몬은 자동으로 진화한다
const rollOrder = () => alive().map(u => [u, effSpeed(u) + Math.random() * 0.5]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
function startRound() {
  beginRound();
}
const shrinksAt = round => !isQuick() && round > 1 && (round - 1) % SHRINK_EVERY === 0 && G.board.radius > SHRINK_MIN;
const shrinkSoon = () => shrinksAt(G.round + 1);
// 바깥 고리를 없애고, 그 위에 있던 포켓몬은 가장 가까운 안쪽 빈 칸으로 옮긴다
function shrinkMap() {
  shrinkBoard(G.board);
  const center = { q: 0, r: 0 };
  for (const u of alive(0).concat(alive(1))) {
    if (G.board.tiles.has(key(u.q, u.r))) continue;
    const spot = [...G.board.tiles.values()].filter(t => !t.obs && !unitAt(t.q, t.r))
      .sort((a, b) => hexDist(a, u) - hexDist(b, u) || hexDist(a, center) - hexDist(b, center))[0];
    u.q = spot.q; u.r = spot.r; log(`${u.ko}은(는) 무너지는 외곽에서 안쪽으로 밀려났다.`, 'move');
  }
  log(`🌋 맵의 바깥 1칸이 사라졌다! (중심에서 ${G.board.radius + 1}칸)`, 'round');
  fitBounds(); MINI.board = null; applyCam();
}
function beginRound() {
  const my = G;
  G.round++;
  G.teamActed = [false, false];   // 퀵모드: 플레이어 행동은 팀마다 라운드당 1회 (전략모드는 작전 토큰)
  if (shrinksAt(G.round)) shrinkMap();
  tacticsRound();
  G.order = rollOrder();
  G.idx = -1;
  abRoundStart();
  log(`── ${G.round}라운드 ──`, 'round');
  const due = G.units.some(u => u.alive && G.round - u.born >= EVOLVE_ROUNDS && evolutionsOf(u.dex).length);
  if (!due) return nextTurn();
  G.busy = true; renderAll();
  autoEvolve().catch(e => console.error(e)).then(() => {
    if (G !== my) return;
    G.busy = false; G.order = rollOrder(); G.idx = -1; renderAll();
    nextTurn();
  });
}

// 자동 진화: 라운드가 시작될 때 필드에 3라운드 이상 있었던 포켓몬이 진화한다 (진화 후 다시 3라운드)
async function autoEvolve() {
  const my = G;
  for (const u of G.units.slice()) {
    if (G !== my || G.over) return;
    if (!u.alive || G.round - u.born < EVOLVE_ROUNDS) continue;
    const opts = evolutionsOf(u.dex); if (!opts.length) continue;
    let to = opts[0];
    if (u.dex === EEVEE) to = opts[rnd(0, opts.length - 1)];   // 이브이의 첫 진화는 무작위
    else if (opts.length > 1) {
      if (isHumanTeam(u.team)) {
        const i = await askChoice(`${u.ko}이(가) 진화한다! 진화 형태를 고르세요`, opts.map(id => ({ label: DEX[id].ko, color: TYPE_COLOR[DEX[id].types[0]], sub: `HP ${hpOf(id)} · 명중 ${sg(BG[id].attack)} · 방어 ${sg(BG[id].defense)} · 스피드 ${sg(BG[id].speed)}` })), { col: true });
        to = opts[i];
      } else to = opts[rnd(0, opts.length - 1)];
    }
    if (G !== my) return;
    await playEvolution(u, to);
  }
}
// 진화 연출(화면 가운데) + 실제 진화 처리
async function playEvolution(u, to) {
  const from = u.dex, my = G;
  centerOn(u);
  log(`✨ ${u.ko}의 모습이...!`, 'good');
  await Cards.evolve(from, to, { onFlash: () => { evolveUnit(u, to); renderAll(); } });
  if (G !== my) return;
  u.born = G.round;
  Fx.evolve(u);
  await sleep(500);
  if (G !== my || isMega(to)) return;
  const had = SPECIAL.signature[from] || [];
  for (const id of signatureOf(to, (SPECIAL.signature[to] || []).filter(m => !had.includes(m)))) {   // 진화하면서 생긴 전용기를 배운다
    if (u.slots.some(s => s && s.id === id)) continue;
    log(`${u.ko}이(가) 전용기 「${MOVES[id].ko}」을(를) 떠올렸다!`, 'good');
    await learnMove(u, id);
    if (G !== my) return;
  }
}

// 탐험으로 얻은 새 포켓몬은 영입 시점에 살아 있던 상대 포켓몬이 모두 한 번씩 행동한 뒤에야 첫 턴을 얻는다.
function isWaiting(u) {
  if (!u.waitFor) return false;
  for (const e of u.waitFor) if (!e.alive) u.waitFor.delete(e);
  if (!u.waitFor.size) { u.waitFor = null; return false; }
  return true;
}

function nextTurn() {
  if (G.over) return;
  G.idx++;
  while (G.idx < G.order.length) {
    const w = G.order[G.idx];
    if (!w.alive || w.benched) { G.idx++; continue; }
    if (!isWaiting(w)) break;
    // 기다리는 상대가 모두 이번 라운드 뒤쪽에 남아 있으면, 마지막 상대 바로 뒤로 차례를 미룬다 (라운드를 통째로 쉬지 않게)
    const at = [...w.waitFor].map(e => G.order.indexOf(e, G.idx + 1));
    if (at.every(i => i > 0)) { G.order.splice(G.idx, 1); G.order.splice(Math.max(...at), 0, w); }
    else G.idx++;
  }
  if (G.idx >= G.order.length) return startRound();
  const u = G.order[G.idx];
  G.units.forEach(w => { if (w.waitFor) w.waitFor.delete(u); });  // 이 유닛이 한 번 행동 → 대기 중인 새 포켓몬의 조건 하나 충족
  G.turnId++;
  G.turnAt = Date.now();
  abTurnStart(u);
  if (isHuman(u)) { Sfx.play('turn'); Sfx.cry(u.dex, .15); }
  const mp = Math.max(1, movePoints(u));
  G.turn = { unit: u, moveLeft: mp, moveMax: mp, acted: false, skipped: false, ended: false, id: G.turnId };
  UI.mode = 'move'; UI.move = null; UI.item = null;
  centerOn(u);
  let skip = false;
  if (u.status === 'slp' || u.status === 'frz') {   // 최대 2턴: 첫 차례는 무조건 쉬고, 그다음 차례에 20%로 풀린다 (slpT = 남은 쉬는 차례)
    const slp = u.status === 'slp';
    if (u.slpT <= 0 || (u.slpT === SLEEP_TURNS - 1 && chance(20, slp ? '잠 깨기' : '해동'))) {
      u.status = null; u.slpT = 0; log(slp ? `${u.ko}은(는) 눈을 떴다!` : `${u.ko}의 얼음이 녹았다!`, 'good');
    } else { u.slpT--; log(slp ? `${u.ko}은(는) 쿨쿨 잠들어 있다.` : `${u.ko}은(는) 얼어서 움직일 수 없다!`); skip = true; }
  } else if (u.status === 'par' && chance(25, '마비')) {
    log(`${u.ko}은(는) 몸이 저려서 움직일 수 없다!`); skip = true;
  }
  if (u.bound) { u.bound = false; log(`${u.ko}은(는) 속박의 사슬에 묶여 움직일 수 없다!`); skip = true; }
  if (u.cnf > 0) { u.cnf--; if (u.cnf === 0) log(`${u.ko}의 혼란이 풀렸다.`, 'good'); }
  if (skip) { G.turn.skipped = true; G.turn.moveLeft = 0; G.turn.acted = true; UI.mode = 'idle'; }
  renderAll();
  if (skip) { const id = G.turnId, my = G; sleep(1000).then(() => G === my && G.turnId === id && endTurn()); return; }
  if (!isHuman(u)) runAI(u, G.turnId);
}

function endTurn() {
  if (G.over || G.turn.ended) return;
  G.turn.ended = true;
  const u = G.turn.unit;
  abTurnEnd(u);   // 독·화상 피해와 특성에 의한 턴 종료 효과
  checkFaints();
  if (G.over) return renderAll();
  UI.mode = 'idle';
  const faints = !isQuick() && (G.faintDraws[0] || G.faintDraws[1]);   // 쓰러진 쪽은 역전 카드를 받는다
  if (faints || needReinforce()) {   // 쓰러진 쪽의 이벤트 카드, 쓰러진 자리에 대기 포켓몬을 내보낸 뒤 다음 차례
    const my = G; G.busy = true; renderAll();
    return void (async () => {
      if (faints) await runFaintDraws();
      if (G !== my || G.over) return;
      if (needReinforce()) await reinforce();
    })().catch(e => console.error(e)).then(() => { if (G !== my) return; G.busy = false; nextTurn(); });
  }
  nextTurn();
}

// ====================== 행동 ======================
function doMove(u, k) {
  const reach = reachable(G.board, G.units, u, G.turn.moveLeft);
  const r = reach.get(k);
  if (!r || r.cost === 0) return false;
  const t = G.board.tiles.get(k);
  const path = [];   // 지나가는 칸 (출발 칸 → 도착 칸)
  for (let c = k; c; c = reach.all.get(c).prev) path.unshift(G.board.tiles.get(c));
  u.q = t.q; u.r = t.r; G.turn.moveLeft -= r.cost;
  return walk(u, path);   // 걷는 모션이 끝나면 resolve
}

// 말 위치(규칙)는 이미 도착 칸이고, 화면에서만 한 칸씩 걸어간다. 걷는 동안은 조작을 막는다.
async function walk(u, path) {
  const follow = !isHuman(u) && Settings.get('view.followAI') && Settings.get('view.focus');   // 컴퓨터가 움직이면 화면이 따라간다
  if (!DiceFx.enabled || DiceFx.fast || path.length < 2) { Sfx.play('move'); if (follow) centerOn(u); renderAll(); return true; }
  const my = G, wasBusy = G.busy, STEP = 230;
  const pt = t => { const [x, y] = hexCenter(t); return [x, y - t.h * HSTEP]; };
  const hpR = u.hp / u.stats.hp, by = -SZ * 0.72;
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  g.setAttribute('class', 'walker'); g.style.pointerEvents = 'none';
  g.innerHTML = `<ellipse cx="0" cy="6" rx="26" ry="11" fill="${TEAM_COLOR[u.team]}" opacity=".55" stroke="${TEAM_COLOR[u.team]}" stroke-width="2"/>
    <g class="body"><image href="${spr(u.dex)}" x="${-SZ / 2}" y="${by}" width="${SZ}" height="${SZ}" style="image-rendering:pixelated"/>
    <rect x="-20" y="${by + SZ * .14}" width="40" height="6" rx="2" fill="#111" opacity=".8"/>
    <rect x="-19" y="${by + SZ * .14 + 1}" width="${38 * hpR}" height="4" rx="1.5" fill="${hpR > .5 ? '#4ade80' : hpR > .2 ? '#facc15' : '#ef4444'}"/></g>`;
  const body = g.querySelector('.body');
  const place = ([x, y], hop) => { g.setAttribute('transform', `translate(${x} ${y})`); body.setAttribute('transform', `translate(0 ${-hop})`); };
  G.busy = true; UI.walking = u;
  place(pt(path[0]), 0); $('#gFloat').appendChild(g); renderAll();
  if (follow) CAM.anim++;
  try {
    for (let i = 1; i < path.length && G === my; i++) {
      const a = pt(path[i - 1]), b = pt(path[i]), height = 10 + Math.abs(path[i].h - path[i - 1].h) * 8;
      Sfx.play('move');
      await new Promise(done => {
        const t0 = performance.now();
        const step = () => {
          const k = Math.min(1, (performance.now() - t0) / STEP);
          const x = a[0] + (b[0] - a[0]) * k, y = a[1] + (b[1] - a[1]) * k;
          place([x, y], Math.sin(Math.PI * k) * height);   // 칸마다 한 번 폴짝
          if (follow && CAM.full) { CAM.cx += (x - CAM.cx) * .15; CAM.cy += (y - CAM.cy) * .15; applyCam(); }
          if (k < 1 && G === my) setTimeout(step, 16); else done();
        };
        step();
      });
    }
  } finally {
    g.remove(); UI.walking = null;
    if (G === my) { G.busy = wasBusy; renderAll(); }
  }
  return true;
}

function float(u, text, cls, dy = 0) {
  const t = G.board.tiles.get(key(u.q, u.r)); if (!t) return;
  const [cx, cy] = hexCenter(t);
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'text');
  el.setAttribute('x', cx); el.setAttribute('y', cy - t.h * HSTEP - SZ * 0.6 - dy);
  el.setAttribute('class', 'float ' + cls); el.textContent = text;
  el.addEventListener('animationend', () => el.remove());
  $('#gFloat').appendChild(el);
}
function flash(tiles, type) {
  const g = $('#gFloat');
  tiles.forEach(t => {
    const [cx, cy] = hexCenter(t);
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
    p.setAttribute('points', corners(cx, cy - t.h * HSTEP).map(c => c.join(',')).join(' '));
    p.setAttribute('class', 'flash'); p.style.fill = TYPE_COLOR[type] || '#fff';
    p.addEventListener('animationend', () => p.remove());
    g.insertBefore(p, g.firstChild);
  });
}

function applyAilment(t, a, quiet, src) {
  if (!t.alive) return false;
  if (isQuick() && !QUICK.ailments.includes(a)) { if (!quiet) log(`퀵모드에는 ${a === 'cnf' ? '혼란' : ST_KO[a]} 상태가 없다.`); return false; }
  if (abBlocksAilment(t, a, src)) { if (!quiet) log(`${t.ko}의 「${ab(t, src)}」로 효과가 없었다.`, 'good'); return false; }
  if (a === 'cnf') {
    if (t.cnf > 0) return false;
    t.cnf = rnd(2, 3); log(`${t.ko}은(는) 혼란에 빠졌다!`, 'info'); float(t, '혼란', 'st'); Fx.status(t, 'cnf'); return true;
  }
  const imm = IMMUNE[a];
  if (t.status || (imm && [].concat(imm).some(x => t.types.includes(x)))) { if (!quiet) log(`${t.ko}에게는 효과가 없었다.`); return false; }
  t.status = a; if (a === 'slp' || a === 'frz') t.slpT = SLEEP_TURNS;
  log(`${t.ko}은(는) ${ST_KO[a]} 상태가 되었다!`, 'info'); float(t, ST_KO[a], 'st'); Fx.status(t, a);
  abAfterAilment(t, a, src);
  return true;
}
function applyStage(u, st, c, src) {
  c = abStageFilter(u, st, c, src);
  if (c === 'blocked') return;
  const cur = u.stages[st] || 0, nv = Math.max(-6, Math.min(6, cur + c));
  if (nv === cur) { log(`${u.ko}의 ${STAT_KO[st]}은(는) 더 이상 ${c > 0 ? '오르' : '내려가'}지 않는다!`); return; }
  u.stages[st] = nv;
  log(`${u.ko}의 ${STAT_KO[st]}이(가) ${Math.abs(c) > 1 ? '크게 ' : ''}${c > 0 ? '올랐다' : '떨어졌다'}!`, c > 0 ? 'good' : 'info');
  float(u, `${STAT_KO[st]}${c > 0 ? '▲' : '▼'}`, c > 0 ? 'good' : 'st'); Fx.stat(u, c > 0);
  abAfterStage(u, c, src);
}
function heal(u, n) {
  const g = Math.min(n, u.stats.hp - u.hp);
  if (g <= 0) { log(`${u.ko}의 HP는 이미 가득하다.`); return 0; }
  u.hp += g; log(`${u.ko}은(는) HP를 ${g} 회복했다!`, 'good'); float(u, `+${g}`, 'good'); Fx.heal(u); return g;
}
function checkFaints() {
  for (const u of G.units) {
    if (u.alive && u.hp <= 0) {
      u.hp = 0; u.alive = false; log(`${u.ko}은(는) 쓰러졌다!`, 'faint'); Fx.faint(u);
      if (G.kos) G.kos[1 - u.team]++;
      if (!isQuick()) G.faintDraws[u.team]++;   // 쓰러진 쪽은 이번 턴이 끝날 때 역전 카드를 받는다
    }
  }
  for (const t of [0, 1]) {
    const koWin = isQuick() && G.kos[1 - t] >= Math.min(QUICK.koWin, G.partySize[t]);   // 전략모드는 상대를 모두 쓰러뜨려야 승리
    if (koWin || (alive(t).length === 0 && !benchOf(t).length)) {
      G.over = true;
      const win = 1 - t;
      log(`${TEAM_NAME[win]} 승리!`, 'round');
      setTimeout(() => {
        $('#overlayText').textContent = `${TEAM_NAME[win]} 승리! (${G.round}라운드 · 쓰러뜨린 수 ${G.kos[0]} : ${G.kos[1]})`; Sfx.play('victory');
        $('#overlay').classList.remove('hidden');
      }, 600);
      break;
    }
  }
}

function hitTarget(user, t, mv) {
  const f = mv.fx || {}, mt = abMoveType(user, mv), U = ab(user), D = ab(t, user);
  if (user.team === t.team && user !== t && D === '텔레파시') { log(`${t.ko}은(는) 「텔레파시」로 아군의 공격을 피했다!`, 'good'); abShow(t, D); return; }
  if (abBlockByName(user, t, mv)) { abShow(t, D); return; }
  if (abAbsorb(user, t, mv, mt)) return;
  const rage = G.turn.rage && user === G.turn.unit && mv.cls !== 'status';   // 분노의 일격: 필중 + 피해 2배
  Dice.twice = !!(G.turn.double && user === G.turn.unit);
  const hit = rage || chance(hitChance(user, t, mv) * 100, '명중');
  Dice.twice = false;
  if (!hit) { log(`${t.ko}에게는 맞지 않았다!`); float(t, 'MISS', 'st'); Sfx.play('miss'); return; }
  if (mv.cls !== 'status') {
    let total = 0, eff = typeMult(mt, t.types), crits = 0, n = 1;
    const dice = [];
    if (f.hits) n = U === '스킬링크' ? f.hits[1] : rnd(f.hits[0], f.hits[1]);
    if (eff === 0) { log(`${t.ko}에게는 효과가 없는 것 같다...`); float(t, '무효', 'st'); return; }
    if (abShield(t, user)) return;
    if (f.ohko) { total = t.hp; log('일격필살!', 'dmg'); }
    else {
      for (let i = 0; i < n; i++) {
        const crit = !f.fixed && !abImmuneCrit(t, user) && chance(critChance(mv, user) * 100, '급소');
        if (crit) crits++;
        const r = calcDamage(user, t, mv, { crit, roll: true });
        total += r.dmg;
        if (r.bonus) dice.push(r.bonus.face === '0' ? '0' : `${r.bonus.face}${Math.abs(r.bonus.delta)}(d20=${r.bonus.d20})`);
      }
    }
    if (rage) total *= 2;
    if (t.veil && total > 0) { t.veil = false; log(`${t.ko}의 수호의 장막이 공격을 막았다!`, 'good'); float(t, '무효', 'st'); return; }
    total = Math.min(total, t.hp);
    if (D === '옹골참' && t.hp === t.stats.hp && total >= t.hp) {   // HP가 가득이면 한 번에 쓰러지지 않고 HP 6이 남는다
      total = t.hp - Math.min(6, t.hp - 1); abShow(t, D); log(`${t.ko}은(는) 「옹골참」으로 버텼다!`, 'good');
    }
    t.hp -= total;
    let msg = `${t.ko}에게 ${total} 피해`;
    if (n > 1) msg += ` (${n}회)`;
    if (eff > 1) msg += ' — 효과가 굉장했다!'; else if (eff < 1) msg += ' — 효과가 별로인 듯하다...';
    if (crits) msg += ' 급소에 맞았다!';
    if (dice.length) msg += ` 🎲보너스 ${dice.join(', ')}`;
    log(msg, 'dmg');
    float(t, `-${total}`, 'dmg');
    Fx.hit(t, crits ? 1.8 : eff > 1 ? 1.4 : eff < 1 ? .7 : 1);
    if (crits) float(t, '급소!', 'crit', 24); else if (eff > 1) float(t, '효과 굉장!', 'good', 24); else if (eff < 1) float(t, '별로…', 'st', 24);
    if (f.drain && user.alive) heal(user, Math.max(1, Math.floor(total * f.drain / 100)));
    if (f.recoil && U !== '돌머리' && U !== '매직가드') {
      const rc = Math.max(1, Math.floor(total * f.recoil / 100));
      user.hp = Math.max(0, user.hp - rc); log(`${user.ko}은(는) 반동으로 ${rc} 피해!`, 'dmg'); float(user, `-${rc}`, 'dmg');
    }
    const grace = U === '하늘의은총' ? 2 : 1;
    const noEffect = D === '인분' || (U === '우격다짐' && (f.ailment || (f.stats && f.statTarget !== 'self')));
    const selfStats = () => {   // 쓴 쪽의 능력 변화. selfOnce 기술은 여럿을 맞혀도 한 번만
      if (f.selfOnce) { if (user.selfDropTurn === G.turnId) return; user.selfDropTurn = G.turnId; }
      f.stats.forEach(([s, c]) => applyStage(user, s, c));
    };
    if (t.hp > 0) {
      if (!noEffect) {
        if (f.ailment && chance(Math.min(100, f.ailChance * grace), '상태이상')) applyAilment(t, f.ailment, true, user);
        if (f.stats && chance(Math.min(100, (f.statChance || 100) * grace), '능력 변화')) { if (f.statTarget === 'self') selfStats(); else f.stats.forEach(([s, c]) => applyStage(t, s, c, user)); }
      } else {
        if (D === '인분') { log(`${t.ko}의 「인분」으로 추가 효과를 받지 않았다!`, 'good'); abShow(t, D); }
        if (f.stats && f.statTarget === 'self') selfStats();
      }
    } else if (f.stats && f.statTarget === 'self') selfStats();
    if (mv.contact && t.hp > 0) knockback(user, t);   // 돌진 기술: 맞은 상대는 1칸 밀려난다
    abAfterHit(user, t, mv, total, crits > 0);
  } else {
    // 변화 기술: 매직미러는 라운드마다 1회 반사
    if (D === '매직미러' && !t.mmUsed && user !== t) {
      t.mmUsed = true; log(`${t.ko}의 「매직미러」! ${mv.ko}이(가) ${user.ko}에게 반사되었다!`, 'good'); abShow(t, D);
      if (f.ailment) applyAilment(user, f.ailment, false, t);
      if (f.stats) f.stats.forEach(([s, c]) => applyStage(user, s, c, t));
      return;
    }
    if (f.ailment) applyAilment(t, f.ailment, false, user);
    if (f.stats) f.stats.forEach(([s, c]) => applyStage(t, s, c, user));
  }
}
// 넉백: 공격자에서 멀어지는 방향으로 1칸. 뒤가 막혀 있으면(지형지물·다른 포켓몬·맵 끝) 밀려나지 않는다.
function knockback(user, t) {
  const d = dirToward(user, t); if (d == null) return;
  const nq = t.q + DIRS[d][0], nr = t.r + DIRS[d][1], tile = G.board.tiles.get(key(nq, nr));
  if (!tile || tile.obs || unitAt(nq, nr)) { log(`${t.ko}은(는) 뒤가 막혀 밀려나지 않았다.`); return; }
  t.q = nq; t.r = nr; log(`💥 ${t.ko}은(는) 1칸 밀려났다!`, 'move'); float(t, '넉백', 'st');
}
async function resolveMove(user, idx, aim) {
  if (G.busy) return;
  const my = G, slot = unitMoves(user)[idx], mv = mvOf(slot);
  G.busy = true;
  G.turn.acted = true;
  UI.mode = 'idle'; renderPanel();
  log(`${user.ko}의 ${mv.ko}!`, 'move');
  if (user.cnf > 0 && chance(35, '혼란')) {
    const d = Math.max(1, Math.floor(user.stats.hp / 8));
    user.hp = Math.max(0, user.hp - d); log(`${user.ko}은(는) 혼란스러워서 자기 자신을 공격했다! (-${d})`, 'dmg'); float(user, `-${d}`, 'dmg');
    checkFaints(); G.busy = false; return finishAction();
  }
  const f = mv.fx || {};
  if (f.selfDestruct && G.units.some(x => x.alive && ab(x) === '습기' && hexDist(x, user) <= 3)) { log('「습기」 때문에 자폭 기술이 막혔다!', 'good'); G.busy = false; return finishAction(); }
  let tiles = areaTiles(G.board, user, mv, aim);
  if (mv.contact) {   // 돌진: 경로의 첫 유닛 바로 앞까지 대시한 뒤 그 상대만 공격
    const hitIdx = tiles.findIndex(t => G.units.some(x => x.alive && x !== user && x.q === t.q && x.r === t.r));
    const tg = hitIdx >= 0 ? G.units.find(x => x.alive && x !== user && x.q === tiles[hitIdx].q && x.r === tiles[hitIdx].r) : null;
    if (tg && (tg.team !== user.team || G.ff)) {
      // 대상 바로 앞 칸 (높이 때문에 중간 칸이 사거리에서 빠져도 대상에게 붙는다)
      const dest = G.board.tiles.get(key(tg.q - DIRS[aim][0], tg.r - DIRS[aim][1]));
      if (dest && !(dest.q === user.q && dest.r === user.r)) {
        const from = G.board.tiles.get(key(user.q, user.r));
        user.q = dest.q; user.r = dest.r;
        log(`${user.ko}은(는) ${tg.ko} 앞으로 돌진했다!`, 'move');
        renderAll();
        if (typeof Fx.dash === 'function') await Fx.dash(from, dest);
      }
      tiles = [tiles[hitIdx]];
    } else tiles = [];
  }
  const ks0 = new Set(tiles.map(t => key(t.q, t.r)));
  let targets0 = mv.shape === 'self' ? [] : G.units.filter(x => x.alive && x !== user && ks0.has(key(x.q, x.r)));
  if (mv.cls === 'status' || !G.ff) targets0 = targets0.filter(x => x.team !== user.team);
  // 기술 연출(배틀 화면 또는 맵 이펙트)이 끝난 뒤에 결과(피해·효과)를 적용한다
  const battle = Settings.get('view.battle') && DiceFx.enabled && !DiceFx.fast;
  if (battle) await Battle.play(user, mv, targets0);
  else await Fx.cast(user, mv, tiles, targets0);
  if (G !== my || G.over) return Battle.close();
  flash(tiles, mv.type);
  if (mv.shape === 'self') {
    if (f.heal) heal(user, Math.floor(user.stats.hp * f.heal / 100));
    if (f.selfAilment) { user.status = null; applyAilment(user, f.selfAilment, true); if (user.slpT) user.slpT = SLEEP_TURNS; }
    if (f.stats) f.stats.forEach(([s, c]) => applyStage(user, s, c));
  } else {
    const ks = new Set(tiles.map(t => key(t.q, t.r)));
    let targets = G.units.filter(x => x.alive && x !== user && ks.has(key(x.q, x.r)));
    if (mv.cls === 'status' || !G.ff) targets = targets.filter(x => x.team !== user.team);
    if (!targets.length) log('…하지만 아무도 맞지 않았다!');
    // 명중 주사위를 직접 굴리는 설정이면 대상마다 주사위를 누른 뒤 판정한다 (끝날 때까지 다른 조작 금지)
    const manualHit = isHumanTeam(user.team) && DiceFx.enabled && !DiceFx.fast && !Settings.get('dice.hit');
    for (const t of targets) {
      if (manualHit && !(G.turn.rage && mv.cls !== 'status')) {
        let v = rnd20(); const need = Math.round(hitChance(user, t, mv) * 100 / 5);
        DiceFx.manual = true; await DiceFx.hitRoll(v, need, `${user.ko} → ${t.ko}${G.turn.double ? ' (1번째)' : ''}`);
        if (G !== my) return Battle.close();
        if (G.turn.double && v < 21 - need) {   // 더블: 첫 번째가 빗나가면 한 번 더
          const w = rnd20(); DiceFx.manual = true; await DiceFx.hitRoll(w, need, `${user.ko} → ${t.ko} (2번째)`);
          if (G !== my) return Battle.close();
          v = Math.max(v, w);
        }
        Dice.forced = v;
      }
      hitTarget(user, t, mv); Dice.forced = null;
    }
    if (mv.cls !== 'status') G.turn.rage = false;
    G.turn.double = false;
    G.busy = false;
    if (f.selfDestruct) { user.hp = 0; }
  }
  checkFaints();
  abAfterAction(user, mv);
  if (battle) { await Battle.finish(); if (G !== my) return; }
  G.busy = false;
  finishAction();
}
function finishAction() {
  UI.mode = G.turn.moveLeft > 0 ? 'move' : 'idle'; UI.move = null;
  renderAll();
}

// ---- 도구 (행동을 소모하지 않음) ----
// 능력 등급은 최대 +3까지만 오른다
const buffRoom = (t, st) => ({ atk: effAttack, def: effDefense, spe: effSpeed }[st])(t) < 3;
const itemUsable = (itemId, t) => {
  const it = ITEMS[itemId];
  return it.heal ? t.hp < t.stats.hp : it.cure ? !!(t.status || t.cnf) : it.evolve ? stoneTargets(t.dex).length > 0 : it.buff ? buffRoom(t, it.buff[0]) : false;
};
const itemTargets = u => alive(u.team).filter(a => hexDist(a, u) <= CFG.ITEM_RANGE);

function evolveUnit(u, to) {
  const from = u.ko, st = makeStats(to), d = DEX[to], changing = isEeveelution(u.dex);
  if (u.eevee) {   // 형태를 바꾼 이브이: 그 형태의 원래 HP 에 바꾼 횟수만큼 50 을 더하고, 쌓인 능력 등급을 더한다
    st.hp = eeveeHp(to, u.eevee.changes);
    for (const k in u.eevee.bonus) st[k] = Math.min(3, st[k] + u.eevee.bonus[k]);
  }
  const gain = Math.max(0, st.hp - u.stats.hp);
  u.dex = to; u.ko = d.ko; u.types = d.types; u.stats = st; u.ab = abilityOf(to); u.statBackup = null; u.hp = Math.min(st.hp, u.hp + gain);
  const word = isMega(to) ? '메가진화' : changing ? '변화' : '진화';
  log(`${from}은(는) ${d.ko}(으)로 ${word}했다!`, 'good'); float(u, word + '!', 'good');
  flash([G.board.tiles.get(key(u.q, u.r))], 'psychic');
}

async function useItem(user, itemId, target) {
  const it = ITEMS[itemId];
  if (G.busy || G.bags[user.team][itemId] <= 0 || !itemUsable(itemId, target)) return;
  const lock = itemLocked(user, itemId); if (lock) { log(lock + '.', 'info'); return; }
  G.busy = true;
  try {
    let to = null;
    if (it.evolve) {
      const opts = stoneTargets(target.dex);
      to = opts[0];
      if (opts.length > 1) {
        if (isHumanTeam(user.team)) {
          const i = await askChoice(`${target.ko}의 진화 형태를 고르세요`, opts.map(id => ({ label: DEX[id].ko, color: TYPE_COLOR[DEX[id].types[0]], sub: `HP ${isEeveelution(target.dex) ? eeveeHp(id, (target.eevee ? target.eevee.changes : 0) + 1) : hpOf(id)} · 명중 ${sg(BG[id].attack)} · 방어 ${sg(BG[id].defense)} · 스피드 ${sg(BG[id].speed)}` })), { col: true });
          to = opts[i];
        } else to = opts[rnd(0, opts.length - 1)];
      }
    }
    if (it.evolve && isEeveelution(target.dex)) {   // 형태 변경 보너스
      const next = makeStats(to), have = target.eevee ? target.eevee.bonus : {};
      const room = ['atk', 'def', 'spe'].filter(k => next[k] + (have[k] || 0) < 3);
      const bonus = { ...have }, up = room.length ? room[rnd(0, room.length - 1)] : null;
      if (up) bonus[up] = (bonus[up] || 0) + 1;
      target.eevee = { bonus, changes: (target.eevee ? target.eevee.changes : 0) + 1 };
      log(`${target.ko}의 형태 변경 보너스: HP +30${up ? ` · ${STAT_KO[up]} +1` : ''}`, 'good');
    }
    G.bags[user.team][itemId]--;
    log(`${TEAM_NAME[user.team].split(' ')[0]}: ${target.ko}에게 ${it.ko} 사용!`, 'move');
    if (it.heal) { const A = ab(target); heal(target, A === '먹보' ? Math.floor(it.heal * 1.5) : it.heal); if (A === '볼주머니') { abShow(target, A); heal(target, 20); } if (A === '먹보') abShow(target, A); }
    if (ab(user) === '곡예') { G.turn.moveLeft += 1; abShow(user, '곡예'); }
    if (ab(target) === '수확' && chance(50, '수확')) { G.bags[user.team][itemId]++; log(`${target.ko}의 「수확」으로 ${it.ko}을(를) 되돌려 받았다!`, 'good'); abShow(target, '수확'); }
    if (it.cure) { target.status = null; target.cnf = 0; log(`${target.ko}의 상태이상이 회복되었다!`, 'good'); float(target, '회복', 'good'); }
    if (it.buff) applyStage(target, it.buff[0], it.buff[1]);
    if (it.evolve) {
      await playEvolution(target, to);
    }
  } finally {
    G.busy = false; UI.item = null;
    UI.mode = G.turn.moveLeft > 0 ? 'move' : 'idle';
    renderAll();
  }
}

// ====================== 탐험 ======================
// 탐험은 공격과 같은 '턴당 1회 행동'이며 두 가지 중 하나를 고른다.
//  · 포켓몬 탐험(mode='pokemon'): 탐험 권한 포켓몬은 조우 판정 d6, 나머지는 특수 이벤트 카드
//  · 도구(mode='tool'): 도구 주사위 d6
//  · 기술(mode='move'): 속성을 골라 → 그 속성의 기술 카드
// 새 포켓몬을 더 데려올 수 있는가 (쓰러진 포켓몬 포함 6마리 미만 + 카드 덱에 남아 있음)
const canFindPokemon = team => G.units.filter(x => x.team === team).length < 6 && TYPE_DIE.some(pokemonLeft);

async function explore(u, mode = 'tool') {
  if (G.busy || teamActed(u.team) || G.over) return;
  const main = canExplore(u);
  const cmd = mode;
  if (mode === 'pokemon' && !main) return;   // 더 데려올 수 없으면 포켓몬 탐험 불가 (이벤트 탐험은 언제든 가능)
  if (!isQuick() && !canCmd(u, cmd)) return;
  G.busy = true; UI.mode = 'idle';
  if (isQuick()) G.teamActed[u.team] = true; else { payCmd(u, cmd); G.stats.cmds[cmd] = (G.stats.cmds[cmd] || 0) + 1; }
  renderAll();
  const my = G;
  try {
    await Scene.start(u, TEAM_NAME[u.team] + ' · 주사위를 굴려 보자!');
    if (mode === 'pokemon' || mode === 'event') {
      await Scene.rustle(1000);
      log(`🧭 ${u.ko}의 ${mode === 'pokemon' ? '포켓몬' : '이벤트'} 탐험!`, 'move');
      await (mode === 'pokemon' ? explorePokemon(u) : exploreEvent(u));
    } else {
      await Scene.rustle(1000);
      log(`🧭 ${u.ko}의 ${mode === 'tool' ? '도구' : '기술'} 탐험!`, 'move');
      await (mode === 'tool' ? exploreTool(u) : exploreMove(u));
    }
  } finally {
    await Scene.end();
    if (G === my) { G.busy = false; UI.mode = G.turn.moveLeft > 0 ? 'move' : 'idle'; renderAll(); }
  }
}
async function exploreTool(u) {
  let d6 = rnd(1, 6), item = toolOfD6(d6);
  DiceFx.manual = isHumanTeam(u.team); await DiceFx.tool(d6, ITEMS[item].ko, TEAM_NAME[u.team]);
  if (ab(u) === '발광') {   // 탐험 d6를 한 번 다시 굴릴 수 있다
    const redo = isHumanTeam(u.team) ? (await askChoice(`[${ITEMS[item].ko}] 「발광」으로 도구 주사위를 다시 굴릴까요?`, [{ label: '그대로 진행' }, { label: '다시 굴리기' }])) === 1 : item === 'full-heal';
    if (redo) { abShow(u, '발광'); d6 = rnd(1, 6); item = toolOfD6(d6); DiceFx.manual = isHumanTeam(u.team); await DiceFx.tool(d6, ITEMS[item].ko, TEAM_NAME[u.team]); }
  }
  if (ab(u) === '픽업') {   // 한 번 더 굴려 둘 중 하나를 고른다
    const d2 = rnd(1, 6), item2 = toolOfD6(d2);
    DiceFx.manual = isHumanTeam(u.team); await DiceFx.tool(d2, ITEMS[item2].ko, TEAM_NAME[u.team] + ' (픽업)');
    let pick2;
    if (isHumanTeam(u.team)) pick2 = (await askChoice(`「픽업」: ${ITEMS[item].ko} / ${ITEMS[item2].ko} 중 하나를 고르세요`, [{ label: ITEMS[item].ko }, { label: ITEMS[item2].ko }])) === 1;
    else { const pr = ['evolution-stone', 'attack-up', 'speed-up', 'defense-up', 'potion', 'full-heal']; pick2 = pr.indexOf(item2) < pr.indexOf(item); }
    if (pick2) { d6 = d2; item = item2; }
    abShow(u, '픽업'); log(`「픽업」으로 두 번 굴려 ${ITEMS[item].ko}을(를) 골랐다.`, 'good');
  }
  G.bags[u.team][item]++;
  await Scene.popOut({ kind: 'tool', item }); await Scene.end();
  await Cards.reveal({ html: Cards.tool(item), title: '도구 카드 획득!', sub: `${TEAM_NAME[u.team]} — ${ITEMS[item].ko} ×${G.bags[u.team][item]} 보유`, color: '#8ad0ff', auto: 1800 });
  log(`🎲 d6=${d6} → ${ITEMS[item].ko} 획득!`, 'good');
}

async function exploreMove(u) {
  const type = await chooseMoveType(u);
  const id = drawMove(type);
  if (!id) return log('그 속성의 기술 카드가 더 없다.');
  const mv = MOVES[id];
  log(`🃏 기술 카드: ${mv.ko} (${TYPE_KO[mv.type]})`, 'good');
  await Scene.popOut({ kind: 'move', mv }); await Scene.end();
  await Cards.reveal({ html: Cards.move(id), title: '기술 카드 획득!', sub: `${TEAM_NAME[u.team]} — ${TYPE_KO[type]} 기술 덱`, color: TYPE_COLOR[mv.type], auto: isHumanTeam(u.team) ? 2200 : 3000 });
  await learnMove(u, id);
}

// 속성 type 의 기술 덱 맨 위 3장 중 1장을 골라 배운다 (나머지는 덱 맨 아래로). 시작 포켓몬·기술 보급소에서 쓴다.
async function learnFromTop3(u, type, starting) {
  const cards = [], skipped = [];
  while (cards.length < 3) {
    const id = drawMove(type); if (!id) break;
    if (starting && (isBuff(MOVES[id]) || u.slots.some(s => s && s.id === id))) skipped.push(id); else cards.push(id);   // 시작 기술에는 버프형·이미 가진 기술을 주지 않는다
  }
  skipped.forEach(id => G.mdecks[type].unshift(id));
  if (!cards.length) return log('그 속성의 기술 카드가 더 없다.');
  const val = id => { const m = MOVES[id]; return m.cls === 'status' ? statusScore(m) * 8 : attackScore(u.dex, m); };
  let pick;
  if (isHumanTeam(u.team)) {
    const opts = cards.map(id => ({ label: MOVES[id].ko, sub: moveSummary(MOVES[id]) + (fxText(MOVES[id]) ? ' · ' + fxText(MOVES[id]) : ''), color: TYPE_COLOR[MOVES[id].type] })); opts.push({ label: '배우지 않는다', color: '#888' });
    const i = await askChoice(`${u.ko}: ${TYPE_KO[type]} 기술 덱 맨 위 ${cards.length}장 — 1장을 고르세요`, opts, { col: true }); pick = i < cards.length ? cards[i] : null;
  } else pick = cards.slice().sort((a, b) => val(b) - val(a))[0];
  cards.filter(id => id !== pick).forEach(id => G.mdecks[type].unshift(id));
  if (pick) await learnMove(u, pick, starting);
}
// 얻은 기술 카드를 슬롯에 넣는다. 슬롯 종류(공격/변화/자유)는 유지되므로 카드 종류에 맞는 슬롯만 교체 가능.
async function learnMove(u, id, starting) {
  // 시작할 때 고른 변화기는 교체가 아니라 빈 변화 칸에 추가한다
  const addOnly = starting && MOVES[id].cls === 'status' && u.slots.some((s, i) => !s && slotAllows(i, MOVES[id]));
  const allows = i => slotAllows(i, MOVES[id]) && !(addOnly && u.slots[i]);
  const mv = MOVES[id];
  const value = m => (m.cls === 'status' ? statusScore(m) * 8 : attackScore(u.dex, m));
  let slot = -1;
  if (isHumanTeam(u.team)) {
    const opts = u.slots.map((s, i) => ({
      label: `[${SLOT_LABEL[SLOT_KIND[i]]}] ${s ? MOVES[s.id].ko : '(비어 있음)'}`,
      sub: s ? moveSummary(MOVES[s.id]) : '', color: s ? TYPE_COLOR[MOVES[s.id].type] : '#555', disabled: !allows(i),
    }));
    opts.push({ label: '카드 버리기', sub: '기술을 배우지 않는다', color: '#888' });
    const i = await askChoice(`${u.ko}: 새 기술 카드 — ${addOnly ? '추가할 빈 칸' : '교체할 슬롯'}을 고르세요`, opts, { col: true, sub: `${moveSummary(mv)}\n${fxText(mv)}` });
    slot = i >= u.slots.length ? -1 : i;
  } else {
    let best = SIG_MOVES.has(id) ? -Infinity : 0;   // 전용기는 그 종류에서 가장 약한 기술과 바꿔서라도 배운다
    u.slots.forEach((s, i) => {
      if (!allows(i)) return;
      const gain = value(mv) - (s ? value(MOVES[s.id]) : -1);
      if (gain > best) { best = gain; slot = i; }
    });
  }
  if (slot < 0) { return log(`${u.ko}은(는) ${mv.ko}을(를) 배우지 않았다.`); }
  const old = u.slots[slot];
  u.slots[slot] = { id }; syncMoves(u);
  log(`${u.ko}은(는) ${mv.ko}을(를) ${old ? MOVES[old.id].ko + ' 대신 ' : ''}배웠다! [${SLOT_LABEL[SLOT_KIND[slot]]} 슬롯]`, 'good');
  float(u, '기술 습득', 'good');
}

function freeTileNear(u) {
  const occ = new Set(G.units.filter(x => x.alive).map(x => key(x.q, x.r)));
  for (let d = 1; d <= 3; d++) {
    const c = [...G.board.tiles.values()].filter(t => hexDist(u, t) === d && !t.obs && !occ.has(key(t.q, t.r)));
    if (c.length) return c[rnd(0, c.length - 1)];
  }
  return null;
}

async function explorePokemon(u) {
  const owned = G.units.filter(x => x.team === u.team).length;   // 쓰러진 포켓몬도 포함 (최대 6마리)
  if (owned >= 6) return log('쓰러진 포켓몬을 포함해 이미 6마리라서 새 포켓몬을 데려올 수 없다.');
  const valid = new Set(TYPE_DIE.filter(pokemonLeft));
  if (!valid.size) return log('더 이상 만날 포켓몬이 없다.');
  // 조우 판정은 살아 있는 포켓몬 수로: 3마리 이하 무조건 성공, 4마리 → d6 3 이상(67%), 5마리 → 5 이상(33%). need = 성공하는 눈의 개수. 6마리 제한에는 쓰러진 포켓몬도 센다
  const living = alive(u.team).length, need = Math.min(6, (6 - living) * 2), sure = need >= 6;
  let d6 = rnd(1, 6), got = sure || d6 >= 7 - need;
  if (!sure) { DiceFx.manual = isHumanTeam(u.team); await DiceFx.catch(d6, need, got, TEAM_NAME[u.team]); }
  if (!got && ab(u) === '발광') {   // 탐험 d6를 한 번 다시 굴릴 수 있다
    const redo = isHumanTeam(u.team) ? (await askChoice('「발광」으로 조우 주사위를 다시 굴릴까요?', [{ label: '그대로 진행' }, { label: '다시 굴리기' }])) === 1 : true;
    if (redo) { abShow(u, '발광'); d6 = rnd(1, 6); got = d6 >= 7 - need; DiceFx.manual = isHumanTeam(u.team); await DiceFx.catch(d6, need, got, TEAM_NAME[u.team]); }
  }
  log(sure ? `🧭 살아 있는 포켓몬이 ${living}마리라서 탐험 성공!` : `🎲 조우 판정 d6=${d6} (살아 있는 포켓몬 ${living}마리 → ${7 - need} 이상, ${Math.round(need / 6 * 100)}%) → ${got ? '성공!' : '실패…'}`, got ? 'good' : 'info');
  if (!got) { await Scene.note('앗… 인기척에 놀라 도망쳐 버렸다!'); return; }
  const type = await rollTypeD20(u.team, valid, u);
  const tile = freeTileNear(u);
  if (!tile) return log('주변에 포켓몬이 설 자리가 없다.');
  const id = drawPokemon(type);
  if (!id) return log('그 속성의 포켓몬 카드가 더 없다.');
  const nu = spawnUnit(u.team, id, freeMoves(id), tile);
  nu.waitFor = new Set(alive().filter(x => x.team !== u.team));  // 상대가 모두 한 번씩 행동할 때까지 대기
  G.order.push(nu);  // 이번 라운드의 마지막 순서로 합류
  log(`🃏 포켓몬 카드: ${nu.ko}이(가) 동료가 되었다! (${TYPE_KO[type]})`, 'good');
  await Scene.popOut({ kind: 'pokemon', dex: id }); await Scene.end();
  renderAll();
  await Cards.reveal({ html: Cards.pokemon(id, { unit: nu }), title: '포켓몬 카드 획득!', sub: `${TEAM_NAME[u.team]} — ${TYPE_KO[type]} 덱에서 ${nu.ko}`, color: TYPE_COLOR[type] });
  if (G.over) return;
  float(nu, 'NEW!', 'good'); flash([tile], type); Fx.sparkle(nu, type);
}

// ====================== 렌더링 ======================
const corners = (cx, cy, s = HEX) => [30, 90, 150, 210, 270, 330].map(a => [+(cx + s * Math.cos(a * Math.PI / 180)).toFixed(1), +(cy + s * Math.sin(a * Math.PI / 180)).toFixed(1)]);
// 높이별 지형색: 0 초원 · 1 밝은 풀밭 · 2 마른 언덕 · 3 바위산 · 4 만년설 봉우리
const TOP = ['#6fb457', '#93c85f', '#c8bd6e', '#a7a29b', '#eaf0f4'];
const WALL = [['#4f8a3e', '#3f7132'], ['#9a7a4e', '#7d6140'], ['#8d7350', '#715a3d'], ['#7d7872', '#645f5a'], ['#a9b3bd', '#8b96a1']];
const hrand = (q, r, i) => { let h = (Math.imul(q + 99, 73856093) ^ Math.imul(r + 99, 19349663) ^ Math.imul(i + 1, 83492791)) | 0; h = Math.imul(h ^ (h >>> 15), 2246822519); h ^= h >>> 13; return ((h >>> 0) % 10000) / 10000; };
// 타일 위 장식(나무·꽃·풀·바위·눈): 좌표로 결정되어 다시 그려도 같은 모양이고, 클릭을 방해하지 않는다.
function decorHtml(t, cx, cy, hasUnit) {
  const R = i => hrand(t.q, t.r, i), h = t.h;
  const ox = (R(2) - .5) * 26, oy = (R(3) - .5) * 12;
  let s = '';
  const tuft = (x, y, c) => `<path d="M${x - 4} ${y} l2 -6 l2 4 l2 -7 l2 7 l2 -4 l2 6z" fill="${c}" opacity=".85"/>`;
  if (t.obs === 'tree') {   // 나무: 지나갈 수 없다 (소나무 / 활엽수)
    const x = cx, y = cy + 8;
    s += `<ellipse cx="${x}" cy="${y}" rx="17" ry="7" fill="#0003"/><rect x="${x - 3}" y="${y - 12}" width="6" height="14" fill="#6b4a2b"/>`;
    if (R(7) < .6) s += `<polygon points="${x},${y - 52} ${x - 13},${y - 30} ${x + 13},${y - 30}" fill="#2a7138"/><polygon points="${x},${y - 42} ${x - 16},${y - 18} ${x + 16},${y - 18}" fill="#34853f"/><polygon points="${x},${y - 30} ${x - 19},${y - 6} ${x + 19},${y - 6}" fill="#3e9a4a"/>`;
    else s += `<circle cx="${x - 9}" cy="${y - 24}" r="14" fill="#3f9b3f"/><circle cx="${x + 9}" cy="${y - 26}" r="14" fill="#48ad48"/><circle cx="${x}" cy="${y - 36}" r="15" fill="#58c056"/><circle cx="${x - 5}" cy="${y - 40}" r="5" fill="#8be07f" opacity=".7"/>`;
    return `<g class="decor obs" pointer-events="none">${s}</g>`;
  }
  if (t.obs === 'rock') {   // 바위: 지나갈 수 없다
    const x = cx, y = cy + 9, c = h >= 4 ? ['#b8c4cc', '#e9f0f4', '#98a5ae'] : ['#7d776f', '#aaa39a', '#615c56'];
    s += `<ellipse cx="${x}" cy="${y}" rx="22" ry="8" fill="#0003"/>` +
      `<polygon points="${x - 21},${y} ${x - 15},${y - 17} ${x - 3},${y - 28} ${x + 10},${y - 24} ${x + 20},${y - 10} ${x + 22},${y}" fill="${c[0]}"/>` +
      `<polygon points="${x - 15},${y - 17} ${x - 3},${y - 28} ${x + 3},${y - 14} ${x - 6},${y - 6}" fill="${c[1]}"/>` +
      `<polygon points="${x + 3},${y - 14} ${x + 10},${y - 24} ${x + 20},${y - 10} ${x + 22},${y} ${x + 6},${y}" fill="${c[2]}"/>`;
    return `<g class="decor obs" pointer-events="none">${s}</g>`;
  }
  if (h <= 2 && R(4) < .22) s += tuft(cx + ox, cy + 8 + oy, h === 2 ? '#a79a4e' : h ? '#5c9a3f' : '#4f9138');
  if (h <= 1 && !hasUnit && R(5) < .13) { const c = ['#ff6b81', '#ffd34e', '#ffffff', '#b59cff'][Math.floor(R(6) * 4)]; s += `<circle cx="${cx - ox}" cy="${cy + 4 - oy}" r="2.6" fill="${c}"/><circle cx="${cx - ox + 6}" cy="${cy + 7 - oy}" r="2.2" fill="${c}"/>`; }
  if (h === 2 && !hasUnit && R(1) < .1) { const x = cx + ox, y = cy + 6 + oy; s += `<ellipse cx="${x}" cy="${y - 4}" rx="8" ry="6" fill="#5b8f3a"/><ellipse cx="${x - 2}" cy="${y - 6}" rx="4" ry="3" fill="#74ab4c"/>`; }
  if (h >= 3 && R(4) < .15) s += `<ellipse cx="${cx + ox}" cy="${cy + 6 + oy}" rx="4" ry="2" fill="${h === 4 ? '#c9d3da' : '#8d8780'}"/>`;
  return s ? `<g class="decor" pointer-events="none">${s}</g>` : '';
}

function fitBounds() {   // 맵 전체가 차지하는 화면 범위
  const ts = [...G.board.tiles.values()];
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  ts.forEach(t => { const [x, y] = hexCenter(t); x0 = Math.min(x0, x - HEX); x1 = Math.max(x1, x + HEX); y0 = Math.min(y0, y - HEX - CFG.MAX_H * HSTEP - SZ * 0.9); y1 = Math.max(y1, y + HEX + 4); });
  CAM.full = { x: x0 - 10, y: y0, w: x1 - x0 + 20, h: y1 - y0 + 10 };
  const svg = $('#svg'), cw = svg.clientWidth || 800, ch = svg.clientHeight || 600;
  CAM.fitW = Math.max(CAM.full.w, CAM.full.h * cw / ch);
}
function buildSvg() {
  fitBounds();
  CAM.scale = Math.max(1, CAM.fitW / 1100);  // 큰 맵은 처음부터 확대해서 시작 (휠: 줌, 드래그: 이동)
  CAM.cx = CAM.full.x + CAM.full.w / 2; CAM.cy = CAM.full.y + CAM.full.h / 2;
  CAM.userW = 0; CAM.anim++; MINI.board = null;
  applyCam();
  $('#gFloat').innerHTML = '';
}

// ---- 카메라 (큰 맵용 확대/이동) ----
const CAM = { full: null, fitW: 1, scale: 1, cx: 0, cy: 0, dragged: false, anim: 0, userW: 0 };
function camSize() {
  const svg = $('#svg'), cw = svg.clientWidth || 800, ch = svg.clientHeight || 600;
  const w = CAM.fitW / CAM.scale;
  return { w, h: w * ch / cw, cw, ch };
}
function applyCam() {
  const f = CAM.full, { w, h } = camSize();
  CAM.cx = Math.max(f.x, Math.min(f.x + f.w, CAM.cx));
  CAM.cy = Math.max(f.y, Math.min(f.y + f.h, CAM.cy));
  $('#svg').setAttribute('viewBox', `${CAM.cx - w / 2} ${CAM.cy - h / 2} ${w} ${h}`);
  drawMini();
}
// 턴이 시작되면 그 포켓몬에게 화면을 맞춘다: 적당히 확대하고 부드럽게 이동.
// (휠/핀치로 확대 배율을 바꿨다면 그 배율을 계속 사용)
function centerOn(u) {
  if (!CAM.full || !Settings.get('view.focus')) return;
  const t = G.board.tiles.get(key(u.q, u.r)), [x, y] = hexCenter(t), { cw } = camSize();
  const want = CAM.userW || (cw < 500 ? 480 : 760);   // 화면에 보일 맵의 가로 길이
  const to = { cx: x, cy: y - t.h * HSTEP, scale: Math.max(1, Math.min(6, CAM.fitW / want)) };
  const from = { cx: CAM.cx, cy: CAM.cy, scale: CAM.scale };
  const id = ++CAM.anim, t0 = performance.now(), DUR = 420;
  const set = k => { const e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; for (const p of ['cx', 'cy', 'scale']) CAM[p] = from[p] + (to[p] - from[p]) * e; applyCam(); };
  const step = now => { if (id !== CAM.anim) return; const k = Math.min(1, (now - t0) / DUR); set(k); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
  setTimeout(() => { if (id === CAM.anim) { CAM.anim++; set(1); } }, DUR + 120);   // 화면이 가려져 애니메이션이 멈춰도 마지막 위치는 맞춘다
}

// ---- 미니맵: 지형, 모든 포켓몬의 위치, 지금 보고 있는 범위. 누르거나 끌면 그곳으로 이동 ----
const MINI = { el: null, cv: null, board: null, base: null, k: 1, off: false };
function miniSetup() {
  if (MINI.el) return;
  const el = document.createElement('div'); el.id = 'minimap';
  el.innerHTML = '<button type="button" title="미니맵 접기/펴기">🗺️ −</button><canvas></canvas>';
  $('.boardwrap').appendChild(el);
  MINI.el = el; MINI.cv = el.querySelector('canvas');
  el.querySelector('button').onclick = () => { MINI.off = !MINI.off; el.classList.toggle('off', MINI.off); el.querySelector('button').textContent = MINI.off ? '🗺️ +' : '🗺️ −'; drawMini(); };
  let down = false;
  const go = e => {
    const r = MINI.cv.getBoundingClientRect(), f = CAM.full; if (!f || !r.width) return;
    CAM.anim++; CAM.cx = f.x + (e.clientX - r.left) / r.width * f.w; CAM.cy = f.y + (e.clientY - r.top) / r.height * f.h; applyCam();
  };
  MINI.cv.addEventListener('pointerdown', e => { down = true; try { MINI.cv.setPointerCapture(e.pointerId); } catch (_) {} go(e); e.preventDefault(); });
  MINI.cv.addEventListener('pointermove', e => { if (down) go(e); });
  ['pointerup', 'pointercancel'].forEach(n => MINI.cv.addEventListener(n, () => { down = false; }));
}
// 미니맵용 포켓몬 그림: 원본의 투명 여백을 잘라낸 영역을 한 번만 구해 둔다
const MINI_IMG = new Map();
function miniSprite(dex) {
  const src = spr(dex);
  let m = MINI_IMG.get(src);
  if (m) return m.ready ? m : null;
  m = { img: new Image(), ready: false, box: null }; MINI_IMG.set(src, m);
  m.img.onload = () => {
    const w = m.img.width, h = m.img.height; let x0 = w, y0 = h, x1 = 0, y1 = 0;
    try {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const x = c.getContext('2d'); x.drawImage(m.img, 0, 0);
      const d = x.getImageData(0, 0, w, h).data;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (d[(j * w + i) * 4 + 3] > 20) { x0 = Math.min(x0, i); x1 = Math.max(x1, i); y0 = Math.min(y0, j); y1 = Math.max(y1, j); }
    } catch (_) {}
    if (x1 < x0) { x0 = 0; y0 = 0; x1 = w - 1; y1 = h - 1; }
    const s = Math.max(x1 - x0, y1 - y0) + 1;   // 정사각형으로 자른다
    m.box = [(x0 + x1 + 1 - s) / 2, (y0 + y1 + 1 - s) / 2, s]; m.ready = true; drawMini();
  };
  m.img.src = src;
  return null;
}
function drawMini() {
  if (!G || !G.board || !CAM.full) return;
  miniSetup(); MINI.el.style.display = Settings.get('view.minimap') ? '' : 'none';
  if (MINI.off || !Settings.get('view.minimap')) return;
  const f = CAM.full, small = window.innerWidth <= 820, dpr = window.devicePixelRatio || 1;
  let cssW = small ? 140 : 250, cssH = cssW * f.h / f.w;
  const maxH = small ? 120 : 230; if (cssH > maxH) { cssW *= maxH / cssH; cssH = maxH; }
  const W = Math.round(cssW * dpr), H = Math.round(cssH * dpr), cv = MINI.cv;
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; cv.style.width = cssW + 'px'; cv.style.height = cssH + 'px'; MINI.board = null; }
  const k = W / f.w, px = x => (x - f.x) * k, py = y => (y - f.y) * k;
  const at = t => { const [x, y] = hexCenter(t); return [px(x), py(y - t.h * HSTEP)]; };
  const hex = (c, x, y, rad) => { c.beginPath(); corners(x, y, rad).forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b))); c.closePath(); c.fill(); };
  if (MINI.board !== G.board) {   // 지형은 한 번만 그려 둔다
    MINI.board = G.board; MINI.base = document.createElement('canvas'); MINI.base.width = W; MINI.base.height = H;
    const c = MINI.base.getContext('2d');
    for (const t of [...G.board.tiles.values()].sort((a, b) => a.r - b.r)) {
      const [x, y] = at(t); c.fillStyle = t.obs === 'tree' ? '#1f5a2b' : t.obs === 'rock' ? '#4b4640' : TOP[t.h]; hex(c, x, y, HEX * k * 1.08);
    }
  }
  const c = cv.getContext('2d'); c.clearRect(0, 0, W, H); c.drawImage(MINI.base, 0, 0);
  const act = G.turn && G.turn.unit, R = (small ? 9 : 12) * dpr;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const u of G.units.slice().sort((a, b) => (a === act) - (b === act))) {   // 지금 차례인 포켓몬을 맨 위에
    if (!u.alive) continue;
    const t = G.board.tiles.get(key(u.q, u.r)); if (!t) continue;
    const [x, y] = at(t);
    c.beginPath(); c.arc(x, y, R, 0, Math.PI * 2); c.fillStyle = TEAM_COLOR[u.team]; c.fill();
    c.lineWidth = (u === act ? 2.5 : 1.2) * dpr; c.strokeStyle = u === act ? '#fde047' : '#fff'; c.stroke();
    const m = miniSprite(u.dex);
    if (m) { const [sx, sy, s] = m.box, d = R * 2.1; c.drawImage(m.img, sx, sy, s, s, x - d / 2, y - d / 2, d, d); }
  }
  const { w, h } = camSize();
  c.lineWidth = 1.5 * dpr; c.strokeStyle = '#fff'; c.strokeRect(px(CAM.cx - w / 2), py(CAM.cy - h / 2), w * k, h * k);
}
function bindCamera() {
  const svg = $('#svg');
  let drag = null;
  svg.addEventListener('mousedown', e => { if (e.button === 0) drag = { x: e.clientX, y: e.clientY, moved: false }; });
  window.addEventListener('mouseup', () => { drag = null; });
  svg.addEventListener('mousemove', e => {
    if (!drag || !(e.buttons & 1) || !CAM.full) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    drag.moved = true; CAM.dragged = true; CAM.anim++;
    const { w, cw } = camSize(), k = w / cw;
    CAM.cx -= dx * k; CAM.cy -= dy * k; drag.x = e.clientX; drag.y = e.clientY; applyCam();
  });
  const zoomAt = (factor, clientX, clientY) => {
    const r = svg.getBoundingClientRect(), mx = (clientX - r.left) / r.width, my = (clientY - r.top) / r.height;
    const a = camSize(), wx = CAM.cx - a.w / 2 + mx * a.w, wy = CAM.cy - a.h / 2 + my * a.h;
    CAM.scale = Math.max(1, Math.min(6, CAM.scale * factor));
    const b = camSize();
    CAM.anim++; CAM.userW = b.w;
    CAM.cx = wx - mx * b.w + b.w / 2; CAM.cy = wy - my * b.h + b.h / 2; applyCam();
  };
  svg.addEventListener('wheel', e => {
    if (!CAM.full) return;
    e.preventDefault();
    zoomAt(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX, e.clientY);
  }, { passive: false });
  // 터치: 한 손가락 드래그 = 이동, 두 손가락 = 확대/축소 (탭은 click으로 처리)
  let tp = null;
  const tdist = e => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
  svg.addEventListener('touchstart', e => {
    UI.touch = true;
    if (e.touches.length === 1) tp = { x: e.touches[0].clientX, y: e.touches[0].clientY, moved: false };
    else if (e.touches.length === 2) tp = { pinch: true, d: tdist(e) };
  }, { passive: true });
  svg.addEventListener('touchmove', e => {
    if (!tp || !CAM.full) return;
    e.preventDefault();
    if (tp.pinch && e.touches.length === 2) {
      const d = tdist(e); zoomAt(d / tp.d, (e.touches[0].clientX + e.touches[1].clientX) / 2, (e.touches[0].clientY + e.touches[1].clientY) / 2);
      tp.d = d; CAM.dragged = true; return;
    }
    if (tp.pinch || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - tp.x, dy = e.touches[0].clientY - tp.y;
    if (!tp.moved && Math.hypot(dx, dy) < 8) return;
    tp.moved = true; CAM.dragged = true; CAM.anim++;
    const { w, cw } = camSize(), k = w / cw;
    CAM.cx -= dx * k; CAM.cy -= dy * k; tp.x = e.touches[0].clientX; tp.y = e.touches[0].clientY; applyCam();
  }, { passive: false });
  svg.addEventListener('touchend', e => { if (!e.touches.length) tp = null; }, { passive: true });
  svg.addEventListener('touchcancel', () => { tp = null; }, { passive: true });
  window.addEventListener('resize', () => CAM.full && applyCam());
}

function renderBoard() {
  const ts = [...G.board.tiles.values()].sort((a, b) => a.r - b.r || a.q - b.q);
  const act = G.turn && G.turn.unit;
  const doomed = shrinkSoon();
  let s = '';
  for (const t of ts) {
    const [cx, cy0] = hexCenter(t), cy = cy0 - t.h * HSTEP, k = key(t.q, t.r);
    const c = corners(cx, cy), pts = c.map(p => p.join(',')).join(' ');
    const wh = t.h * HSTEP;
    s += `<g class="hex">`;
    if (wh) {   // 절벽: 높이 단계마다 색이 다른 지층 (위쪽 단일수록 위 층)
      for (let lv = t.h; lv >= 1; lv--) {
        const o = (t.h - lv) * HSTEP, W = WALL[lv];
        s += `<polygon points="${c[0][0]},${c[0][1] + o} ${c[1][0]},${c[1][1] + o} ${c[1][0]},${c[1][1] + o + HSTEP} ${c[0][0]},${c[0][1] + o + HSTEP}" fill="${W[1]}"/>`;
        s += `<polygon points="${c[1][0]},${c[1][1] + o} ${c[2][0]},${c[2][1] + o} ${c[2][0]},${c[2][1] + o + HSTEP} ${c[1][0]},${c[1][1] + o + HSTEP}" fill="${W[0]}"/>`;
      }
      s += `<polyline points="${c[0]} ${c[1]} ${c[2]}" fill="none" stroke="#ffffff55" stroke-width="1.5" style="pointer-events:none"/>`;
    }
    const shade = (t.q + 2 * t.r) % 3 === 0 ? 0.06 : 0;
    s += `<polygon class="top" data-k="${k}" points="${pts}" fill="${TOP[t.h]}"/>`;
    if (shade) s += `<polygon class="shade" points="${pts}" style="pointer-events:none"/>`;
    s += decorHtml(t, cx, cy, !!unitAt(t.q, t.r));
    if (t.h) s += `<text class="hnum" x="${cx}" y="${cy + 4}">${t.h}</text>`;
    if (doomed && hexDist({ q: 0, r: 0 }, t) === G.board.radius) s += `<polygon points="${pts}" fill="#ef4444" opacity=".35" style="pointer-events:none"/>`;
    s += `<polygon class="hl" id="hl_${t.q}_${t.r}" data-k="${k}" points="${pts}"/>`;
    const u = unitAt(t.q, t.r);
    if (u && u !== UI.walking) {
      const isAct = act === u;
      const by = cy - SZ * 0.72, top = by + SZ * 0.14, hpR = u.hp / u.stats.hp;   // top: HP 바·배지 높이
      s += `<g class="unit ${isAct ? 'act' : ''}" data-k="${k}">
        <ellipse cx="${cx}" cy="${cy + 6}" rx="26" ry="11" fill="${TEAM_COLOR[u.team]}" opacity=".55" stroke="${TEAM_COLOR[u.team]}" stroke-width="2"/>
        <image href="${spr(u.dex)}" x="${cx - SZ / 2}" y="${by}" width="${SZ}" height="${SZ}" style="image-rendering:pixelated;pointer-events:none"/>
        <ellipse cx="${cx}" cy="${cy - 14}" rx="24" ry="28" fill="transparent"/>
        <rect x="${cx - 20}" y="${top}" width="40" height="6" rx="2" fill="#111" opacity=".8"/>
        <rect x="${cx - 19}" y="${top + 1}" width="${38 * hpR}" height="4" rx="1.5" fill="${hpR > .5 ? '#4ade80' : hpR > .2 ? '#facc15' : '#ef4444'}"/>
        ${u.status ? `<text class="badge" x="${cx + 28}" y="${top + 8}">${ST_KO[u.status]}</text>` : ''}
        ${u.cnf > 0 ? `<text class="badge" x="${cx + 28}" y="${top + 20}">혼란</text>` : ''}
        ${u.veil ? `<text x="${cx - 30}" y="${top + 16}" text-anchor="middle" font-size="18">🔰</text>` : ''}
        ${u.bound ? `<text x="${cx + 28}" y="${top + 34}" text-anchor="middle" font-size="18">⛓️</text>` : ''}
      </g>`;
    }
    s += `</g>`;
  }
  $('#gBoard').innerHTML = s;
  paintOverlay();
  drawMini();
}

function curMove() {
  if (UI.move == null || !G.turn) return null;
  const slot = unitMoves(G.turn.unit)[UI.move];
  return slot ? mvOf(slot) : null;
}
function previewAim() {
  const u = G.turn.unit, mv = curMove();
  const t = UI.hover && G.board.tiles.get(UI.hover);
  if (!mv || !t) return null;
  if (mv.shape === 'circle') return { q: t.q, r: t.r };
  return dirToward(u, t);
}

function paintOverlay() {
  if (!G || !G.turn) return;
  const cls = {};
  const add = (t, c) => { const k = key(t.q, t.r); cls[k] = (cls[k] || '') + ' ' + c; };
  const u = G.turn.unit, human = isHuman(u) && !G.over && !G.turn.ended;
  add(u, 'hl-active');
  let info = '';
  const prev = [];   // 조준 미리보기: 대상 위에 띄울 예상 피해/명중 라벨 (터치에서도 보인다)
  if (human) {
    if (UI.mode === 'move' && G.turn.moveLeft > 0) {
      const reach = reachable(G.board, G.units, u, G.turn.moveLeft);
      reach.forEach((v, k) => { if (v.cost > 0) add(G.board.tiles.get(k), 'hl-move'); });
    } else if (UI.mode === 'aim') {
      const mv = curMove();
      if (mv) {
        if (needsAim(mv)) {
          if (mv.shape === 'circle') circleCenters(G.board, u, mv).forEach(t => add(t, 'hl-aim'));
          else for (let d = 0; d < 6; d++) areaTiles(G.board, u, mv, d).forEach(t => add(t, 'hl-aim'));
          // 이 기술로 맞힐 수 있는 적은 붉게 빛난다 → 그 적을 바로 클릭하면 조준·공격이 한 번에 끝난다
          const reachK = new Set();
          if (mv.shape === 'circle') circleCenters(G.board, u, mv).forEach(t => reachK.add(key(t.q, t.r)));
          else for (let d = 0; d < 6; d++) areaTiles(G.board, u, mv, d).forEach(t => reachK.add(key(t.q, t.r)));
          UI.targets = G.units.filter(x => x.alive && x !== u && x.team !== u.team && reachK.has(key(x.q, x.r)));
          UI.targets.forEach(x => add(x, 'hl-target'));
        }
        const aim = needsAim(mv) ? previewAim() : null;
        if (!needsAim(mv) || aim != null) {
          const tiles = areaTiles(G.board, u, mv, aim);
          tiles.forEach(t => add(t, 'hl-hit'));
          if (mv.shape === 'circle' && !mv.selfCenter && aim && tiles.length) add(G.board.tiles.get(key(aim.q, aim.r)), 'hl-center');
          const ks = new Set(tiles.map(t => key(t.q, t.r)));
          const tg = G.units.filter(x => x.alive && x !== u && ks.has(key(x.q, x.r)) && (mv.cls !== 'status' ? true : x.team !== u.team));
          info = tg.length ? '대상: ' + tg.map(x => {
            const ally = x.team === u.team;
            let t = `${x.ko}${ally ? '(아군!)' : ''}`;
            let lab = '', cls = '';
            if (mv.cls !== 'status' && mv.power) {
              const e = typeMult(mv.type, x.types), dm = calcDamage(u, x, mv, { rand: .95, crit: false }).dmg;
              t += e === 0 ? ' 무효' : e > 1 ? ' 효과↑' : e < 1 ? ' 효과↓' : ''; t += ` ~${dm}`;
              lab = e === 0 ? '무효' : `~${dm}`; cls = e === 0 ? 'zero' : e > 1 ? 'up' : e < 1 ? 'dn' : '';
              if (!ally || mv.cls !== 'status') lab += ` · ${Math.round(hitChance(u, x, mv) * 100)}%`;
            } else if (!ally) lab = `명중 ${Math.round(hitChance(u, x, mv) * 100)}%`;
            if (!ally || mv.cls !== 'status') t += ` (명중 ${Math.round(hitChance(u, x, mv) * 100)}%)`;
            if (lab) prev.push({ x, lab, cls, ally });
            return t;
          }).join(', ') : (needsAim(mv) && aim == null ? (UI.targets && UI.targets.length ? `맞힐 수 있는 적 ${UI.targets.length}명 (붉게 빛나는 칸) — 클릭하면 바로 공격` : '지금은 사정거리 안에 적이 없습니다. 이동하거나 다른 기술을 고르세요') : '대상 없음');
        }
      }
    } else if (UI.mode === 'item' && UI.item) {
      itemTargets(u).filter(t => itemUsable(UI.item, t)).forEach(t => add(t, 'hl-item'));
    }
  }
  $('#aimInfo').textContent = info;
  let gp = document.getElementById('gPrev');
  if (!gp) { gp = document.createElementNS('http://www.w3.org/2000/svg', 'g'); gp.id = 'gPrev'; gp.style.pointerEvents = 'none'; $('#svg').appendChild(gp); }
  const cs = camSize(), sc = Math.max(1, Math.min(2.6, cs.w / cs.cw * 0.95));   // 맵을 멀리서 봐도 라벨이 읽히도록 확대 배율에 맞춰 키운다
  gp.innerHTML = prev.map(({ x, lab, cls }) => {
    const tl = G.board.tiles.get(key(x.q, x.r)), [px, py0] = hexCenter(tl), py = py0 - tl.h * HSTEP - SZ * 0.72, w = lab.length * 9 + 16;
    return `<g class="pvl ${cls}" transform="translate(${px} ${py}) scale(${sc})"><rect x="${-w / 2}" y="-14" width="${w}" height="22" rx="11"/><text x="0" y="2">${lab}</text></g>`;
  }).join('');
  G.board.tiles.forEach(t => {
    const el = document.getElementById(`hl_${t.q}_${t.r}`);
    if (el) el.setAttribute('class', 'hl' + (cls[key(t.q, t.r)] || ''));
  });
}

const sg = v => (v > 0 ? '+' + v : String(v));
function stageText(u) {
  const a = Object.entries(u.stages).filter(([, v]) => v).map(([k, v]) => `${STAT_KO[k]}${v > 0 ? '+' : ''}${v}`);
  return a.join(' ');
}
// 포켓몬 정보 카드: 이름·타입 / HP / 특성명 / 명중·방어·스피드만 보여 준다
function unitCard(u, detailed) {
  const hpR = u.hp / u.stats.hp, A = ab(u);
  const st = (n, v) => `<span class="us"><i>${n}</i><b class="${v > 0 ? 'up' : v < 0 ? 'dn' : ''}">${sg(v)}</b></span>`;
  return `<div class="ucard" data-uid="${u.id}" title="클릭: 상세 데이터" style="cursor:pointer"><img src="${spr(u.dex)}"><div class="ub">
    <div class="un"><b style="color:${TEAM_COLOR[u.team]}">${u.ko}</b> ${u.types.map(x => typeChip(x)).join('')}</div>
    <div class="hpline"><div class="hpbar"><i style="width:${hpR * 100}%;background:${hpR > .5 ? '#4ade80' : hpR > .2 ? '#facc15' : '#ef4444'}"></i></div><span class="hpt">HP ${u.hp}/${u.stats.hp}</span></div>
    <div class="uab">${A ? `특성 <b title="${abText(A)}">${A}</b>` : ''}</div>
    <div class="ustats">${st('명중', effAttack(u))}${st('방어', effDefense(u))}${st('스피드', effSpeed(u))}</div>
  </div></div>`;
}
function renderPanel() {
  const t = G.turn, u = t.unit, human = isHuman(u) && !G.over && !t.ended;
  $('#round').textContent = `라운드 ${G.round}` + (isQuick() ? '' : ` · 남은 포켓몬 ${alive(0).length} : ${alive(1).length}${shrinkSoon() ? ' · ⚠️ 다음 라운드 외곽 소멸' : ''}`);
  $('#round').title = '';
  $('#order').innerHTML = G.order.map((x, i) => x.benched ? '' : `<span class="oi ${i === G.idx ? 'cur' : ''} ${!x.alive ? 'dead' : i < G.idx || x.waitFor ? 'done' : ''}" style="border-color:${TEAM_COLOR[x.team]}" title="${x.ko} (클릭: 상세 데이터)" data-uid="${x.id}"><img src="${spr(x.dex)}"></span>`).join('');
  $('#active').innerHTML = unitCard(u, true) +
    `<div class="mpline">이동력 <b>${t.moveLeft}</b>/${t.moveMax} · 공격 <b>${t.acted ? '사용함' : '가능'}</b> · ${isQuick() ? `우리 팀 행동 <b>${teamActed(u.team) ? '사용함' : '가능'}</b>` : `작전 토큰 <b>${G.tokens[u.team]}</b>개${t.cmd ? ' (이번 턴 명령함)' : ''}`}</div>`;
  const dis = !human || G.busy;
  const bm = $('#bMove'), ba = $('#bAtk'), bi = $('#bItem'), be = $('#bEnd');
  const bagTotal = Object.values(G.bags[u.team]).reduce((a, b) => a + b, 0);
  bm.disabled = dis || t.moveLeft <= 0; ba.disabled = dis || t.acted;
  const ce = canExplore(u), bp = $('#bExploreP'), bxt = $('#bExploreT'), bxm = $('#bExploreM');
  bp.textContent = '포켓몬 탐험'; bp.title = ce ? '' : '더 데려올 수 있는 포켓몬이 없습니다';
  bp.disabled = dis || (isQuick() ? teamActed(u.team) : !ce || !canCmd(u, 'pokemon')); bxt.disabled = bxm.disabled = dis || (isQuick() ? teamActed(u.team) : !canCmd(u, 'tool'));
  const bev = $('#bExploreE'); bev.classList.toggle('hidden', isQuick()); bev.textContent = `이벤트 (${TACTICS.cost.event})`; bev.disabled = dis || !canCmd(u, 'event');
  if (!isQuick()) bp.textContent = `탐험 (${TACTICS.cost.pokemon})`;
  bxt.textContent = '도구' + (isQuick() ? '' : ' (1)'); bxm.textContent = '기술' + (isQuick() ? '' : ' (1)');
  for (const [sel, id] of [['#bCharge', 'charge'], ['#bDouble', 'double'], ['#bEvolve', 'evolve']]) {
    const b = $(sel); b.classList.toggle('hidden', isQuick());
    b.disabled = dis || !canCmd(u, id) || (id === 'double' && t.acted) || (id === 'evolve' && !canEvolveAlly(u));
  }
  bp.title += (isQuick() ? '' : ' (작전 토큰 사용, 턴당 명령 1개)'); bxt.title = bxm.title = isQuick() ? '' : '작전 토큰 1개 사용';
  const held = isQuick() ? 0 : G.hands[u.team].length;
  bi.textContent = '가방' + (held ? ` 🃏${held}` : ''); bi.disabled = dis || (bagTotal <= 0 && !held); be.disabled = dis;
  const bs = $('#bSwap'); bp.classList.toggle('hidden', isQuick()); bs.classList.toggle('hidden', !isQuick());
  bs.disabled = dis || teamActed(u.team) || !benchOf(u.team).length;
  [bm, ba, bi].forEach(b => b.classList.remove('on'));
  if (UI.mode === 'move') bm.classList.add('on'); if (UI.mode === 'aim') ba.classList.add('on'); if (UI.mode === 'item') bi.classList.add('on');
  let sub = '';
  if (human && UI.mode === 'aim' || (human && UI.mode === 'idle' && false)) sub = '';
  if (human && !t.acted && UI.mode !== 'item') {   // 기술 목록은 내 턴에 항상 보인다: 기술을 바로 눌러 조준 시작
    sub = unitMoves(u).map((slot, i) => {
      const m = mvOf(slot), off = false;
      return `<button class="mv ${UI.move === i ? 'on' : ''}" data-i="${i}" ${off ? 'disabled' : ''} style="border-left:6px solid ${TYPE_COLOR[m.type]}" title="꾹 누르면 상세 정보">
        <span class="mk">${i + 1}</span>${typeIconColored(m.type)}<b>${m.ko}</b> <span class="mt">${CLS_KO[m.cls]}${m.power ? ' ' + m.power : ''}</span>
        <small>${moveRangeText(m)}${fxText(m) ? ' · ' + fxText(m) : ''}</small></button>`;
    }).join('');
    if (UI.move != null && curMove() && !needsAim(curMove())) sub += `<button id="bUse" class="use">사용!</button>`;
  } else if (human && UI.mode === 'item') {
    const bag = G.bags[u.team];
    sub = Object.keys(ITEMS).filter(id => !(isQuick() && (id === 'full-heal' || id === 'speed-up'))).map(id => `<button class="mv ${UI.item === id ? 'on' : ''}" data-item="${id}" ${bag[id] <= 0 ? 'disabled' : ''}><b>${ITEMS[id].ko}</b> ×${bag[id]} <small>${ITEMS[id].desc} · 자신/인접 아군에게 · 행동 소모 없음</small></button>`).join('');
    if (!isQuick()) sub = G.hands[u.team].map(id => { const c = COMEBACK_BY_ID[id];   // 역전 카드: 누르면 바로 사용
      return `<button class="mv" data-card="${id}" ${canUseCard(u, id) ? '' : 'disabled'} style="border-left:6px solid ${EVENT_COLOR.comeback}"><b>${c.icon} ${c.ko}</b> <span class="mt">역전 카드 · 한 차례에 1장</span><small>${c.text}</small></button>`; }).join('') + sub;   // 역전 카드를 도구보다 위에
  }
  $('#sub').innerHTML = sub;
  $('#bCancel').disabled = !(human && ((UI.mode === 'aim' && UI.move != null) || (UI.mode === 'item' && UI.item)));
  const hint = !human ? (G.over ? '게임 종료' : SETUP.mode === 'cvc' ? '컴퓨터 대전 관전 중...' : G.busy ? '진행 중...' : '상대 턴...') : UI.mode === 'item' ? '도구는 고른 뒤 대상(초록 칸)을 클릭 · 역전 카드는 누르면 바로 사용' : t.acted ? '행동을 마쳤습니다. 이동하거나 턴을 종료하세요' : UI.mode === 'aim' && UI.move != null ? (needsAim(curMove()) ? (UI.touch ? '붉게 빛나는 적을 탭 → 예상 피해 확인 → 같은 칸 한 번 더 탭하면 공격 · 취소: 기술 다시 고르기' : '붉게 빛나는 적을 클릭하면 바로 공격 · 아니면 방향/위치 칸 클릭 · Esc/취소: 기술 다시 고르기') : '「사용!」 또는 기술을 한 번 더 눌러 사용') : '아래에서 기술을 눌러 공격 (키보드 1~4) · 파란 칸을 클릭하면 이동 · 기술을 꾹 누르면 상세';
  $('#hint').textContent = hint;
  $('#bags').textContent = `[가방] ` + Object.keys(ITEMS).filter(id => !(isQuick() && (id === 'full-heal' || id === 'speed-up'))).map(id => `${ITEMS[id].ko}×${G.bags[u.team][id]}`).join(' ') + (isQuick() ? '' : ` · 역전 카드 ${G.hands[u.team].length}장 · 팀 ${alive(u.team).length}/6마리`);
}
function renderAll() { renderBoard(); renderPanel(); Cards.renderHand(); }

// ====================== 행동 가이드 ======================
// 화면의 각 부분을 차례로 강조하면서 "무엇을 볼 수 있고(👁) 무엇을 할 수 있는지(👆)"를 짧게 알려 준다.
function guideSteps() {
  const t = G && G.turn, u = t && t.unit, mine = u && isHuman(u) && !G.over && !t.ended;
  const can = [];
  if (!mine) can.push('지금은 상대 턴입니다. 끝날 때까지 화면을 살펴보세요');
  else {
    if (t.moveLeft > 0) can.push(`이동 가능 (이동력 ${t.moveLeft})`);
    if (!t.acted) can.push('공격 1회 가능');
    if (!teamActed(u.team)) can.push(isQuick() ? '플레이어 행동(교체 · 도구 · 기술) 이번 라운드 1회 가능' : `작전 토큰 ${G.tokens[u.team]}개: 턴당 명령 1개 (탐험 · 도구 · 기술 · 돌격 · 더블 · 진화)`);
    if (Object.values(G.bags[u.team]).some(n => n > 0)) can.push('도구 사용 가능 (행동 소모 없음)');
    can.push('끝나면 「턴 종료」');
  }
  const touch = !!UI.touch || matchMedia('(pointer: coarse)').matches;
  return [
    { sel: '.actions', ico: '🎯', title: '지금 할 수 있는 행동', see: can.join(' · '), do: '포켓몬은 이동 / 공격. 팀 명령은 작전 토큰으로 턴당 1개: 탐험 / 도구 / 기술 / 돌격 / 더블 / 진화 (퀵모드는 라운드당 1회 교체 · 도구 · 기술) · 가방(도구·역전 카드) / 턴 종료 / 취소' },
    { sel: '#round', ico: '⭐', title: '승리 조건', see: '라운드와 처치 수', do: '상대 포켓몬을 모두 쓰러뜨리면 승리 (퀵모드는 4마리) · 전략모드는 2라운드마다 맵 외곽 1칸 소멸' },
    { sel: '#order', ico: '🔢', title: '행동 순서', see: '이번 라운드에 행동할 포켓몬 순서 (노랑 테두리 = 지금 차례)', do: touch ? '아이콘을 탭하면 포켓몬 상세' : '아이콘을 클릭하면 포켓몬 상세' },
    { sel: '#active', ico: '🐾', title: '지금 차례인 포켓몬', see: '타입 · HP · 특성 · 공격 / 방어 / 스피드 · 남은 이동력과 행동', do: '카드를 누르면 상세 데이터' },
    { sel: '#svg', ico: '🗺️', title: '맵', see: '지형 색 = 높이 (0~4) · 🌲나무·바위는 이동·공격이 막힘 · 머리 위 HP 바', do: touch ? '한 손가락으로 끌어 이동 · 두 손가락으로 확대/축소 · 파란 칸 탭 = 이동' : '드래그로 이동 · 휠로 확대/축소 · 파란 칸 클릭 = 이동' },
    { sel: '#minimap', ico: '📍', title: '미니맵', see: '전체 지형과 모든 포켓몬 위치 (흰 테두리 = 적, 노란 고리 = 지금 차례, 흰 네모 = 보고 있는 범위)', do: touch ? '탭하거나 끌면 그곳으로 화면 이동' : '클릭하거나 끌면 그곳으로 화면 이동' },
    { sel: '#sub', ico: '⚔️', title: '기술 목록', see: '기술 이름 · 위력 (번호 = 키보드 1~4)', do: touch ? '탭 = 선택 · 꾹 누르기 = 기술 상세' : '클릭 = 선택 · 꾹 누르기/우클릭 = 기술 상세' },
    { sel: '#svg', ico: '🎯', title: '공격 조준', see: '붉게 빛나는 적 = 맞힐 수 있는 상대 · 머리 위 예상 피해와 명중률', do: touch ? '적을 탭(미리보기) → 같은 칸을 한 번 더 탭하면 공격' : '적을 클릭하면 바로 공격 (Esc = 취소)' },
    { sel: '#hand', ico: '🃏', title: '우리 팀 카드', see: '양 팀 포켓몬의 HP · 쓰러진 포켓몬은 흐리게', do: '카드를 누르면 포켓몬 상세' },
  ];
}
let GD = { i: 0, steps: [] };
function openGuide() {
  if (!G) return;
  GD = { i: 0, steps: guideSteps() };
  let ov = document.getElementById('guide');
  if (!ov) {
    ov = document.createElement('div'); ov.id = 'guide';
    ov.innerHTML = '<div id="gdSpot"></div><div id="gdTip"></div>';
    document.body.appendChild(ov);
    ov.addEventListener('click', e => { if (e.target.id === 'guide') closeGuide(); });
    window.addEventListener('resize', () => document.getElementById('guide')?.classList.contains('show') && renderGuide());
  }
  ov.classList.add('show'); renderGuide();
}
function closeGuide() { const ov = document.getElementById('guide'); if (ov) ov.classList.remove('show'); }
function renderGuide() {
  const st = GD.steps[GD.i], ov = document.getElementById('guide'); if (!st || !ov) return;
  const el = document.querySelector(st.sel);
  if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
  const r = el ? el.getBoundingClientRect() : { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 };
  const pad = 4, sp = document.getElementById('gdSpot'), tip = document.getElementById('gdTip');
  const x = Math.max(2, r.left - pad), y = Math.max(2, r.top - pad), w = Math.min(innerWidth - 4, r.width + pad * 2), h = Math.min(innerHeight - 4, r.height + pad * 2);
  Object.assign(sp.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
  const n = GD.steps.length;
  tip.innerHTML = `<div class="gd-h"><span>${st.ico} ${st.title}</span><i>${GD.i + 1}/${n}</i></div>
    <div class="gd-r"><b>👁 볼 수 있는 것</b>${st.see}</div><div class="gd-r"><b>👆 할 수 있는 것</b>${st.do}</div>
    <div class="gd-b"><button data-g="x">닫기</button><span></span><button data-g="p" ${GD.i ? '' : 'disabled'}>이전</button><button data-g="n" class="pri">${GD.i === n - 1 ? '완료' : '다음'}</button></div>`;
  tip.style.visibility = 'hidden'; tip.style.left = '0px'; tip.style.top = '0px';
  const tw = Math.min(tip.offsetWidth, innerWidth - 16), th = tip.offsetHeight;
  const below = y + h + 10 + th <= innerHeight, above = y - 10 - th >= 0;
  let ty = below ? y + h + 10 : above ? y - 10 - th : Math.max(8, innerHeight - th - 8);
  tip.style.left = Math.max(8, Math.min(innerWidth - tw - 8, x + w / 2 - tw / 2)) + 'px'; tip.style.top = ty + 'px'; tip.style.visibility = '';
  tip.onclick = e => {
    const b = e.target.closest('button[data-g]'); if (!b) return;
    if (b.dataset.g === 'x') closeGuide();
    else if (b.dataset.g === 'p') { GD.i = Math.max(0, GD.i - 1); renderGuide(); }
    else if (GD.i >= n - 1) closeGuide(); else { GD.i++; renderGuide(); }
  };
}
// ====================== 입력 ======================
function bindGame() {
  const svg = $('#svg');
  svg.addEventListener('mousemove', e => {
    const el = e.target.closest('[data-k]'); const k = el ? el.dataset.k : null;
    if (k !== UI.hover) {
      UI.hover = k;
      if (G && G.turn) { paintOverlay(); showHover(k); }
    }
  });
  svg.addEventListener('mouseleave', () => { UI.hover = null; if (G && G.turn) { paintOverlay(); showHover(null); } });
  svg.addEventListener('click', e => {
    if (CAM.dragged) { CAM.dragged = false; return; }  // 드래그로 맵을 옮긴 뒤의 클릭은 무시
    const el = e.target.closest('[data-k]'); if (!el || !G || G.over) return;
    const k = el.dataset.k;
    if (UI.touch) {   // 터치: 호버가 없으므로 공격 조준은 '탭 = 미리보기, 같은 칸 한 번 더 탭 = 확정'
      const aiming = UI.mode === 'aim' && UI.move != null && G.turn && !G.turn.acted && isHuman(G.turn.unit);
      if (aiming && UI.tapK !== k) { UI.tapK = k; UI.hover = k; if (G.turn) { paintOverlay(); showHover(k); } return; }
      if (!aiming && k !== UI.hover) { UI.hover = k; if (G.turn) { paintOverlay(); showHover(k); } }
      UI.tapK = null;
    }
    onHex(k);
  });
  bindCamera(); Cards.bind();
  svg.addEventListener('contextmenu', e => { e.preventDefault(); cancelMode(); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (closeMoveDetail()) return; cancelMode(); return; }
    if (/^[1-6]$/.test(e.key) && G && G.turn && !G.over && !G.busy && isHuman(G.turn.unit) && !G.turn.acted && !G.turn.ended && UI.mode !== 'item' && !/INPUT|SELECT|TEXTAREA/.test((e.target || {}).tagName || '')) {
      const i = +e.key - 1, slot = unitMoves(G.turn.unit)[i];
      if (!slot) return;
      if (UI.move === i && UI.mode === 'aim' && !needsAim(curMove())) { resolveMove(G.turn.unit, i, null); return; }
      UI.tapK = null; UI.move = i; UI.mode = 'aim'; renderAll();
    }
  });
  bindMoveLongPress();
  $('#bGuide').onclick = openGuide;
  Settings.set('view.miniOpacity', Settings.get('view.miniOpacity'));
  $('#bMove').onclick = () => { UI.mode = 'move'; UI.move = null; renderAll(); };
  $('#bAtk').onclick = () => { UI.mode = 'aim'; UI.move = null; renderAll(); };
  $('#bItem').onclick = () => { UI.mode = 'item'; UI.item = null; UI.move = null; renderAll(); };
  $('#bSwap').onclick = () => { if (G && G.turn && isHuman(G.turn.unit)) swapOut(); };
  $('#bExploreP').onclick = () => { if (G && G.turn && isHuman(G.turn.unit)) explore(G.turn.unit, 'pokemon'); };
  $('#bExploreE').onclick = () => { if (G && G.turn && isHuman(G.turn.unit)) explore(G.turn.unit, 'event'); };
  for (const [id, mode] of [['#bExploreT', 'tool'], ['#bExploreM', 'move']]) $(id).onclick = () => { if (G && G.turn && isHuman(G.turn.unit)) explore(G.turn.unit, mode); };
  for (const [sel, id] of [['#bCharge', 'charge'], ['#bDouble', 'double']]) $(sel).onclick = () => { if (G && G.turn && isHuman(G.turn.unit)) command(G.turn.unit, id); };
  $('#bEvolve').onclick = () => { if (G && G.turn && isHuman(G.turn.unit)) tokenEvolve(G.turn.unit); };
  $('#bEnd').onclick = () => { if (!G.busy && Date.now() - G.turnAt > 600) endTurn(); };   // 연타로 다음 차례까지 넘어가지 않게
  $('#bCancel').onclick = () => { UI.hover = null; cancelMode(); };
  $('#sub').addEventListener('click', e => {
    const m = e.target.closest('.mv[data-i]');
    if (m) {
      if (LP.fired) { LP.fired = false; return; }   // 꾹 눌러서 상세를 연 뒤의 클릭은 무시
      const i = +m.dataset.i;
      if (UI.move === i && UI.mode === 'aim' && curMove() && !needsAim(curMove())) { resolveMove(G.turn.unit, i, null); return; }   // 선택된 자기 대상 기술을 한 번 더 누르면 사용
      UI.tapK = null; UI.move = i; UI.mode = 'aim'; renderAll(); return;
    }
    const card = e.target.closest('.mv[data-card]');
    if (card) { UI.item = null; useComeback(G.turn.unit, card.dataset.card); return; }
    const it = e.target.closest('.mv[data-item]');
    if (it) { UI.item = it.dataset.item; renderAll(); return; }
    if (e.target.closest('#bUse')) { resolveMove(G.turn.unit, UI.move, null); }
  });
  $('#again').onclick = () => { $('#game').classList.add('hidden'); $('#setup').classList.remove('hidden'); G = null; renderSetup(); };
}
// ---- 기술 꾹 누르기(롱프레스) → 상세 정보 ----
const LP = { t: null, fired: false };
function moveDetailHtml(m, slot, u) {
  const stab = u && u.types.includes(m.type), crit = critChance(m, u);
  const acc = m.acc == null ? '필중' : m.fx && m.fx.ohko ? `${m.acc}%` : `기본 ${CFG.BASE_ACC - ctrlPenalty(m)}% ± 명중·방어 등급차 ×5%p`;
  const row = (k, v) => `<tr><th>${k}</th><td>${v}</td></tr>`;
  const SH = { line: '직선: 선택한 방향으로 한 줄', cone: '부채꼴: 선택한 방향의 넓게 퍼지는 범위', circle: m.selfCenter ? '원형: 자기 주변 전체' : '원형: 고른 칸을 중심으로 폭발', self: '자신에게 사용' };
  const f = m.fx || {}, extra = [];
  if (f.ailment) extra.push(`${ST_KO[f.ailment]} (${f.ailChance}%)`);
  if (f.stats) extra.push(f.stats.map(([s, c]) => `${STAT_KO[s]} ${c > 0 ? '+' : ''}${c}`).join(', ') + (f.statTarget === 'self' ? ' (자신)' : ' (상대)') + (f.statChance && f.statChance < 100 ? ` ${f.statChance}%` : ''));
  return `<div class="mvd-h" style="border-color:${TYPE_COLOR[m.type]}"><b>${m.ko}</b>${typeChip(m.type)}<span class="tchip" style="background:#475569">${CLS_KO[m.cls]}</span></div>
    <table>${row('위력', m.power ? m.power + (stab ? ' <small>(자속 보정 ×1.5)</small>' : '') : m.fx && (m.fx.fixed || m.fx.ohko) ? '고정 효과' : '—')}
    ${row('명중', acc)}${row('급소율', Math.round(crit * 100) + '%')}
    ${row('범위', `${moveRangeText(m)}<br><small>${SH[m.shape] || ''}</small>`)}
    ${m.contact ? row('돌진', '직선 위 첫 상대 바로 앞까지 대시한 뒤 그 상대만 공격') : ''}
    ${fxText(m) ? row('효과', fxText(m)) : ''}${(f.ailChance && f.ailChance < 100) || (f.statChance && f.statChance < 100) ? row('발동 확률', extra.join(' / ')) : ''}
    ${row('지형', '나무·바위는 막고, 낮은 곳의 적은 사거리 +1 / 높은 곳의 적은 −높이 차')}</table>
    <div class="mvd-x">아무 곳이나 누르면 닫힙니다</div>`;
}
function showMoveDetail(i) {
  if (!G || !G.turn) return;
  const u = G.turn.unit, slot = unitMoves(u)[i]; if (!slot) return;
  let el = document.getElementById('mvDetail');
  if (!el) { el = document.createElement('div'); el.id = 'mvDetail'; document.body.appendChild(el); el.addEventListener('click', closeMoveDetail); }
  el.innerHTML = `<div class="mvd-box">${moveDetailHtml(mvOf(slot), slot, u)}</div>`; el.classList.add('show');
}
function closeMoveDetail() { const el = document.getElementById('mvDetail'); if (el && el.classList.contains('show')) { el.classList.remove('show'); return true; } return false; }
function bindMoveLongPress() {
  const sub = $('#sub'); let sx = 0, sy = 0;
  const clear = () => { if (LP.t) { clearTimeout(LP.t); LP.t = null; } };
  sub.addEventListener('pointerdown', e => {
    const b = e.target.closest('.mv[data-i]'); if (!b) return;
    sx = e.clientX; sy = e.clientY; LP.fired = false; clear();
    LP.t = setTimeout(() => { LP.t = null; LP.fired = true; showMoveDetail(+b.dataset.i); }, 450);
  });
  sub.addEventListener('pointermove', e => { if (LP.t && Math.hypot(e.clientX - sx, e.clientY - sy) > 10) clear(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => sub.addEventListener(ev, clear));
  sub.addEventListener('contextmenu', e => { const b = e.target.closest('.mv[data-i]'); if (b) { e.preventDefault(); LP.fired = false; showMoveDetail(+b.dataset.i); } });   // 데스크톱 우클릭, 모바일 길게 누르기
}
function cancelMode() { UI.tapK = null; if (!G || !G.turn) return; if (UI.mode === 'aim' && UI.move != null) UI.move = null; else UI.mode = 'move'; renderAll(); }
function showHover(k) {
  const el = $('#hoverInfo');
  if (!k) { el.innerHTML = ''; return; }
  const t = G.board.tiles.get(k); if (!t) return;
  const u = unitAt(t.q, t.r);
  el.innerHTML = `<small>타일 (${t.q},${t.r}) 높이 ${t.h}${t.obs ? ' · ' + (t.obs === 'tree' ? '나무(지나갈 수 없음)' : '바위(지나갈 수 없음)') : ''}</small>` + (u ? unitCard(u, true) : '');
}

function onHex(k) {
  const t = G.turn; if (!t) return;   // 시작 포켓몬을 고르는 동안에는 차례가 없다
  const u = t.unit;
  if (!isHuman(u) || t.ended || G.busy) return;
  const tile = G.board.tiles.get(k);
  if (UI.mode === 'move') {
    const walking = doMove(u, k), turn = G.turn;
    if (walking) walking.then(() => { if (G.turn === turn && turn.moveLeft <= 0 && UI.mode === 'move') { UI.mode = 'idle'; renderAll(); } });
  } else if (UI.mode === 'aim' && UI.move != null && !t.acted) {
    const mv = curMove();
    if (!needsAim(mv)) { if (k === key(u.q, u.r)) resolveMove(u, UI.move, null); return; }
    let aim;
    if (mv.shape === 'circle') aim = { q: tile.q, r: tile.r }; else aim = dirToward(u, tile);
    if (aim == null) return;
    if (!areaTiles(G.board, u, mv, aim).length) { $('#aimInfo').textContent = '사정거리 밖이거나 범위에 맞는 칸이 없습니다.'; return; }
    resolveMove(u, UI.move, aim);
  } else if (UI.mode === 'item' && UI.item) {
    const target = unitAt(tile.q, tile.r);
    if (target && itemTargets(u).includes(target)) useItem(u, UI.item, target);
  }
}

window.addEventListener('DOMContentLoaded', () => { loadSaved(); if (!SETUP.teams[0].length) SETUP.teams[0] = randomTeam(); if (!SETUP.teams[1].length) SETUP.teams[1] = randomTeam(6, SETUP.teams[0]); bindSetup(); bindGame(); renderSetup(); });

