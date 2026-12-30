// 역전 카드 (전략모드): 내 포켓몬이 쓰러질 때마다 받는 강력한 카드. 손에 최대 2장, 내 차례에 1장 쓸 수 있고 행동을 소모하지 않는다.
// 오프라인: 카드 덱을 섞어 두고, 다 쓰면 버린 더미를 다시 섞는다.
const HAND_MAX = 2, STRIKE_DMG = 40, TIDE_HEAL = 40;

// 대상 고르기: 사람은 목록에서(취소 가능), 컴퓨터는 ai 함수로 고른다
async function pickUnit(user, title, list, ai) {
  if (!isHumanTeam(user.team)) return ai(list);
  const opts = list.map(x => ({ label: x.ko, color: TEAM_COLOR[x.team], sub: `HP ${x.alive ? x.hp : 0}/${x.stats.hp}` }));
  opts.push({ label: '취소', color: '#888' });
  const i = await askChoice(title, opts, { col: true });
  return i < list.length ? list[i] : null;
}
const lowestHp = list => list.slice().sort((a, b) => a.hp - b.hp)[0];
const fallenOf = team => G.units.filter(x => x.team === team && !x.alive);
const nearTo = (list, pos) => list.slice().sort((a, b) => hexDist(a, pos) - hexDist(b, pos))[0];
const spotsBeside = t => neighbors(G.board, G.board.tiles.get(key(t.q, t.r))).filter(n => !n.obs && !unitAt(n.q, n.r));

// can(u): 지금 쓸 수 있는가 / run(u): 효과 적용. 대상 선택을 취소하면 false (카드를 쓰지 않는다)
// 기술 파괴의 대상: 가장 쓸 만한 기술, 그리고 그 기술이 가장 위협적인 가까운 적
const moveValue = (u, m) => (m.cls === 'status' ? statusScore(m) * 8 : attackScore(u.dex, m));
const bestMoveOf = u => u.moves.slice().sort((a, b) => moveValue(u, MOVES[b.id]) - moveValue(u, MOVES[a.id]))[0];
const eraseScore = (e, u) => moveValue(e, MOVES[bestMoveOf(e).id]) - hexDist(e, u) * 3;

const COMEBACK = [
  { id: 'rage', ko: '분노의 일격', icon: '💢', copies: 2, text: '이번 차례의 다음 공격은 반드시 명중하고 피해가 2배. (공격하기 전에 사용)',
    can: u => !G.turn.acted, run: async u => { G.turn.rage = true; float(u, '분노!', 'good'); } },
  { id: 'veil', ko: '수호의 장막', icon: '🛡️', copies: 2, text: '아군 1마리가 다음에 받는 공격 피해를 1번 무효로 한다.',
    can: u => alive(u.team).some(a => !a.veil),
    run: async u => {
      const t = await pickUnit(u, '장막을 씌울 아군', alive(u.team).filter(a => !a.veil), lowestHp); if (!t) return false;
      t.veil = true; float(t, '장막', 'good');
    } },
  { id: 'revive', ko: '긴급 소생', icon: '💖', copies: 1, text: '쓰러진 아군 1마리를 HP 절반으로 부활시킨다 (지금 포켓몬 근처).',
    can: u => fallenOf(u.team).length > 0,
    run: async u => {
      const t = await pickUnit(u, '부활시킬 포켓몬', fallenOf(u.team), l => l.slice().sort((a, b) => b.stats.hp - a.stats.hp)[0]); if (!t) return false;
      const tile = freeTileNear(u); if (!tile) { log('부활시킬 빈 자리가 없다.'); return false; }
      Object.assign(t, { q: tile.q, r: tile.r, alive: true, hp: Math.max(1, Math.floor(t.stats.hp / 2)), status: null, cnf: 0, stages: {}, veil: false, bound: false, waitFor: null });
      if (!G.order.includes(t)) G.order.push(t);
      float(t, '부활!', 'good'); Fx.heal(t);
    } },
  { id: 'chase', ko: '추격', icon: '⚡', copies: 2, text: '이번 차례에 공격한 뒤 사용: 한 번 더 공격할 수 있고 이동력 +3.',
    can: u => G.turn.acted && !G.turn.skipped,
    run: async u => { G.turn.acted = false; G.turn.moveLeft += 3; G.turn.moveMax += 3; float(u, '추격!', 'good'); } },
  { id: 'strike', ko: '지원 포격', icon: '☄️', copies: 2, text: `거리와 상관없이 적 1마리에게 ${STRIKE_DMG} 피해.`,
    can: u => alive(1 - u.team).length > 0,
    run: async u => {
      const t = await pickUnit(u, '포격할 적', alive(1 - u.team), l => l.find(x => x.hp <= STRIKE_DMG) || lowestHp(l)); if (!t) return false;
      centerOn(t);
      if (t.veil) { t.veil = false; log(`${t.ko}의 수호의 장막이 포격을 막았다!`, 'good'); float(t, '무효', 'st'); return; }
      damageEvent(t, STRIKE_DMG, '지원 포격을 맞았다');
    } },
  { id: 'allout', ko: '총공격', icon: '📣', copies: 2, text: '살아 있는 아군 전원의 명중·스피드 +1.',
    can: u => true, run: async u => { alive(u.team).forEach(a => { applyStage(a, 'atk', 1); applyStage(a, 'spe', 1); }); } },
  { id: 'tide', ko: '생명의 물결', icon: '🌊', copies: 2, text: `살아 있는 아군 전원이 HP ${TIDE_HEAL} 회복, 상태이상과 혼란 해제.`,
    can: u => alive(u.team).some(a => a.hp < a.stats.hp || a.status || a.cnf),
    run: async u => { alive(u.team).forEach(a => { a.status = null; a.cnf = 0; a.slpT = 0; if (a.hp < a.stats.hp) heal(a, TIDE_HEAL); }); } },
  { id: 'chain', ko: '속박의 사슬', icon: '⛓️', copies: 2, text: '적 1마리는 다음 차례를 쉰다.',
    can: u => alive(1 - u.team).some(e => !e.bound),
    run: async u => {
      const t = await pickUnit(u, '속박할 적', alive(1 - u.team).filter(e => !e.bound), l => nearTo(l, u)); if (!t) return false;
      t.bound = true; float(t, '속박', 'st');
    } },
  { id: 'mist', ko: '약화의 안개', icon: '🌫️', copies: 2, text: '살아 있는 적 전원의 명중·방어 −1.',
    can: u => alive(1 - u.team).length > 0, run: async u => { alive(1 - u.team).forEach(e => { applyStage(e, 'atk', -1, u); applyStage(e, 'def', -1, u); }); } },
  { id: 'erase', ko: '기술 파괴', icon: '✂️', copies: 5, text: '적 1마리의 기술 카드 1개를 골라 게임에서 제거한다.',
    can: u => alive(1 - u.team).some(e => e.moves.length),
    run: async u => {
      const foes = alive(1 - u.team).filter(e => e.moves.length);
      const t = await pickUnit(u, '기술을 제거할 적', foes, l => l.slice().sort((a, b) => eraseScore(b, u) - eraseScore(a, u))[0]); if (!t) return false;
      let slot = t.slots.indexOf(bestMoveOf(t));
      if (isHumanTeam(u.team)) {
        const idx = t.slots.map((s, i) => (s ? i : -1)).filter(i => i >= 0);
        const opts = idx.map(i => { const m = MOVES[t.slots[i].id]; return { label: m.ko, sub: moveSummary(m), color: TYPE_COLOR[m.type] }; });
        opts.push({ label: '취소', color: '#888' });
        const c = await askChoice(`${t.ko}의 어떤 기술을 제거할까요?`, opts, { col: true });
        if (c >= idx.length) return false;
        slot = idx[c];
      }
      const gone = MOVES[t.slots[slot].id];
      t.slots[slot] = null; syncMoves(t);
      log(`${t.ko}의 기술 「${gone.ko}」 카드가 제거되었다!`, 'dmg'); float(t, '기술 제거', 'st');
    } },
  { id: 'ambush', ko: '기습 이동', icon: '🌀', copies: 2, text: '지금 포켓몬을 원하는 적의 바로 옆 칸으로 옮긴다.',
    can: u => alive(1 - u.team).some(e => spotsBeside(e).length),
    run: async u => {
      const t = await pickUnit(u, '기습할 적', alive(1 - u.team).filter(e => spotsBeside(e).length), lowestHp); if (!t) return false;
      const spot = spotsBeside(t).sort((a, b) => b.h - a.h)[0];
      u.q = spot.q; u.r = spot.r; renderAll(); centerOn(u); float(u, '기습!', 'good');
    } },
  { id: 'awaken', ko: '각성 진화', icon: '✨', copies: 1, text: '아군 1마리를 바로 진화시킨다 (최종 진화한 포켓몬은 메가진화).',
    can: u => alive(u.team).some(a => stoneTargets(a.dex).length),
    run: async u => {
      const t = await pickUnit(u, '진화시킬 아군', alive(u.team).filter(a => stoneTargets(a.dex).length), l => l.slice().sort((a, b) => b.hp - a.hp)[0]); if (!t) return false;
      const forms = stoneTargets(t.dex); let to = forms[rnd(0, forms.length - 1)];
      if (forms.length > 1 && isHumanTeam(u.team)) to = forms[await askChoice(`${t.ko}의 진화 형태를 고르세요`, forms.map(id => ({ label: DEX[id].ko, color: TYPE_COLOR[DEX[id].types[0]], sub: `HP ${hpOf(id)}` })), { col: true })];
      await playEvolution(t, to);
    } },
  { id: 'banish', ko: '강제 귀환', icon: '🌪️', copies: 1, text: '적 1마리를 상대 시작 지점으로 돌려보낸다.',
    can: u => alive(1 - u.team).some(e => recallTile(e)),
    run: async u => {
      const t = await pickUnit(u, '돌려보낼 적', alive(1 - u.team), l => nearTo(l, u)); if (!t) return false;
      const tile = recallTile(t); if (!tile) return false;
      t.q = tile.q; t.r = tile.r; float(t, '귀환', 'st');
    } },
];
const COMEBACK_BY_ID = Object.fromEntries(COMEBACK.map(c => [c.id, c]));
const COMEBACK_PRIORITY = ['revive', 'strike', 'awaken', 'chase', 'erase', 'rage', 'tide', 'chain', 'veil', 'ambush', 'allout', 'mist', 'banish'];
const comebackCard = id => ({ ...COMEBACK_BY_ID[id], kind: 'comeback' });   // 카드 그림은 이벤트 카드와 같은 틀

function buildComebackDeck() {
  G.cdeck = shuffle(COMEBACK.flatMap(c => Array(c.copies).fill(c.id)));
  G.cdiscard = [];
  G.hands = [[], []];
}
function drawComeback() {
  if (!G.cdeck.length) G.cdeck = shuffle(G.cdiscard.splice(0));
  return G.cdeck.pop() || null;
}
const comebackRank = id => COMEBACK_PRIORITY.indexOf(id);
async function chooseCardId(team, ids, title) {
  if (!isHumanTeam(team)) return ids.slice().sort((a, b) => comebackRank(a) - comebackRank(b))[0];
  const i = await askChoice(title, ids.map(id => { const c = COMEBACK_BY_ID[id]; return { label: `${c.icon} ${c.ko}`, sub: c.text, color: EVENT_COLOR.comeback }; }), { col: true });
  return ids[i];
}

// 쓰러진 포켓몬마다 쓰러진 쪽이 역전 카드를 받는다 (차례가 끝날 때)
async function runFaintDraws() {
  const my = G;
  for (const team of [0, 1]) {
    while (G.faintDraws[team] > 0) {
      G.faintDraws[team]--;
      if (G.over) return;
      const got = drawComeback();
      if (!got) continue;
      const hand = G.hands[team], c = COMEBACK_BY_ID[got];
      hand.push(got);
      log(`🃏 ${TEAM_NAME[team]}: 역전 카드 「${c.ko}」 획득 — ${c.text}`, 'good');
      await Cards.reveal({ html: Cards.event(comebackCard(got)), title: '역전 카드 획득!', sub: TEAM_NAME[team], color: EVENT_COLOR.comeback, auto: isHumanTeam(team) ? 2600 : 2200 });
      if (G !== my) return;
      if (hand.length > HAND_MAX) {
        const keep = hand.slice();
        let drop;
        if (isHumanTeam(team)) drop = await chooseCardId(team, keep, `손에는 ${HAND_MAX}장까지입니다. 버릴 카드를 고르세요`);
        else drop = keep.slice().sort((a, b) => comebackRank(b) - comebackRank(a))[0];
        if (G !== my) return;
        hand.splice(hand.indexOf(drop), 1); G.cdiscard.push(drop);
        log(`${TEAM_NAME[team]}: 「${COMEBACK_BY_ID[drop].ko}」 카드를 버렸다.`, 'info');
      }
    }
  }
}

const canUseCard = (u, id) => !isQuick() && !!G.turn && G.turn.unit === u && !G.turn.ended && !G.turn.card && !G.turn.skipped && COMEBACK_BY_ID[id].can(u);

async function useComeback(u, id) {
  if (G.busy || G.over || !canUseCard(u, id)) return false;
  const my = G, turn = G.turn, c = COMEBACK_BY_ID[id];
  G.busy = true; renderAll();
  try {
    if (await c.run(u) === false || G !== my) return false;
    const hand = G.hands[u.team];
    hand.splice(hand.indexOf(id), 1); G.cdiscard.push(id);
    turn.card = id;
    G.stats.cards[id] = (G.stats.cards[id] || 0) + 1;
    log(`🃏 ${TEAM_NAME[u.team]}이(가) 역전 카드 「${c.ko}」을(를) 사용했다!`, 'round'); Sfx.play('event');
    checkFaints();
    return true;
  } finally {
    if (G === my) { G.busy = false; UI.mode = G.turn.moveLeft > 0 ? 'move' : 'idle'; UI.move = null; renderAll(); }
  }
}

// ---- 컴퓨터 ----
// phase: 'start' 이동·공격 전 / 'after' 공격 후. 카드를 썼으면 그 id 를 돌려준다
async function aiComeback(u, phase) {
  if (isQuick() || !G.hands || G.turn.card) return null;
  const hand = G.hands[u.team];
  const full = hand.length >= HAND_MAX, foes = alive(1 - u.team), mine = alive(u.team);
  const near = nearestEnemyDist(u, u);
  const attack = () => aiBestAttack(u, [...reachable(G.board, G.units, u, G.turn.moveLeft).keys()].map(k => [k, G.board.tiles.get(k)])).score;
  const want = {
    revive: () => true,
    awaken: () => true,
    erase: () => full || near <= 9,
    strike: () => full || foes.some(e => e.hp <= STRIKE_DMG),
    tide: () => mine.reduce((s, a) => s + a.stats.hp - a.hp, 0) >= 80,
    chain: () => near <= 8,
    veil: () => full || mine.some(a => a.hp < a.stats.hp * 0.6 && nearestEnemyDist(a, a) <= 5),
    allout: () => near <= 9,
    mist: () => near <= 9,
    banish: () => foes.some(e => mine.some(a => a.hp < a.stats.hp * 0.35 && hexDist(a, e) <= 3)),
    rage: () => phase === 'start' && attack() > 30,
    ambush: () => phase === 'start' && attack() <= 3,
    chase: () => phase === 'after' && near <= 8,
  };
  for (const id of hand.slice().sort((a, b) => comebackRank(a) - comebackRank(b))) {
    if (!canUseCard(u, id) || !want[id]()) continue;
    if (await useComeback(u, id)) return id;
  }
  return null;
}
