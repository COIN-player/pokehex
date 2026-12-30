// 전략모드 전용: 작전 토큰(팀 명령)
const TACTICS = {
  gain: 2, max: 4, underdog: 1,   // 라운드마다 +2, 처치 수가 적은 팀은 +1, 최대 4
  chargeMove: 3,
  cost: { tool: 1, move: 1, charge: 1, double: 1, evolve: 3, event: 2, pokemon: 3 },
};

const tacticsOn = () => !isQuick() && !!G && !!G.tokens;
const canCmd = (u, id) => tacticsOn() && !!G.turn && !G.turn.cmd && G.tokens[u.team] >= TACTICS.cost[id];
function payCmd(u, id) { G.tokens[u.team] -= TACTICS.cost[id]; G.turn.cmd = id; log(`${TEAM_NAME[u.team]}: 작전 토큰 ${TACTICS.cost[id]}개 사용 (남은 토큰 ${G.tokens[u.team]})`, 'info'); }

function tacticsRound() {   // 라운드 시작: 토큰 지급
  if (!tacticsOn()) return;
  for (const t of [0, 1]) G.tokens[t] = Math.min(TACTICS.max, G.tokens[t] + TACTICS.gain + (G.kos[t] < G.kos[1 - t] ? TACTICS.underdog : 0));
}

// ---- 팀 명령: 돌격 / 더블 / 진화 ----
function recallTile(u) {
  const near = G.board.corners[u.team].flatMap(c => [c, ...neighbors(G.board, c)]);
  return near.find(t => !t.obs && !unitAt(t.q, t.r));
}
function command(u, id) {
  if (G.busy || G.over || G.turn.unit !== u || G.turn.ended || !canCmd(u, id)) return false;
  if (id === 'charge') {
    payCmd(u, id); G.turn.moveLeft += TACTICS.chargeMove; G.turn.moveMax += TACTICS.chargeMove;
    log(`🏃 ${u.ko} 돌격! 이동력 +${TACTICS.chargeMove}`, 'good'); UI.mode = 'move';
  } else if (id === 'double') {
    if (G.turn.acted) return false;   // 명중 주사위를 굴리기 전에만 고를 수 있다
    payCmd(u, id); G.turn.double = true;
    log(`🎲 ${u.ko}: 더블! 이번 공격의 명중 주사위를 2번 굴려 하나라도 성공하면 명중`, 'good'); float(u, '더블', 'good');
  } else return false;
  if (G.stats) G.stats.cmds[id] = (G.stats.cmds[id] || 0) + 1;
  renderAll();
  return true;
}

// ---- 진화 (토큰 3): 아군 1마리를 바로 진화. 대상 고르기를 취소하면 토큰을 쓰지 않는다 ----
const canEvolveAlly = u => alive(u.team).some(a => stoneTargets(a.dex).length);
async function tokenEvolve(u) {
  if (G.busy || G.over || G.turn.unit !== u || G.turn.ended || !canCmd(u, 'evolve') || !canEvolveAlly(u)) return false;
  const my = G;
  G.busy = true; renderAll();
  try {
    if (await COMEBACK_BY_ID.awaken.run(u) === false || G !== my) return false;   // 대상·형태 선택은 각성 진화 카드와 같다
    payCmd(u, 'evolve'); G.stats.cmds.evolve = (G.stats.cmds.evolve || 0) + 1;
    return true;
  } finally {
    if (G === my) { G.busy = false; UI.mode = G.turn.moveLeft > 0 ? 'move' : 'idle'; UI.move = null; renderAll(); }
  }
}

// ---- 컴퓨터 ----
// 이동·공격 전에 쓰는 명령: 진화 → 더블 → 돌격. 동료를 더 데려올 수 있으면 탐험 비용 3을 남긴다
async function aiPreCommand(u) {
  if (!tacticsOn() || G.turn.cmd) return;
  const spare = G.tokens[u.team] - (canExplore(u) ? TACTICS.cost.pokemon : 0);
  if (canCmd(u, 'evolve') && canEvolveAlly(u) && (G.tokens[u.team] >= TACTICS.max || !canExplore(u)) && Math.random() < 0.6) return tokenEvolve(u);
  if (spare < 1) return;
  const best = extra => aiBestAttack(u, [...reachable(G.board, G.units, u, G.turn.moveLeft + extra).keys()].map(k => [k, G.board.tiles.get(k)])).score;
  if (best(0) > 25) { if (Math.random() < 0.6) command(u, 'double'); return; }
  if (best(0) <= 3 && best(TACTICS.chargeMove) > 3) command(u, 'charge');
}
// 턴 끝의 명령 선택
async function aiCommand(u) {
  if (!tacticsOn() || G.turn.cmd) return;
  const tok = G.tokens[u.team];
  if (canExplore(u)) {
    if (canCmd(u, 'pokemon') && Math.random() < 0.8) return explore(u, 'pokemon');
    if (tok >= TACTICS.max && canCmd(u, 'tool')) return explore(u, Math.random() < 0.3 ? 'event' : Math.random() < 0.5 ? 'tool' : 'move');
    if (Math.random() < 0.15 && canCmd(u, 'tool')) return explore(u, Math.random() < 0.5 ? 'tool' : 'move');
    return;   // 동료를 데려오려고 토큰을 모은다
  }
  if (canCmd(u, 'event') && Math.random() < 0.5) return explore(u, 'event');
  if (tok >= 2 && Math.random() < 0.5 && canCmd(u, 'tool')) return explore(u, Math.random() < 0.5 ? 'tool' : 'move');
}
