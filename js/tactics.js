// 전략모드 전용: 작전 토큰(팀 명령) + 유물 운반
const TACTICS = {
  gain: 2, max: 4, underdog: 1,   // 라운드마다 +2, 점수가 뒤진 팀은 +1, 최대 4
  cost: { tool: 1, move: 1, charge: 1, brace: 1, recall: 2, event: 2, pokemon: 3 },
  chargeMove: 3, braceCut: 0.3,
  relicPts: 3, relicSlow: 2,   // 다른 아군이 점령 중인 거점의 바로 옆 칸까지 가져오면 배달 성공
};
const RELIC_ICON = '🏺';

const tacticsOn = () => !isQuick() && !!G && !!G.tokens;
const canCmd = (u, id) => tacticsOn() && !!G.turn && !G.turn.cmd && G.tokens[u.team] >= TACTICS.cost[id];
function payCmd(u, id) { G.tokens[u.team] -= TACTICS.cost[id]; G.turn.cmd = id; log(`${TEAM_NAME[u.team]}: 작전 토큰 ${TACTICS.cost[id]}개 사용 (남은 토큰 ${G.tokens[u.team]})`, 'info'); }

function tacticsRound() {   // 라운드 시작: 토큰 지급, 배달된 유물은 중앙에 다시 놓인다
  if (!tacticsOn()) return;
  for (const t of [0, 1]) G.tokens[t] = Math.min(TACTICS.max, G.tokens[t] + TACTICS.gain + (G.score[t] < G.score[1 - t] ? TACTICS.underdog : 0));
  if (G.relic.away) { Object.assign(G.relic, { away: false, q: 0, r: 0, carrier: null }); log(`${RELIC_ICON} 유물이 중앙에 다시 나타났다!`, 'round'); }
}

const isCarrier = u => !!(G.relic && G.relic.carrier === u);
const heldPoints = (team, carrier) => G.points.filter(p => { const h = unitAt(p.q, p.r); return h && h !== carrier && h.team === team; });
const canDeliver = (team, pos, carrier) => heldPoints(team, carrier).some(p => hexDist(pos, p) === 1);

function relicDeliver() {
  const c = G.relic.carrier;
  if (!c || !c.alive || G.relic.away || !canDeliver(c.team, c, c)) return;
  Object.assign(G.relic, { carrier: null, away: true });
  G.score[c.team] += TACTICS.relicPts;
  log(`${RELIC_ICON} ${TEAM_NAME[c.team]}이(가) 유물을 거점에 가져왔다! +${TACTICS.relicPts}점 · 점수 ${G.score[0]} : ${G.score[1]}`, 'round'); float(c, `+${TACTICS.relicPts}점`, 'good');
  if (G.stats) G.stats.delivers[c.team]++;
  finishByScore();
}

function relicDrop(u, why) {
  if (!isCarrier(u)) return;
  Object.assign(G.relic, { q: u.q, r: u.r, carrier: null });
  log(`${RELIC_ICON} ${u.ko}이(가) ${why} 유물을 떨어뜨렸다!`, 'good');
  if (G.stats) G.stats.drops++;
}

// 이동·돌진을 마친 포켓몬: 유물을 줍는다. 운반자나 거점 지킴이가 자리를 잡으면 배달
function relicAfterMove(u) {
  if (!tacticsOn() || !u.alive || G.relic.away) return;
  if (!G.relic.carrier && u.q === G.relic.q && u.r === G.relic.r) {
    G.relic.carrier = u; log(`${RELIC_ICON} ${TEAM_NAME[u.team]}의 ${u.ko}이(가) 유물을 들었다!`, 'good'); float(u, '유물!', 'good');
    if (G.turn && G.turn.unit === u) G.turn.moveLeft = Math.max(0, G.turn.moveLeft - TACTICS.relicSlow);
    if (G.stats) G.stats.pickups[u.team]++;
  }
  relicDeliver();
}

// ---- 팀 명령 3종 (돌격 / 버티기 / 긴급 귀환) ----
function recallTile(u) {
  const near = G.board.corners[u.team].flatMap(c => [c, ...neighbors(G.board, c)]);
  return near.find(t => !t.obs && !unitAt(t.q, t.r));
}
function command(u, id) {
  if (G.busy || G.over || G.turn.unit !== u || G.turn.ended || !canCmd(u, id)) return false;
  if (id === 'charge') {
    payCmd(u, id); G.turn.moveLeft += TACTICS.chargeMove; G.turn.moveMax += TACTICS.chargeMove;
    log(`🏃 ${u.ko} 돌격! 이동력 +${TACTICS.chargeMove}`, 'good'); UI.mode = 'move';
  } else if (id === 'brace') {
    payCmd(u, id); u.brace = true; log(`🛡 ${u.ko} 버티기! 다음 차례까지 넉백되지 않고 받는 피해 -${TACTICS.braceCut * 100}%`, 'good');
  } else if (id === 'recall') {
    const t = recallTile(u); if (!t) return false;
    payCmd(u, id); relicDrop(u, '긴급 귀환하며'); u.q = t.q; u.r = t.r; G.turn.moveLeft = 0; UI.mode = 'idle';
    log(`↩ ${u.ko}이(가) 시작 지점으로 귀환했다.`, 'move'); centerOn(u);
  } else return false;
  if (G.stats) G.stats.cmds[id] = (G.stats.cmds[id] || 0) + 1;
  renderAll();
  return true;
}

// ---- 컴퓨터 ----
function aiRelicFetcher(team) {   // 바닥의 유물을 가지러 갈 한 마리 (가장 가까운 아군)
  if (!tacticsOn() || G.relic.away || G.relic.carrier) return null;
  return alive(team).sort((a, b) => hexDist(a, G.relic) - hexDist(b, G.relic))[0] || null;
}
// 유물 때문에 먼저 가야 할 칸(go: 이번 턴에 바로 이동) 또는 향해야 할 목표(goal)를 정한다. 필요하면 돌격 명령.
function aiRelicPlan(u) {
  if (!tacticsOn() || G.relic.away) return {};
  const carrying = isCarrier(u), fetch = !carrying && aiRelicFetcher(u.team) === u;
  const c = G.relic.carrier;
  if (carrying || fetch) {
    const spots = carrying ? heldPoints(u.team, u) : [];
    const best = budget => {
      const reach = reachable(G.board, G.units, u, budget);
      const gapTo = (t, list) => Math.min(...list.map(p => Math.abs(hexDist(t, p) - 1)));
      const gap = t => (!carrying ? hexDist(t, G.relic) : gapTo(t, spots.length ? spots : G.points));   // 지킴이가 없으면 거점 옆에서 기다린다
      const score = k => gap(G.board.tiles.get(k)) * 10 + reach.get(k).cost * 0.1;
      const k = [...reach.keys()].sort((a, b) => score(a) - score(b))[0];
      return { k, done: (!carrying || spots.length > 0) && k != null && gap(G.board.tiles.get(k)) === 0 };
    };
    let b = best(G.turn.moveLeft);
    if (!b.done && canCmd(u, 'charge') && best(G.turn.moveLeft + TACTICS.chargeMove).done) { command(u, 'charge'); b = best(G.turn.moveLeft); }
    return { go: b.k };
  }
  const near = (list, to, n) => [...list].sort((a, b) => hexDist(a, to) - hexDist(b, to)).slice(0, n);
  if (c && c.team === u.team && !heldPoints(u.team, c).length) {   // 배달처 만들기: 운반자에게 가까운 거점을 한 마리가 차지한다
    const p = near(G.points, c, 1)[0];
    if (near(alive(u.team).filter(x => x !== c), p, 1)[0] === u) {
      const k = key(p.q, p.r);
      return reachable(G.board, G.units, u, G.turn.moveLeft).has(k) ? { go: k } : { goal: p };
    }
  }
  if (c && c.team !== u.team && near(alive(u.team), c, 2).includes(u)) return { goal: c };   // 가까운 두 마리만 추격, 나머지는 거점
  return {};
}
// 턴 끝의 명령 선택
async function aiCommand(u) {
  if (!tacticsOn() || G.turn.cmd) return;
  const tok = G.tokens[u.team];
  const danger = nearestEnemyDist(u, u) <= 4;
  if (isCarrier(u) && danger) { if (command(u, 'brace')) return; }
  if (!isCarrier(u) && u.hp / u.stats.hp < 0.2 && danger && Math.random() < 0.6 && command(u, 'recall')) return;
  if (canExplore(u)) {
    if (canCmd(u, 'pokemon') && Math.random() < 0.8) return explore(u, 'pokemon');
    if (tok >= TACTICS.max && canCmd(u, 'tool')) return explore(u, Math.random() < 0.5 ? 'tool' : 'move');
    if (Math.random() < 0.15 && canCmd(u, 'tool')) return explore(u, Math.random() < 0.5 ? 'tool' : 'move');
    return;   // 동료를 데려오려고 토큰을 모은다
  }
  if (tok >= 2 && Math.random() < 0.5 && canCmd(u, 'tool')) return explore(u, Math.random() < 0.5 ? 'tool' : 'move');
}
