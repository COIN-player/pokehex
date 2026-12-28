// 간단한 컴퓨터 상대: 이동 가능한 모든 칸 × 모든 기술 × 조준 방향을 평가해 가장 좋은 행동을 고른다.
// 거점 담당 배정: 우리 팀이 점령하지 못한 거점마다, 가장 가까운 (거점을 지키지 않는) 아군 한 마리를 보낸다. u 가 맡은 거점이 없으면 null.
function aiPointGoal(u) {
  if (!G.points.length) return null;
  const free = G.units.filter(x => x.alive && x.team === u.team && !isCarrier(x) && !(pointAt(x.q, x.r) && pointOwner(pointAt(x.q, x.r)) === x.team));
  const open = G.points.filter(p => pointOwner(p) !== u.team);
  const pairs = [];
  for (const x of free) for (const p of open) pairs.push([hexDist(x, p) - p.pts, x, p]);
  pairs.sort((a, b) => a[0] - b[0]);
  const usedU = new Set(), usedP = new Set();
  for (const [, x, p] of pairs) {
    if (usedU.has(x) || usedP.has(p)) continue;
    usedU.add(x); usedP.add(p);
    if (x === u) return p;
  }
  return null;
}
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
    if (!ally && isCarrier(t)) v += mv.contact ? 60 : 35;   // 유물 운반자를 우선 노린다 (밀어내면 떨어뜨린다)
    if (!ally && tacticsOn() && G.relic.carrier && G.relic.carrier.team === t.team && pointAt(t.q, t.r)) v += mv.contact ? 40 : 15;   // 배달처를 지키는 상대를 밀어낸다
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
      if (slot.pp <= 0) return;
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

  // 유물: 운반/회수가 우선
  const relic = aiRelicPlan(u);
  if (!ok()) return;
  if (relic.go && relic.go !== key(u.q, u.r)) {
    const w = doMove(u, relic.go);
    if (w) { await w; await sleep(300); }
    if (!ok()) return;
  }

  // 2) 공격 계획 (유물을 옮긴 뒤에는 그 자리에서만)
  const reach = relic.go ? new Map([[key(u.q, u.r), { cost: 0 }]]) : reachable(G.board, G.units, u, G.turn.moveLeft);
  const positions = [...reach.keys()].map(k => [k, G.board.tiles.get(k)]);
  let plan = aiBestAttack(u, positions);
  const usedItem = false;

  // 거점 위에 서 있으면 웬만해선 자리를 지킨다 (큰 이득이 있는 공격일 때만 떠난다)
  const onPoint = G.points.length && (() => { const p = pointAt(u.q, u.r); return p && pointOwner(p) === u.team; })();
  if (onPoint && plan.tile !== key(u.q, u.r) && plan.score <= 8) plan = aiBestAttack(u, [[key(u.q, u.r), G.board.tiles.get(key(u.q, u.r))]]);
  if (plan.score > 3) {
    const cur = key(u.q, u.r);
    const walking = plan.tile !== cur && doMove(u, plan.tile);
    if (walking) { await walking; await sleep(300); }
    if (!ok()) return;
  } else {
    // 적에게 접근 (높은 지형 선호)
    let bestK = null, bestV = 1e9;
    const goal = onPoint ? null : relic.goal || aiPointGoal(u);   // 맡은 거점이 있으면 그쪽으로, 없으면 적에게 접근
    for (const [k, pos] of positions) {
      if (onPoint && k !== key(u.q, u.r)) continue;
      const v = goal ? hexDist(pos, goal) * 10 + nearestEnemyDist(u, pos) * 0.5 - pos.h * 0.5 + reach.get(k).cost * 0.1
        : nearestEnemyDist(u, pos) * 10 - pos.h * 2 + reach.get(k).cost * 0.1;
      if (v < bestV) { bestV = v; bestK = k; }
    }
    const walking = bestK && bestK !== key(u.q, u.r) && doMove(u, bestK);
    if (walking) { await walking; await sleep(300); }
    if (!ok()) return;
    if (!usedItem) {
      const here = [[key(u.q, u.r), G.board.tiles.get(key(u.q, u.r))]];
      plan = aiBestAttack(u, here);
    }
  }
  if (!ok()) return;
  if (plan.score > 3) {
    await resolveMove(u, plan.idx, plan.aim);
    await sleep(500);
  }
  if (!ok()) return;
  if (isQuick() && !teamActed(u.team)) { await explore(u, Math.random() < 0.5 ? 'tool' : 'move'); await sleep(900); if (!ok()) return; }
  else if (!isQuick()) { await aiCommand(u); await sleep(600); if (!ok()) return; }
  endTurn();
}
