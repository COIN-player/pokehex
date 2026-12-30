// 간단한 컴퓨터 상대: 이동 가능한 모든 칸 × 모든 기술 × 조준 방향을 평가해 가장 좋은 행동을 고른다.
function aiAims(pos, mv) {
  if (!needsAim(mv)) return [null];
  if (mv.shape === 'circle') return circleCenters(G.board, pos, mv).map(t => ({ q: t.q, r: t.r }));
  return [0, 1, 2, 3, 4, 5];
}

function aiScore(u, pos, mv, aim) {
  const f = mv.fx || {};
  const tiles = areaTiles(G.board, pos, mv, aim);
  let s = 0;
  if (mv.shape === 'self') {
    if (f.heal) { const miss = 1 - u.hp / u.stats.hp; s += miss > 0.3 ? miss * 70 : 0; if (f.selfAilment) s -= 20; }
    if (f.stats) f.stats.forEach(([st, c]) => { if ((u.stages[st] || 0) < 2 && c > 0) s += 9 * c; });
    return s;
  }
  if (!tiles.length) return 0;
  const ks = new Set(tiles.map(t => key(t.q, t.r)));
  const targets = G.units.filter(x => x.alive && x !== u && ks.has(key(x.q, x.r)));
  for (const t of targets) {
    const ally = t.team === u.team;
    if (mv.cls === 'status') {
      if (ally) continue;
      const hc = hitChance(u, t, mv);
      if (f.ailment && f.ailment !== 'cnf' && !t.status) s += (f.ailment === 'slp' ? 40 : f.ailment === 'par' ? 30 : 22) * hc;
      else if (f.ailment === 'cnf' && !t.cnf) s += 18 * hc;
      if (f.stats) f.stats.forEach(([st, c]) => { if (c < 0 && (t.stages[st] || 0) > -2) s += 7 * -c * hc; });
      continue;
    }
    if (ally && !G.ff) continue;
    const n = f.hits ? (f.hits[0] + f.hits[1]) / 2 : 1;
    let d = f.ohko ? t.hp : calcDamage(u, t, mv, { rand: 0.925, crit: false }).dmg * n;
    d *= hitChance(u, t, mv);
    let v = Math.min(d, t.hp) / t.stats.hp * 100 + (d >= t.hp ? 40 : 0);
    if (f.ailment && !t.status && f.ailChance) v += f.ailChance / 100 * 8;
    s += ally ? -v * 1.4 : v;
  }
  if (f.selfDestruct) s -= 40 + 60 * (u.hp / u.stats.hp);
  if (f.recoil) s -= 5;
  return s;
}

function aiBestAttack(u, positions) {
  let best = { score: 0 };
  const list = unitMoves(u);
  for (const [k, pos] of positions) {
    const bonus = pos.h * 1.5;
    list.forEach((slot, i) => {
      const mv = mvOf(slot);
      for (const aim of aiAims(pos, mv)) {
        const sc = aiScore(u, pos, mv, aim);
        if (sc > 0 && sc + bonus > best.score) best = { score: sc + bonus, tile: k, idx: i, aim };
      }
    });
  }
  return best;
}

function nearestEnemyDist(u, pos) {
  let d = 99;
  G.units.forEach(x => { if (x.alive && x.team !== u.team) d = Math.min(d, hexDist(pos, x)); });
  return d;
}

async function runAI(u, id) {
  const my = G, ok = () => G === my && !G.over && G.turnId === id && !G.turn.ended;
  await sleep(700);
  if (!ok()) return;
  const bag = G.bags[u.team];

  // 1) 도구 (행동을 소모하지 않는다): 진화의 돌 > 상태이상 회복 > 체력 회복
  for (const t of itemTargets(u)) {
    if (!ok()) return;
    if (bag['evolution-stone'] > 0 && itemUsable('evolution-stone', t)) { await useItem(u, 'evolution-stone', t); await sleep(800); }
  }
  for (const t of itemTargets(u)) {
    if (!ok()) return;
    if (bag['full-heal'] > 0 && itemUsable('full-heal', t) && (t.status === 'slp' || t.status === 'frz' || t.status === 'par' || t.cnf > 0)) { await useItem(u, 'full-heal', t); await sleep(800); }
    else if (bag['potion'] > 0 && t.hp / t.stats.hp < 0.45) { await useItem(u, 'potion', t); await sleep(800); }
  }
  // 능력 강화 도구(1회용): 자신에게 사용. 공격업·스피드업은 +1 이상이 되도록, 방어업은 적이 가까울 때
  for (const [id, st, want] of [['attack-up', 'atk', 1], ['speed-up', 'spe', 1], ['defense-up', 'def', 1]]) {
    if (!ok()) return;
    if (bag[id] > 0 && itemUsable(id, u) && ({ atk: effAttack, def: effDefense, spe: effSpeed }[st])(u) < want && (id !== 'defense-up' || nearestEnemyDist(u, u) <= 6)) { await useItem(u, id, u); await sleep(600); }
  }
  if (!ok()) return;

  // 퀵모드: HP 가 얼마 안 남았으면 가끔 교체한다
  if (isQuick() && !teamActed(u.team) && u.hp / u.stats.hp < 0.25 && benchOf(u.team).some(b => b.hp / b.stats.hp > 0.6) && Math.random() < 0.4) return swapOut();

  await aiComeback(u, 'start');
  if (!ok()) return;
  await aiPreCommand(u);
  if (!ok()) return;

  // 2) 공격 계획
  const reach = reachable(G.board, G.units, u, G.turn.moveLeft);
  const positions = [...reach.keys()].map(k => [k, G.board.tiles.get(k)]);
  let plan = aiBestAttack(u, positions);
  if (plan.score > 3) {
    const walking = plan.tile !== key(u.q, u.r) && doMove(u, plan.tile);
    if (walking) { await walking; await sleep(300); }
  } else {
    // 적에게 접근 (높은 지형 선호)
    let bestK = null, bestV = 1e9;
    for (const [k, pos] of positions) {
      const v = nearestEnemyDist(u, pos) * 10 - pos.h * 2 + reach.get(k).cost * 0.1;
      if (v < bestV) { bestV = v; bestK = k; }
    }
    const walking = bestK && bestK !== key(u.q, u.r) && doMove(u, bestK);
    if (walking) { await walking; await sleep(300); }
    if (!ok()) return;
    plan = aiBestAttack(u, [[key(u.q, u.r), G.board.tiles.get(key(u.q, u.r))]]);
  }
  if (!ok()) return;
  if (plan.score > 3) {
    await resolveMove(u, plan.idx, plan.aim);
    await sleep(500);
  }
  if (!ok()) return;
  if (await aiComeback(u, 'after') === 'chase' && ok()) {   // 추격: 한 번 더 이동·공격
    const again = aiBestAttack(u, [...reachable(G.board, G.units, u, G.turn.moveLeft).keys()].map(k => [k, G.board.tiles.get(k)]));
    if (again.score > 3) {
      const walking = again.tile !== key(u.q, u.r) && doMove(u, again.tile);
      if (walking) await walking;
      if (!ok()) return;
      await resolveMove(u, again.idx, again.aim);
      await sleep(500);
    }
  }
  if (!ok()) return;
  if (isQuick() && !teamActed(u.team)) { await explore(u, Math.random() < 0.5 ? 'tool' : 'move'); await sleep(900); if (!ok()) return; }
  else if (!isQuick()) { await aiCommand(u); await sleep(600); if (!ok()) return; }
  endTurn();
}
