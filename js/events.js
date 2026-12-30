// 특수 이벤트 카드: 탐험 권한이 없는 포켓몬이 '탐험' 대신 이 덱에서 한 장을 뽑는다. (오프라인: 42장 덱, 다 쓰면 버린 더미를 섞는다)
const EVENT_COLOR = { good: '#4ade80', bad: '#f87171', neutral: '#a5b4fc', curse: '#f472b6', comeback: '#fb923c' };
const EVENT_KIND_KO = { good: '행운', bad: '재난', neutral: '평범', curse: '방해', comeback: '역전' };

// run(u): 카드를 뽑은 포켓몬 u 기준으로 효과를 적용한다 (비동기: 선택 팝업이 있을 수 있음)
const EVENTS = [
  // ---- 행운 ----
  { id: 'revive', ko: '부활의 약초', icon: '🌿', kind: 'good', copies: 3,
    text: '쓰러진 포켓몬 1마리를 HP 절반으로 부활시킨다 (뽑은 포켓몬 근처 빈 칸). 쓰러진 포켓몬이 없으면 뽑은 포켓몬이 HP 60 회복.',
    run: async u => {
      const dead = G.units.filter(x => x.team === u.team && !x.alive);
      if (!dead.length) { log('쓰러진 포켓몬이 없어 약초는 뽑은 포켓몬이 먹었다.'); heal(u, 60); return; }
      let t = dead[0];
      if (dead.length > 1) {
        if (isHumanTeam(u.team)) { const i = await askChoice('부활시킬 포켓몬을 고르세요', dead.map(d => ({ label: d.ko, sub: `최대 HP ${d.stats.hp}`, color: TYPE_COLOR[d.types[0]] }))); t = dead[i]; }
        else t = dead.slice().sort((a, b) => b.stats.hp - a.stats.hp)[0];
      }
      const tile = G.board.tiles.get(key(t.q, t.r)) && !G.board.tiles.get(key(t.q, t.r)).obs && !unitAt(t.q, t.r) ? G.board.tiles.get(key(t.q, t.r)) : freeTileNear(u);
      if (!tile) { log('부활시킬 빈 자리가 없다. 약초는 시들어 버렸다.'); return; }
      t.q = tile.q; t.r = tile.r; t.alive = true; t.hp = Math.max(1, Math.floor(t.stats.hp / 2));
      t.status = null; t.cnf = 0; t.stages = {};
      t.waitFor = null;
      if (!G.order.includes(t)) G.order.push(t);   // 이번 라운드에 이미 자리가 있었으면 다음 라운드부터 (두 번 행동하지 않게)
      log(`✨ ${t.ko}이(가) 부활했다! (HP ${t.hp})`, 'good'); float(t, '부활!', 'good'); Fx.heal(t);
    } },
  { id: 'teach', ko: '기술 교본', icon: '📖', kind: 'good', copies: 3,
    text: '원하는 속성을 고르고, 그 속성 기술 덱 맨 위 3장을 본다. 1장을 골라 배울 수 있다 (나머지는 덱 맨 아래).',
    run: async u => {
      const type = await chooseMoveType(u);
      const cards = []; for (let i = 0; i < 3; i++) { const id = drawMove(type); if (id) cards.push(id); }
      if (!cards.length) { log('그 속성의 기술 카드가 더 없다.'); return; }
      const val = id => { const m = MOVES[id]; return m.cls === 'status' ? statusScore(m) * 8 : attackScore(u.dex, m); };
      let pick;
      if (isHumanTeam(u.team)) {
        const opts = cards.map(id => ({ label: MOVES[id].ko, sub: moveSummary(MOVES[id]), color: TYPE_COLOR[MOVES[id].type] })); opts.push({ label: '배우지 않는다', color: '#888' });
        const i = await askChoice(`${TYPE_KO[type]} 기술 덱 맨 위 ${cards.length}장 — 1장을 고르세요`, opts, { col: true }); pick = i < cards.length ? cards[i] : null;
      } else pick = cards.slice().sort((a, b) => val(b) - val(a))[0];
      cards.filter(id => id !== pick).forEach(id => G.mdecks[type].unshift(id));   // 나머지는 덱 맨 아래로
      if (pick) await learnMove(u, pick);
    } },
  { id: 'berry', ko: '맛있는 열매', icon: '🍎', kind: 'good', copies: 3, text: '뽑은 포켓몬이 HP 50을 회복한다.', run: async u => { heal(u, 50); } },
  { id: 'herb', ko: '만병통치 약초', icon: '🍃', kind: 'good', copies: 2, text: '뽑은 포켓몬의 상태이상과 혼란이 회복된다.',
    run: async u => { if (u.status || u.cnf) { u.status = null; u.cnf = 0; log(`${u.ko}의 상태이상이 회복되었다!`, 'good'); float(u, '회복', 'good'); } else log('상태이상이 없어 효과가 없었다.'); } },
  { id: 'bag', ko: '도구 보따리', icon: '🎒', kind: 'good', copies: 3, text: '도구 d6를 굴려 나온 도구 카드를 1장 얻는다.',
    run: async u => {
      const d6 = rnd(1, 6), item = TOOL_D6[d6 - 1];
      DiceFx.manual = isHumanTeam(u.team); await DiceFx.tool(d6, ITEMS[item].ko, TEAM_NAME[u.team]);
      G.bags[u.team][item]++; log(`🎲 d6=${d6} → ${ITEMS[item].ko} 획득!`, 'good');
    } },
  { id: 'cheer', ko: '응원의 함성', icon: '📣', kind: 'good', copies: 2, text: '살아 있는 아군 전원의 명중이 1등급 오른다.',
    run: async u => { alive(u.team).forEach(a => applyStage(a, 'atk', 1)); } },
  { id: 'spring', ko: '신비한 샘물', icon: '⛲', kind: 'good', copies: 2, text: '살아 있는 아군 전원이 HP 25를 회복한다.',
    run: async u => { alive(u.team).forEach(a => heal(a, 25)); } },
  { id: 'lucky', ko: '행운의 별', icon: '🌟', kind: 'neutral', copies: 1, text: '카드를 한 장 더 뽑는다 (최대 3장까지 이어진다).', again: true, run: async () => { log('행운의 별! 한 장 더 뽑는다.', 'good'); } },
  { id: 'calm', ko: '평화로운 하루', icon: '☁️', kind: 'neutral', copies: 2, text: '아무 일도 일어나지 않았다.', run: async u => { log(`${u.ko}은(는) 느긋하게 쉬었다. 아무 일도 없었다.`); } },
  // ---- 재난 ----
  { id: 'poison', ko: '독 압정', icon: '📌', kind: 'bad', copies: 3, text: '독 압정을 밟아 독 상태가 된다. 이미 상태이상이면 HP 20 피해.',
    run: async u => { if (u.status) damageEvent(u, 20, '독 압정에 찔렸다'); else { log(`${u.ko}은(는) 독 압정을 밟았다!`, 'info'); applyAilment(u, 'psn', false); } } },
  { id: 'web', ko: '끈적끈적 거미줄', icon: '🕸️', kind: 'bad', copies: 2, text: '거미줄에 걸려 스피드가 1등급 떨어진다.', run: async u => { log(`${u.ko}은(는) 거미줄에 걸렸다!`, 'info'); applyStage(u, 'spe', -1); } },
  { id: 'rock', ko: '낙석 주의', icon: '🪨', kind: 'bad', copies: 2, text: '낙석! d20을 굴려 11 이상이면 피하고, 아니면 최대 HP의 1/8 피해.',
    run: async u => { if (chance(50, '낙석 회피')) log(`${u.ko}은(는) 낙석을 피했다!`, 'good'); else damageEvent(u, Math.max(1, Math.floor(u.stats.hp / 8)), '낙석에 맞았다'); } },
  { id: 'shroom', ko: '수상한 버섯', icon: '🍄', kind: 'bad', copies: 2, text: '이상한 버섯을 먹고 혼란에 빠진다.', run: async u => { log(`${u.ko}은(는) 수상한 버섯을 먹었다!`, 'info'); applyAilment(u, 'cnf', false); } },
  { id: 'pollen', ko: '마비 꽃가루', icon: '🌼', kind: 'bad', copies: 2, text: '꽃가루를 들이마셔 마비 상태가 된다.', run: async u => { log(`${u.ko}은(는) 꽃가루를 들이마셨다!`, 'info'); applyAilment(u, 'par', false); } },
  { id: 'thief', ko: '도둑 포켓몬', icon: '🦝', kind: 'bad', copies: 2, text: '도둑 포켓몬이 가방의 도구 1장(무작위)을 훔쳐 간다. 도구가 없으면 HP 10 피해.',
    run: async u => {
      const bag = G.bags[u.team], have = Object.keys(bag).filter(k => bag[k] > 0);
      if (!have.length) { damageEvent(u, 10, '도둑 포켓몬에게 얻어맞았다'); return; }
      const k = have[rnd(0, have.length - 1)]; bag[k]--; log(`도둑 포켓몬이 ${ITEMS[k].ko}을(를) 훔쳐 갔다!`, 'info');
    } },
  { id: 'fog', ko: '짙은 안개', icon: '🌫️', kind: 'bad', copies: 1, text: '안개 속에서 길을 잃어 명중이 1등급 떨어진다.', run: async u => { applyStage(u, 'atk', -1); } },
];
// ---- 방해: 재난을 상대에게 건다 (같은 재난 효과를 고른 적에게 적용) ----
[
  ['poison', '독 압정 뿌리기', '📌', '적 1마리를 독 상태로 만든다. 이미 상태이상이면 HP 20 피해.'],
  ['web', '거미줄 덫', '🕸️', '적 1마리의 스피드 −1.'],
  ['rock', '낙석 유도', '🪨', '적 1마리에게 낙석! 그 포켓몬이 d20 11 이상이면 피하고, 아니면 최대 HP의 1/8 피해.'],
  ['shroom', '버섯 선물', '🍄', '적 1마리를 혼란에 빠뜨린다.'],
  ['pollen', '꽃가루 살포', '🌼', '적 1마리를 마비시킨다.'],
  ['thief', '도둑 심부름', '🦝', '상대 가방의 도구 1장(무작위)을 없앤다. 도구가 없으면 고른 적에게 HP 10 피해.'],
  ['fog', '안개 소환', '🌫️', '적 1마리의 명중 −1.'],
].forEach(([base, ko, icon, text]) => {
  const run = EVENTS.find(e => e.id === base).run;
  EVENTS.push({ id: 'x_' + base, ko, icon, kind: 'curse', copies: 1, text, run: async u => {
    const foes = alive(1 - u.team);
    if (!foes.length) return;
    let t = curseTarget(u, base, foes);
    if (isHumanTeam(u.team)) t = foes[await askChoice(`${ko}: 대상을 고르세요`, foes.map(x => ({ label: x.ko, color: TEAM_COLOR[x.team], sub: `HP ${x.hp}/${x.stats.hp}${x.status ? ' · ' + ST_KO[x.status] : ''}` })), { col: true })];
    log(`😈 ${ko} → ${t.ko}!`, 'move'); centerOn(t);
    await run(t);
  } });
});
// 컴퓨터의 대상: 상태이상 카드는 아직 안 걸린 적 우선, 그중 HP가 가장 적은 적
function curseTarget(u, base, foes) {
  const fresh = foes.filter(x => (base === 'shroom' ? !x.cnf : ['poison', 'pollen'].includes(base) ? !x.status : true));
  return (fresh.length ? fresh : foes).slice().sort((a, b) => a.hp - b.hp)[0];
}
const EVENT_BY_ID = Object.fromEntries(EVENTS.map(e => [e.id, e]));
const EVENT_TOTAL = EVENTS.reduce((s, e) => s + e.copies, 0);

function damageEvent(u, n, msg) {
  n = Math.min(n, u.hp); u.hp -= n;
  log(`${u.ko}은(는) ${msg}! (-${n})`, 'dmg'); float(u, `-${n}`, 'dmg'); Fx.hit(u, .8);
}

// 덱: G.events(맨 위 = 배열 끝), G.eventDiscard
function buildEventDeck() {
  G.events = shuffle(EVENTS.flatMap(e => Array(e.copies).fill(e.id)));
  G.eventDiscard = [];
}
function drawEventCard() {
  if (!G.events.length) G.events = shuffle(G.eventDiscard.splice(0));
  return EVENT_BY_ID[G.events.pop()];
}

// 탐험 권한이 없는 포켓몬의 탐험 결과 "이벤트 카드 얻기": 특수 이벤트 카드를 뽑아 효과를 적용한다
async function exploreEvent(u) {
  const my = G;
  await Scene.popOut({ kind: 'event' }); await Scene.end();
  for (let n = 0; n < 3; n++) {   // 행운의 별은 최대 3장까지 이어진다
    const ev = drawEventCard();
    if (!ev) { log('이벤트 카드가 없다.'); break; }
    log(`🎴 이벤트 카드: ${ev.ko} — ${ev.text}`, ev.kind === 'bad' ? 'info' : 'good');
    await Cards.reveal({ html: Cards.event(ev), title: '특수 이벤트 카드!', sub: `${TEAM_NAME[u.team]} — ${u.ko}`, color: EVENT_COLOR[ev.kind], auto: isHumanTeam(u.team) ? 2400 : 2800 });
    if (G !== my) return;
    await ev.run(u);
    G.eventDiscard.push(ev.id);
    checkFaints();
    if (G.over || !ev.again) break;
  }
}