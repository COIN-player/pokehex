// 헥사 좌표 / 지형 / 범위 / 전투 계산 규칙 (UI 없음)
const DATA = window.GAMEDATA;
const MOVES = DATA.moves;
const POWER_TWEAKS = { 'meteor-assault': 90 };   // 밸런스 조정 (원작 위력: 스타어설트 150)
for (const [id, p] of Object.entries(POWER_TWEAKS)) if (MOVES[id]) MOVES[id].power = p;
const DEX = {};
DATA.pokemon.forEach(p => (DEX[p.id] = p));

const CFG = {
  MAX_H: 4,          // 최대 높이
  OBSTACLE_PCT: 0.09, // 나무·바위 등 지나갈 수 없는 지형지물이 놓일 확률(칸당)
  MOVE_POINTS: 5,    // 턴당 기본 이동력 (+ 스피드 등급)
  LEVEL: 50,
  BASE_ACC: 80,      // 기준 명중률(%)
  DMG_SCALE: 0.6,   // 피해 = 위력 × 0.6 × 자속(1.5) × 상성 (밸런스 조정용). HP가 2배이므로 아이템·고정피해도 2배
  FIXED_MULT: 1.2,  // HP_SCALE 에 맞춰 60%
  HP_SCALE: 0.6,    // 고정 피해 기술(지구던지기, 용의분노 등) 배율
  ITEM_RANGE: 1,     // 아이템 사용 가능 거리 (자신 포함)
};

// ---------- 헥사 유틸 (pointy-top, axial) ----------
const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
const SQ3 = Math.sqrt(3);
const key = (q, r) => q + ',' + r;
const hexDist = (a, b) => {
  const dq = a.q - b.q, dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
};
const pxv = (q, r) => [SQ3 * (q + r / 2), 1.5 * r];
const dirAngle = d => { const [x, y] = pxv(DIRS[d][0], DIRS[d][1]); return Math.atan2(y, x); };
const angDiff = (a, b) => { let d = Math.abs(a - b) % (2 * Math.PI); return d > Math.PI ? 2 * Math.PI - d : d; };
// 유저 -> 타일 방향 중 가장 가까운 방향 index
function dirToward(user, t) {
  const [x, y] = pxv(t.q - user.q, t.r - user.r);
  if (!x && !y) return null;
  const a = Math.atan2(y, x);
  let best = 0, bd = 9;
  for (let d = 0; d < 6; d++) { const df = angDiff(a, dirAngle(d)); if (df < bd) { bd = df; best = d; } }
  return best;
}

// ---------- 타입 ----------
// 타입 표시: 공식 타입 문양(images/types/<type>.png, 흰 문양). 칩은 색 바탕 위에 흰 문양, 기술 버튼 등은 문양에만 색을 입힌다.
const typeIcon = t => `<img class="ti" src="images/types/${t}.png" alt="">`;
const typeIconColored = t => `<i class="tic" style="--m:url(images/types/${t}.png);background:${TYPE_COLOR[t]}"></i>`;
const typeChip = (t, label) => `<span class="tchip" style="background:${TYPE_COLOR[t]}">${typeIcon(t)}${label || TYPE_KO[t]}</span>`;
const TYPE_KO = { normal: '노말', fire: '불꽃', water: '물', electric: '전기', grass: '풀', ice: '얼음', fighting: '격투', poison: '독', ground: '땅', flying: '비행', psychic: '에스퍼', bug: '벌레', rock: '바위', ghost: '고스트', dragon: '드래곤', dark: '악', steel: '강철', fairy: '페어리' };
// 공식 타입 색 (게임 타입 아이콘에서 읽은 값: tools/type_colors.json 과 동일)
const TYPE_COLOR = { normal: '#9fa19f', fire: '#e62829', water: '#2980ef', electric: '#fac000', grass: '#3fa129', ice: '#3fd8ff', fighting: '#ff8000', poison: '#9040cc', ground: '#915121', flying: '#81b9ef', psychic: '#ef4179', bug: '#94a219', rock: '#b2a981', ghost: '#734173', dragon: '#5261de', dark: '#524142', steel: '#60a1b8', fairy: '#ef71ef' };
const CHART = {
  normal: { rock: .5, steel: .5, ghost: 0 },
  fire: { fire: .5, water: .5, grass: 2, ice: 2, bug: 2, rock: .5, dragon: .5, steel: 2 },
  water: { fire: 2, water: .5, grass: .5, ground: 2, rock: 2, dragon: .5 },
  electric: { water: 2, electric: .5, grass: .5, ground: 0, flying: 2, dragon: .5 },
  grass: { fire: .5, water: 2, grass: .5, poison: .5, ground: 2, flying: .5, bug: .5, rock: 2, dragon: .5, steel: .5 },
  ice: { fire: .5, water: .5, grass: 2, ice: .5, ground: 2, flying: 2, dragon: 2, steel: .5 },
  fighting: { normal: 2, ice: 2, poison: .5, flying: .5, psychic: .5, bug: .5, rock: 2, ghost: 0, dark: 2, steel: 2, fairy: .5 },
  poison: { grass: 2, poison: .5, ground: .5, rock: .5, ghost: .5, steel: 0, fairy: 2 },
  ground: { fire: 2, electric: 2, grass: .5, poison: 2, flying: 0, bug: .5, rock: 2, steel: 2 },
  flying: { electric: .5, grass: 2, fighting: 2, bug: 2, rock: .5, steel: .5 },
  psychic: { fighting: 2, poison: 2, psychic: .5, dark: 0, steel: .5 },
  bug: { fire: .5, grass: 2, fighting: .5, poison: .5, flying: .5, psychic: 2, ghost: .5, dark: 2, steel: .5, fairy: .5 },
  rock: { fire: 2, ice: 2, fighting: .5, ground: .5, flying: 2, bug: 2, steel: .5 },
  ghost: { normal: 0, psychic: 2, ghost: 2, dark: .5 },
  dragon: { dragon: 2, steel: .5, fairy: 0 },
  dark: { fighting: .5, psychic: 2, ghost: 2, dark: .5, fairy: .5 },
  steel: { fire: .5, water: .5, electric: .5, ice: 2, rock: 2, steel: .5, fairy: 2 },
  fairy: { fire: .5, fighting: 2, poison: .5, dragon: 2, dark: 2, steel: .5 },
};
const typeMult = (atkType, defTypes) => defTypes.reduce((m, t) => m * ((CHART[atkType] || {})[t] ?? 1), 1);

// ---------- 기술 정보 ----------
const SHAPE_KO = { line: '직선', cone: '부채꼴', circle: '원형', self: '자신' };
// 접촉기: 원래 사거리 1 직선 공격 기술. 이 게임에서는 '돌진' — 직선 3칸 안의 첫 상대 앞까지 대시한 뒤 공격한다.
const CONTACT_RANGE = 2;   // 돌진 사거리 (맞은 상대는 1칸 밀려난다)
for (const m of Object.values(MOVES)) {
  if (m.shape === 'line' && m.range === 1 && m.cls !== 'status') { m.contact = true; m.range = CONTACT_RANGE; }
}
const CLS_KO = { physical: '공격', special: '공격', status: '변화' };
const STAT_KO = { atk: '명중', def: '방어', spe: '스피드' };   // 명중 등급은 명중률에만 쓰이므로 '명중', 회피는 '방어'에 합친다
// 특수공격·특수방어는 명중·방어로 통합한다: 기술의 능력 변화를 불러올 때 합쳐 둔다 (같은 방향이면 한 번만)
Object.values(MOVES).forEach(m => {
  if (!m.fx || !m.fx.stats) return;
  const sum = {};
  m.fx.stats.forEach(([s, c]) => {
    const k = s === 'spa' || s === 'acc' ? 'atk' : s === 'spd' || s === 'eva' ? 'def' : s;
    sum[k] = !(k in sum) ? c : Math.sign(c) !== Math.sign(sum[k]) ? sum[k] + c : Math.abs(c) > Math.abs(sum[k]) ? c : sum[k];
  });
  m.fx.stats = Object.entries(sum).filter(([, c]) => c);
});
// 원작에서 쓴 쪽의 능력이 떨어지는 기술: 데이터에는 상대 대상으로 들어 있어 여기서 바로잡는다 (한 번의 공격에 한 번만 적용)
for (const id of ['overheat', 'draco-meteor', 'superpower', 'armor-cannon'])
  if (MOVES[id] && MOVES[id].fx) Object.assign(MOVES[id].fx, { statTarget: 'self', selfOnce: true });
const ST_KO = { brn: '화상', par: '마비', psn: '독', slp: '잠듦', frz: '얼음', cnf: '혼란' };
const IMMUNE = { brn: 'fire', par: 'electric', psn: ['poison', 'steel'], frz: 'ice' };

function moveRangeText(m) {
  if (m.shape === 'self') return '자신';
  return `${m.contact ? '돌진(대시 공격)' : SHAPE_KO[m.shape]}${m.selfCenter ? '(자기 중심)' : ''} 사거리 ${m.range}`;
}
function moveSummary(m) {
  const p = m.power ? `위력 ${m.power}` : (m.fx && (m.fx.fixed || m.fx.ohko) ? '고정' : '변화');
  return `${m.ko} [${TYPE_KO[m.type]}/${CLS_KO[m.cls]}] ${p} · ${moveRangeText(m)}`;
}
function fxText(m) {
  const f = m.fx || {}, t = [];
  if (m.contact) t.push('넉백 1칸');
  if (f.fixed) t.push(f.fixed === 'level' ? '레벨 고정 피해' : f.fixed === 'half' ? '현재 HP 절반 피해' : `${f.fixed} 고정 피해`);
  if (f.ohko) t.push('일격필살');
  if (f.hits) t.push(`${f.hits[0]}~${f.hits[1]}회 연속`);
  if (f.drain) t.push(`피해의 ${f.drain}% 회복`);
  if (f.recoil) t.push(`반동 ${f.recoil}%`);
  if (f.selfDestruct) t.push('사용 후 쓰러짐');
  if (f.heal) t.push(`HP ${f.heal}% 회복`);
  if (f.ailment) t.push(`${ST_KO[f.ailment]} ${f.ailChance < 100 ? f.ailChance + '%' : ''}`.trim());
  if (f.stats) t.push((f.statTarget === 'self' ? '자신 ' : '대상 ') + f.stats.map(([s, c]) => `${STAT_KO[s]}${c > 0 ? '+' : ''}${c}`).join(' '));
  return t.join(' · ');
}

// ---------- 스탯 ----------
// 진화 단계별 체력: 최종 단계 100% / 최종까지 1번 남음 70% / 2번 남음 50% (10 단위 반올림)
const HP_BY_STEPS = [1, 0.7, 0.5];
const stepsToFinal = dex => { const e = evolutionsOf(dex); return e.length ? 1 + Math.max(...e.map(stepsToFinal)) : 0; };
const hpOf = dex => Math.round(Math.round(window.BG[dex].hp * HP_BY_STEPS[Math.min(2, stepsToFinal(dex))] / 10) * 10 * CFG.HP_SCALE / 5) * 5;
function makeStats(dex) {
  const b = window.BG[dex];
  return { hp: hpOf(dex), atk: b.attack, def: b.defense, spe: b.speed };
}
const stageMult = s => (s >= 0 ? (2 + s) / 2 : 2 / (2 - s));
const accMult = s => (s >= 0 ? (3 + s) / 3 : 3 / (3 - s));
// 보드게임용 단순 스탯(data/bg_pokemon.js): hp(레벨50 기준, 10단위), attack/defense/speed(-3~+3)
// 랭크 변화(공격, 방어, 스피드)는 등급에 그대로 +/- 로 더해진다.
const clampG = v => Math.max(-6, Math.min(6, v));
const _abS = (u, s) => (typeof abStat === 'function' ? abStat(u, s) : 0);
const effAttack = u => clampG(u.stats.atk + (u.stages.atk || 0) - (u.status === 'brn' ? 1 : 0) + _abS(u, 'atk'));
const effDefense = u => clampG(u.stats.def + (u.stages.def || 0) + _abS(u, 'def'));
const effSpeed = u => clampG(u.stats.spe + (u.stages.spe || 0) - (u.status === 'par' ? 2 : 0) + _abS(u, 'spe'));
const movePoints = u => Math.max(1, CFG.MOVE_POINTS + effSpeed(u) + (typeof abMove === 'function' ? abMove(u) : 0));  // 기본 5 + 스피드 등급
const GRADE_PCT = 5;  // 등급 1당 명중률 5%p

// ---------- 기본 기술 구성 ----------
function attackScore(dexId, mv) {
  const d = DEX[dexId], st = d.stats;
  const stab = d.types.includes(mv.type) ? 1.5 : 1;
  const useAtk = st.atk >= st.spa;
  const fit = mv.cls === 'physical' ? (useAtk ? 1.2 : 0.7) : (useAtk ? 0.7 : 1.2);
  let p = mv.power || 40;
  if (mv.fx && mv.fx.hits) p *= (mv.fx.hits[0] + mv.fx.hits[1]) / 2;
  if (mv.fx && mv.fx.selfDestruct) p *= 0.3;
  if (mv.fx && mv.fx.fixed) p = 50;
  if (mv.fx && mv.fx.ohko) p = 40;
  return p * (mv.acc || 100) / 100 * stab * fit;
}
function statusScore(mv) {
  const f = mv.fx || {};
  if (f.heal) return mv.id === 'rest' ? 3 : 5;
  if (f.ailment === 'slp') return 6;
  if (f.ailment === 'par') return 5;
  if (f.ailment) return 4;
  if (f.stats && f.statTarget === 'self') return 2 + f.stats.reduce((a, [, c]) => a + Math.max(0, c), 0);
  if (f.stats) return 2;
  return 1;
}
// 반환: [공격, 공격, 변화, 변화] (없으면 null)
function defaultMoves(dexId) {
  const learn = DEX[dexId].learn.map(n => MOVES[n]);
  const atk = learn.filter(m => m.cls !== 'status').sort((a, b) => attackScore(dexId, b) - attackScore(dexId, a));
  const sts = learn.filter(m => m.cls === 'status').sort((a, b) => statusScore(b) - statusScore(a));
  const picked = [];
  const pickAtk = (n) => {
    for (let i = 0; i < n; i++) {
      const usedTypes = picked.map(m => m.type);
      const c = atk.find(m => !picked.includes(m) && !usedTypes.includes(m.type) && attackScore(dexId, m) > 0)
        || atk.find(m => !picked.includes(m));
      if (c) picked.push(c);
    }
  };
  pickAtk(2);
  const a2 = picked.slice(0, 2);
  const s2 = [];
  for (const m of sts) {
    if (s2.length >= 2) break;
    const sig = JSON.stringify([m.fx.heal ? 'h' : m.fx.ailment || '', m.fx.stats ? m.fx.stats[0][0] : '']);
    if (!s2.some(x => x.sig === sig)) s2.push({ m, sig });
  }
  const res = [a2[0], a2[1], s2[0]?.m, s2[1]?.m];
  return res.map(m => (m ? m.id : null));
}
// 기술은 공격 2 + 변화 2 의 4칸 고정 (기술로 얻은 기술 카드로 교체)
// 속성별 대표 기본 공격기 (위력 50 이하의 약한 기술)
const BASIC_ATTACK = {
  normal: 'tackle', fire: 'ember', water: 'water-gun', electric: 'thunder-shock', grass: 'vine-whip', ice: 'powder-snow',
  fighting: 'mach-punch', poison: 'acid', ground: 'mud-slap', flying: 'peck', psychic: 'confusion', bug: 'fury-cutter',
  rock: 'rock-throw', ghost: 'lick', dragon: 'twister', dark: 'pursuit', steel: 'bullet-punch', fairy: 'fairy-wind',
};
// 버프형 변화기: 자기(아군) 능력 등급을 올리는 기술. 시작 기술에서는 뺀다
const isBuff = mv => mv.cls === 'status' && !!(mv.fx && mv.fx.stats && mv.fx.statTarget === 'self' && mv.fx.stats.some(([, c]) => c > 0));
// 시작 기술: 공격 2 + 버프형이 아닌 변화 1 (변화 2번 칸은 비워 둔다)
function startMoves(dexId) {
  const base = baseMoves(dexId);
  const status = DEX[dexId].learn.map(n => MOVES[n]).filter(m => m.cls === 'status' && !isBuff(m))
    .sort((a, b) => statusScore(b) - statusScore(a))[0];
  return [base[0], base[1], status ? status.id : null, null];
}
// 기술 카드 덱의 구성 기준 (인쇄한 카드 세트가 바뀌지 않게 따로 둔다)
function baseMoves(dexId) {
  const types = DEX[dexId].types;
  let atk;
  if (types.length >= 2) atk = types.slice(0, 2).map(t => BASIC_ATTACK[t]);
  else if (types[0] === 'normal') atk = ['tackle', 'scratch'];
  else atk = [BASIC_ATTACK[types[0]], BASIC_ATTACK.normal];
  const d = defaultMoves(dexId);
  return [atk[0], atk[1], d[2], d[3]];
}
// ---------- 기술 카드 덱 (인쇄·게임 공통) ----------
// 기준: (1) 포켓몬 카드에 인쇄된 시작 기술(공격2+변화2)은 모두 포함
//       (2) 속성별 최소 MOVE_MIN장이 되도록, 더 많은 포켓몬이 배우는 기술 순으로 보충
//       (3) 노말은 인쇄된 기술 외에 보충하지 않는다(쏠림 방지)
const MOVE_MIN = 12;
const MOVE_DECK = (() => {
  const core = new Set(), learnCnt = {};
  Object.keys(DEX).forEach(id => {
    baseMoves(+id).forEach(m => m && core.add(m));
    DEX[id].learn.forEach(n => { learnCnt[n] = (learnCnt[n] || 0) + 1; });
  });
  const deck = new Set(core);
  const sigAll = new Set(Object.values(SPECIAL.signature).flat());   // 전용기는 기술 카드 덱에 넣지 않는다
  for (const t of Object.keys(TYPE_KO)) {
    if (t === 'normal') continue;
    const have = [...deck].filter(m => MOVES[m].type === t).length;
    const rest = Object.values(MOVES).filter(m => m.type === t && m.id !== 'struggle' && !deck.has(m.id) && !sigAll.has(m.id))
      .sort((a, b) => (learnCnt[b.id] || 0) - (learnCnt[a.id] || 0) || (b.power || 0) - (a.power || 0));
    rest.slice(0, Math.max(0, MOVE_MIN - have)).forEach(m => deck.add(m.id));
  }
  sigAll.forEach(m => deck.delete(m));
  return deck;
})();
// ---------- 범위별 위력 상한 (밸런스 조정) ----------
// 넓거나 먼 기술일수록 위력을 낮춘다. 카드 덱 구성(위력순 보충)이 바뀌지 않도록 덱을 만든 뒤에 적용한다.
const powerCap = m => {
  if (m.contact) return 120;                                          // 돌진
  if (m.shape === 'line') return m.range >= 5 ? 100 : Infinity;       // 직선 5
  if (m.shape === 'circle') return m.selfCenter && m.range >= 2 ? 80 : 90;   // 자기 주변 2칸(18칸) 80 · 원형(7칸) 90
  if (m.shape === 'cone') return m.range >= 4 ? 80 : m.range === 3 ? 90 : Infinity;   // 부채꼴 4(12칸) 80 · 3(7칸) 90
  return Infinity;
};
for (const m of Object.values(MOVES)) if (m.power && m.cls !== 'status') m.power = Math.min(m.power, powerCap(m) + (m.fx && (m.fx.selfOnce || m.fx.recoil) ? 20 : 0));   // 자기 능력이 떨어지거나 반동이 있는 기술은 상한 +20
// ---------- 전용기 (data/special.js) ----------
const SIG_MOVES = new Set(Object.values(SPECIAL.signature).flat());
const SIG_PREFER = ['volt-tackle'];   // 여러 개면 먼저 고르는 기술
// 이 포켓몬이 배우는 전용기: 공격 1개 + 변화 1개까지
// ids 를 주면 그중에서만 고른다 (진화로 새로 생긴 전용기). 아니면 그 단계에서만 쓰는 기술(가진 포켓몬이 적은 것)을 우선한다
const sigHolders = id => Object.entries(SPECIAL.signature).filter(([d, l]) => +d < 10000 && l.includes(id)).length;
function signatureOf(dexId, ids = SPECIAL.signature[dexId] || []) {
  const list = ids.map(id => MOVES[id]).filter(Boolean);
  const best = (arr, score) => arr.find(m => SIG_PREFER.includes(m.id)) || arr.sort((a, b) => sigHolders(a.id) - sigHolders(b.id) || score(b) - score(a))[0];
  return [best(list.filter(m => m.cls !== 'status'), m => attackScore(dexId, m)), best(list.filter(m => m.cls === 'status'), statusScore)].filter(Boolean).map(m => m.id);
}
// 새로 나오는 포켓몬의 기술: 기본 구성에 전용기를 넣는다 (공격 전용기는 2번 칸, 변화 전용기는 3번 칸)
const freeMoves = dexId => {
  const moves = startMoves(dexId);
  signatureOf(dexId).forEach(id => { if (!isBuff(MOVES[id])) moves[MOVES[id].cls === 'status' ? 2 : 1] = id; });
  return moves;
};
// 슬롯 규칙: 0,1 공격 / 2,3 변화
const SLOT_KIND = ['attack', 'attack', 'status', 'status'];
const SLOT_LABEL = { attack: '공격', status: '변화' };
function slotAllows(slot, mv) {
  const k = SLOT_KIND[slot];
  return k === 'attack' ? mv.cls !== 'status' : mv.cls === 'status';
}

// ---------- 아이템 ----------
const ITEMS = {
  'potion': { ko: '상처약', desc: 'HP 35 회복', heal: 35 },
  'evolution-stone': { ko: '진화의 돌', desc: '진화할 수 있는 포켓몬을 진화시킴', evolve: true },
  'full-heal': { ko: '만병통치제', desc: '상태이상 회복', cure: true },
  'speed-up': { ko: '스피드업', desc: '스피드 등급 +1 (1회용)', buff: ['spe', 1] },
  'attack-up': { ko: '명중업', desc: '명중 등급 +1 (1회용)', buff: ['atk', 1] },
  'defense-up': { ko: '방어업', desc: '방어 등급 +1 (1회용)', buff: ['def', 1] },
};
const newBag = (n = 0) => Object.fromEntries(Object.keys(ITEMS).map(k => [k, n]));

// ---------- 탐험 ----------
const EXP = window.EXPLORE;  // data/explore.js: 시작 포켓몬, 기본 단계 포켓몬, 진화 표
// 도구: d6 한 번으로 6종 중 하나 (1 상처약 / 2 진화의 돌 / 3 만병통치제 / 4 스피드업 / 5 명중업 / 6 방어업)
const TOOL_D6 = ['potion', 'evolution-stone', 'full-heal', 'speed-up', 'attack-up', 'defense-up'];
// 퀵모드 도구 d6: 1·2 상처약 / 3·4 진화의 돌 / 5 명중업 / 6 방어업
const QUICK_TOOL_D6 = ['potion', 'potion', 'evolution-stone', 'evolution-stone', 'attack-up', 'defense-up'];
const toolOfD6 = d6 => (isQuick() ? QUICK_TOOL_D6 : TOOL_D6)[d6 - 1];
const evolutionsOf = dex => EXP.evoTo[dex] || [];
// ---------- 메가진화: 진화의 돌로만. 일반 진화 표와 따로 둔다 (HP·자동 진화에 영향 없음) ----------
const megaOf = dex => SPECIAL.megaOf[dex] || [];
// ---------- 이브이: 첫 진화는 시간이 지나면 무작위로, 그 뒤 진화의 돌로 형태 변경(바꿀 때마다 HP +30, 명·방·스 중 하나 +1) ----------
const EEVEE = 133;
const isEeveelution = dex => evolutionsOf(EEVEE).includes(+dex);
const EEVEE_HP_STEP = 30;
const eeveeHp = (dex, changes) => hpOf(dex) + EEVEE_HP_STEP * changes;   // 그 형태의 원래 HP + 형태를 바꾼 횟수 × EEVEE_HP_STEP(30)
const stoneTargets = dex => {
  if (+dex === EEVEE) return [];
  if (isEeveelution(dex)) return evolutionsOf(EEVEE).filter(id => id !== +dex);
  return evolutionsOf(dex).length ? evolutionsOf(dex) : megaOf(dex);
};
const isMega = dex => !!(DEX[dex] && DEX[dex].megaBase);
// 메가 그림이 아직 없으면 원래 포켓몬의 그림을 쓴다
const imgId = dex => (isMega(dex) && !SPECIAL.art.includes(+dex) ? DEX[dex].megaBase : dex);
SPECIAL.megas.forEach(m => {
  DEX[m.id] = { ...DEX[m.base], id: m.id, name: m.name, ko: m.ko, types: m.types, stats: m.stats, abilities: [{ ko: m.ability, hidden: false }], megaBase: m.base };
  window.BG[m.id] = { hp: window.BG[m.base].hp, ...m.bg };
  if (SPECIAL.signature[m.base]) SPECIAL.signature[m.id] = SPECIAL.signature[m.base];
});
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// ---------- 지형 ----------
const tileCount = radius => 3 * radius * (radius + 1) + 1;
// 퀵모드인가 (게임 화면에만 SETUP 이 있다. 인쇄 시트는 항상 전략모드)
const isQuick = () => typeof SETUP !== 'undefined' && SETUP.variant === 'quick';
// 전략모드: 2라운드마다 맵의 가장 바깥 1칸이 사라진다 (중심에서 SHRINK_MIN 칸까지)
const SHRINK_EVERY = 2, SHRINK_MIN = 3;
// 시작 위치: 육각형 맵의 꼭짓점 6곳을 두 팀이 번갈아 갖는다
const cornersOf = (tiles, R) => [[[-R, 0], [R, -R], [0, R]], [[R, 0], [0, -R], [-R, R]]].map(l => l.map(([q, r]) => tiles.get(key(q, r))));
// 막힌 칸이 길을 끊거나 올라갈 수 없는 고립 지형이 있으면 지형지물을 치우고 높이를 낮춘다
function openPaths(board) {
  const { tiles, zoneL, zoneR } = board, list = [...tiles.values()];
  for (let it = 0; it < 60; it++) {
    const seen = reachSet(board, zoneL[0]);
    const lost = list.filter(tl => !tl.obs && !seen.has(key(tl.q, tl.r)));
    if (!lost.length) break;
    for (const tl of lost) for (const nb of neighbors(board, tl)) nb.obs = null;   // 도달할 수 없는 칸 근처의 지형지물을 모두 치운다
  }
  for (let it = 0; it < 50; it++) {
    const bad = new Set();
    for (const s of [zoneL[0], zoneR[0]]) {
      const seen = reachSet(board, s);
      for (const t of tiles.values()) if (!t.obs && !seen.has(key(t.q, t.r)) && t.h > 0) bad.add(t);
    }
    if (!bad.size) break;
    bad.forEach(t => t.h--);
  }
}
// 가장 바깥 고리를 없애고 시작 위치를 새 꼭짓점으로 옮긴다
function shrinkBoard(board) {
  const R = --board.radius;
  for (const [k, t] of board.tiles) if (hexDist({ q: 0, r: 0 }, t) > R) board.tiles.delete(k);
  board.corners = cornersOf(board.tiles, R);
  const zones = board.corners.map(cs => [...cs, ...[...board.tiles.values()].filter(t => !cs.includes(t) && cs.some(c => hexDist(c, t) <= 1))]);
  [board.zoneL, board.zoneR] = zones;
  zones.flat().forEach(t => { t.obs = null; });
  openPaths(board);
}
function makeBoard(radius, blocks, obstacles = true) {
  const tiles = new Map();
  for (let q = -radius; q <= radius; q++)
    for (let r = Math.max(-radius, -q - radius); r <= Math.min(radius, -q + radius); r++)
      tiles.set(key(q, r), { q, r, h: 0 });
  const list = [...tiles.values()];
  // 시작 위치: 육각형 맵의 꼭짓점 6곳을 두 팀이 번갈아 갖는다 (둘레를 돌면 파랑·빨강이 교대)
  const R = radius;
  const corners = cornersOf(tiles, R);
  const around = cs => [...cs, ...list.filter(t => !cs.includes(t) && cs.some(c => hexDist(c, t) <= 1))];
  const zoneL = around(corners[0]), zoneR = around(corners[1]);
  const fixed = new Set([...zoneL, ...zoneR].map(t => key(t.q, t.r)));
  const cands = list.filter(t => !fixed.has(key(t.q, t.r)));
  // 포켓몬 게임의 필드처럼 이어지는 지형: 부드러운 노이즈로 언덕·산맥을 만들고,
  // 높은 값부터 순서대로 높이 4~0을 배정한다 (높이 블록 수에 맞춰 비율을 정함).
  const seed = Math.floor(Math.random() * 1e6);
  const hh = (i, j, s) => { let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s, 1442695041)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const sm = x => x * x * (3 - 2 * x);
  const vn = (x, y, s) => { const i = Math.floor(x), j = Math.floor(y), fx = sm(x - i), fy = sm(y - j);
    const a = hh(i, j, s), b = hh(i + 1, j, s), c = hh(i, j + 1, s), d = hh(i + 1, j + 1, s);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy; };
  const field = t => { const [x, y] = pxv(t.q, t.r); return 0.78 * vn(x / 6, y / 6, seed) + 0.22 * vn(x / 3, y / 3, seed + 7); };
  const N = cands.length, want = Math.max(0, Math.min(blocks, N * CFG.MAX_H));
  const share = rt => { const w = []; let s = 0; for (let k = 0; k <= CFG.MAX_H; k++) { w.push(Math.pow(rt, k)); s += w[k]; } return w.map(x => x / s); };
  const avg = rt => share(rt).reduce((a, p, k) => a + p * k, 0);
  let lo = 0.01, hi = 4;
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (avg(mid) < want / N) lo = mid; else hi = mid; }
  const pr = share((lo + hi) / 2);
  const ranked = cands.map(t => [field(t), t]).sort((a, b) => b[0] - a[0]);
  let idx = 0;
  for (let k = CFG.MAX_H; k >= 0; k--) { const cnt = k === 0 ? N - idx : Math.round(pr[k] * N); for (let i = 0; i < cnt && idx < N; i++) ranked[idx++][1].h = k; }
  // 경사: 이웃 칸과의 높이 차를 1 이하로 정리해 계단식 언덕으로 만든다 (모든 칸에 걸어서 올라갈 수 있다)
  for (let it = 0; it < 30; it++) {
    let ch = false;
    for (const tl of list) for (const n of neighbors({ tiles }, tl)) if (tl.h > n.h + 1) {
      if (fixed.has(key(n.q, n.r)) || Math.random() < 0.25) tl.h = n.h + 1; else n.h = tl.h - 1;   // 대부분 낮은 쪽을 올려 산자락을 만든다
      ch = true;
    }
    if (!ch) break;
  }  // 지형지물(나무·바위): 무작위 칸에 놓이고 지나갈 수 없다. 시작 지역은 비워 두고, 막힌 칸이 길을 끊으면 그 지형지물을 치운다.
  for (const tl of cands) {
    if (!obstacles) { tl.h = 0; continue; }   // 퀵모드: 평지 (시작 지역은 원래 높이 0)
    if (Math.random() >= CFG.OBSTACLE_PCT) continue;
    const rockP = tl.h >= 3 ? 0.9 : tl.h === 2 ? 0.55 : 0.2;
    tl.obs = Math.random() < rockP ? 'rock' : 'tree';
  }
  const board = { radius, tiles, zoneL, zoneR, corners };
  openPaths(board);
  return board;
}
function neighbors(board, t) {
  const out = [];
  for (const [dq, dr] of DIRS) { const n = board.tiles.get(key(t.q + dq, t.r + dr)); if (n) out.push(n); }
  return out;
}
function reachSet(board, start) {
  const seen = new Set([key(start.q, start.r)]), st = [start];
  while (st.length) {
    const c = st.pop();
    for (const n of neighbors(board, c)) {
      if (n.obs || n.h - c.h > 1 || seen.has(key(n.q, n.r))) continue;
      seen.add(key(n.q, n.r)); st.push(n);
    }
  }
  return seen;
}
const stepCost = (from, to) => 1 + Math.max(0, to.h - from.h);

// 이동 가능 범위 (Dijkstra). 적은 통과 불가, 아군은 통과만 가능.
function reachable(board, units, unit, budget) {
  const occ = new Map();
  units.forEach(u => u.alive && u !== unit && occ.set(key(u.q, u.r), u));
  const start = board.tiles.get(key(unit.q, unit.r));
  const best = new Map([[key(start.q, start.r), { cost: 0, prev: null }]]);
  const open = [[0, start]];
  while (open.length) {
    open.sort((a, b) => a[0] - b[0]);
    const [c, t] = open.shift();
    if (c > best.get(key(t.q, t.r)).cost) continue;
    for (const n of neighbors(board, t)) {
      if (n.obs || n.h - t.h > (unit.ab === '틈새포착' ? 2 : 1)) continue;
      const o = occ.get(key(n.q, n.r));
      if (o && o.team !== unit.team) continue;
      const nc = c + stepCost(t, n);
      if (nc > budget) continue;
      const k = key(n.q, n.r);
      if (!best.has(k) || best.get(k).cost > nc) { best.set(k, { cost: nc, prev: key(t.q, t.r) }); open.push([nc, n]); }
    }
  }
  // 아군이 서 있는 칸은 목적지가 될 수 없음
  best.all = new Map(best);   // 이동 경로를 되짚을 때 쓴다 (아군 칸을 지나가는 경로 포함)
  for (const k of occ.keys()) best.delete(k);
  return best;
}

// ---------- 기술 범위 ----------
// 높이 보정: 낮은 곳의 대상은 높이 차와 상관없이 +1, 높은 곳의 대상은 높이 차만큼 준다 (최소 1)
const heightMod = (fromH, toH) => Math.min(1, fromH - toH);
const effRange = (mv, fromH, toH) => Math.max(1, mv.range + heightMod(fromH, toH));

// 시야: 두 칸 사이의 직선 위에 나무·바위가 있으면 막힌다 (양 끝 칸은 제외)
function losClear(board, a, b) {
  const n = hexDist(a, b); if (n < 2) return true;
  const cube = (q, r) => [q, -q - r, r];
  const A = cube(a.q, a.r), B = cube(b.q, b.r);
  for (let i = 1; i < n; i++) {
    const f = (i + 1e-6) / n, x = A[0] + (B[0] - A[0]) * f, y = A[1] + (B[1] - A[1]) * f, z = A[2] + (B[2] - A[2]) * f;
    let rx = Math.round(x), ry = Math.round(y), rz = Math.round(z);
    const dx = Math.abs(rx - x), dy = Math.abs(ry - y), dz = Math.abs(rz - z);
    if (dx > dy && dx > dz) rx = -ry - rz; else if (dy > dz) ry = -rx - rz; else rz = -rx - ry;
    const t = board.tiles.get(key(rx, rz)); if (t && t.obs) return false;
  }
  return true;
}

// aim: 직선/부채꼴 = 방향 index, 원형 = {q,r}
// 「짓궂은마음」: 변화 기술의 사거리 +1. pos 가 포켓몬이 아니라 칸이면(컴퓨터의 계산) 지금 턴인 포켓몬을 기준으로 한다.
function rangeBonusMove(pos, mv) {
  if (mv.cls !== 'status' || mv.shape === 'self' || typeof ab !== 'function') return mv;
  const u = pos && pos.stats ? pos : (typeof G !== 'undefined' && G && G.turn ? G.turn.unit : null);
  return u && ab(u) === '짓궂은마음' ? { ...mv, range: mv.range + 1 } : mv;
}
function areaTiles(board, pos, mv, aim) {
  mv = rangeBonusMove(pos, mv);
  const me = board.tiles.get(key(pos.q, pos.r));
  const out = [];
  if (mv.shape === 'self') return [me];
  if (mv.shape === 'line') {
    if (aim == null) return out;
    const [dq, dr] = DIRS[aim];
    for (let k = 1; k <= mv.range + 1; k++) {
      const t = board.tiles.get(key(me.q + dq * k, me.r + dr * k));
      if (!t) break;
      if (t.obs) break;   // 나무·바위에 막힌다 (그 칸과 너머는 닿지 않는다)
      if (k <= effRange(mv, me.h, t.h)) out.push(t);
      // 접촉기(돌진): 경로의 첫 번째 유닛에서 멈춘다 (대시는 그 앞까지)
      if (mv.contact && typeof G !== 'undefined' && G && G.units && G.units.some(x => x.alive && x.q === t.q && x.r === t.r && !(x.q === me.q && x.r === me.r))) break;
    }
  } else if (mv.shape === 'cone') {
    if (aim == null) return out;
    const a0 = dirAngle(aim);
    for (const t of board.tiles.values()) {
      const d = hexDist(me, t);
      if (d < 1 || d > effRange(mv, me.h, t.h) || t.obs) continue;
      const [x, y] = pxv(t.q - me.q, t.r - me.r);
      if (angDiff(Math.atan2(y, x), a0) <= Math.PI / 6 + 0.02 && losClear(board, me, t)) out.push(t);
    }
  } else if (mv.shape === 'circle') {
    if (mv.selfCenter) {
      for (const t of board.tiles.values()) {
        const d = hexDist(me, t);
        if (d >= 1 && d <= effRange(mv, me.h, t.h)) out.push(t);
      }
    } else {
      if (!aim) return out;
      const c = board.tiles.get(key(aim.q, aim.r));
      if (!c) return out;
      const d = hexDist(me, c);
      if (d < 1 || d > effRange(mv, me.h, c.h) || c.obs || !losClear(board, me, c)) return out;
      for (const t of board.tiles.values()) if (hexDist(c, t) <= (mv.aoe || 1) && t !== me) out.push(t);
    }
  }
  return out;
}
// 조준 가능한 원형 중심 후보
function circleCenters(board, pos, mv) {
  mv = rangeBonusMove(pos, mv);
  const me = board.tiles.get(key(pos.q, pos.r));
  return [...board.tiles.values()].filter(t => { const d = hexDist(me, t); return d >= 1 && d <= effRange(mv, me.h, t.h) && !t.obs && losClear(board, me, t); });
}
// 이 기술을 조준할 때 입력이 필요한가 (self / 자기중심 원형은 불필요)
const needsAim = mv => !(mv.shape === 'self' || (mv.shape === 'circle' && mv.selfCenter));

// ---------- 피해 계산 ----------
function calcDamage(att, def, mv, opts = {}) {
  const f = mv.fx || {};
  const mt = typeof abMoveType === 'function' ? abMoveType(att, mv) : mv.type;   // 특성으로 바뀐 기술 속성
  const eff = typeMult(mt, def.types);
  if (eff === 0) return { dmg: 0, eff, crit: false };
  if (f.fixed) {
    const v = f.fixed === 'level' ? CFG.LEVEL * CFG.FIXED_MULT : f.fixed === 'half' ? Math.max(1, Math.floor(def.hp / 2)) : f.fixed * CFG.FIXED_MULT;
    return { dmg: v, eff, crit: false };
  }
  // 공격/방어 등급은 명중률(hitChance)에만 영향. 피해량은 위력·자속·상성·특성으로 결정(100%).
  // opts.roll === true 일 때만 보너스 주사위(d6 + d20)를 실제로 굴려 가감한다. (미리보기/AI는 굴리지 않음)
  const base = mv.power * CFG.DMG_SCALE;
  const ABX = typeof abDamage === 'function' ? abDamage(att, def, mv, mt, eff) : { mul: 1, stab: 1, crit: 1.5 };
  const stab = att.types.includes(mt) || ABX.alwaysStab ? (ABX.stab || 1.5) : 1;
  const crit = opts.crit ?? false;
  let dmg = Math.floor(base * stab * eff * (crit ? ABX.crit : 1) * ABX.mul);
  let bonus = null;
  if (opts.roll) { bonus = rollBonus(); dmg += bonus.delta; }
  return { dmg: Math.max(1, dmg), eff, crit, bonus, mt };
}// 보너스 주사위: 6면체 [+ + - - 0 0]. 0이면 변화 없음, +/-면 d20을 굴려 절반(소수점 버림)을 더하거나 뺀다.
function rollBonus() {
  const face = ['+', '+', '-', '-', '0', '0'][Math.floor(Math.random() * 6)];
  if (face === '0') return { face, d20: null, delta: 0 };
  const d20 = rnd20(), half = Math.floor(d20 / 2);
  return { face, d20, delta: face === '+' ? half : -half };
}
// 보너스 주사위를 굴리고 화면 연출까지 요청한다. (실제 판정에서만 사용)
const _rollBonus = rollBonus;
rollBonus = function () { const b = _rollBonus(); if (typeof DiceFx !== 'undefined') DiceFx.bonus(b.face, b.d20, b.delta); return b; };
// ---- 확률은 모두 5% 단위 (오프라인 d20 주사위: 1칸 = 5%) ----
const snap5 = p => Math.round(p / 5) * 5;
// pct(%)의 확률로 성공. d20을 굴려 (21 − pct/5) 이상이 나오면 성공하는 것과 같다.
// tag를 주면 화면에 판정 주사위(d20)를 보여 준다.
const chance = (pct, tag) => {
  const need = snap5(pct) / 5;
  let v;
  if (tag === '명중' && Dice.forced != null) { v = Dice.forced; Dice.forced = null; } else { v = rnd20(); if (tag === '명중' && Dice.twice) v = Math.max(v, rnd20()); }   // 직접 굴린 눈은 그대로 사용. 더블는 높은 눈
  const ok = v >= 21 - need;   // need = 성공하는 눈의 개수
  if (tag && typeof DiceFx !== 'undefined') DiceFx.check(v, need, ok, tag);
  return ok;
};
const Dice = { forced: null, twice: false };
const rnd20 = () => 1 + Math.floor(Math.random() * 20);
// ---- 속성 주사위 (d20): 1~18 = 타입 18종(TYPE_KO 순서), 19 = 다시 굴리기, 20 = 원하는 타입 선택 ----
const TYPE_DIE = Object.keys(TYPE_KO);
// choose: 20이 나왔을 때 타입을 고르는 함수 () => 타입 id. 반환: { type, rolls: [d20 눈...], chosen: 선택으로 정했는지 }
function rollTypeDie(choose) {
  const rolls = [];
  for (let i = 0; i < 100; i++) {
    const d = rnd20();
    rolls.push(d);
    if (d <= TYPE_DIE.length) return { type: TYPE_DIE[d - 1], rolls, chosen: false };
    if (d === 20) return { type: choose ? choose() : TYPE_DIE[Math.floor(Math.random() * TYPE_DIE.length)], rolls, chosen: true };
    // 19: 다시 굴리기
  }
}
// 급소: 5% / 10% / 50% / 100%
const critChance = (mv, user) => [0.05, 0.10, 0.5, 1][Math.min(3, ((mv.fx && mv.fx.crit) || 0) + (user && typeof ab === 'function' && ab(user) === '대운' ? 1 : 0))];
// 명중률 = 기준 80% + 5%p × (공격자 명중등급 − 방어자 방어등급) + 특성 보정, 5%~100%
// 필중 기술(명중 없음)은 100%, 일격필살은 기술 고유 명중률을 5단위로 사용
// 다음 턴의 행동을 제약하는 변화 기술(잠듦·마비·혼란)은 기본 명중률에서 이만큼(%p) 깎는다.
// 잠듦·얼음: 최대 2턴 행동 불가(1턴 쉰 뒤 20% 해제) / 마비: 매 턴 25% 행동 불가 + 스피드 −2 / 혼란: 1~2턴 동안 제약
const CTRL_ACC_PENALTY = { slp: 30, frz: 30, par: 15, cnf: 10 };
const ctrlPenalty = mv => (mv.cls === 'status' && mv.fx && mv.fx.ailment && CTRL_ACC_PENALTY[mv.fx.ailment]) || 0;
function hitChance(att, def, mv) {
  if (mv.acc == null) return 1;
  if (typeof abHit === 'function') { const h = abHit(att, def, mv); if (h.sure) return 1; var accD = h.acc, evaD = h.eva; } else { var accD = 0, evaD = 0; }   // 특성에 의한 보정
  const base = mv.fx && mv.fx.ohko ? snap5(mv.acc) : CFG.BASE_ACC;
  // 「천진」: 상대의 명중·방어 등급 변화를 계산에서 무시한다
  const aGrade = typeof ab === 'function' && ab(def, att) === '천진' ? att.stats.atk : effAttack(att);
  const dGrade = typeof ab === 'function' && ab(att, def) === '천진' ? def.stats.def : effDefense(def);
  const p = base - ctrlPenalty(mv) + GRADE_PCT * (aGrade - dGrade) + GRADE_PCT * (accD - evaD);
  return Math.max(5, Math.min(100, snap5(p))) / 100;
}


