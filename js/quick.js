// 퀵모드: 가볍게 즐기는 규칙. (전략모드 = 기존 규칙 그대로)
//  · 특성 없음 · 평지(높이·지형지물 없음) · 상태이상은 잠듦/마비/화상 · 도구는 상처약/진화의 돌/능력업 · 작은 맵
//  · 6마리 파티, 3마리 출전. 쓰러지면 대기 포켓몬이 들어오고, 행동 1회로 교체할 수 있다. 먼저 4마리를 쓰러뜨리면 승리.
// 판별 함수 isQuick() 은 rules.js 에 있다.
const QUICK = { radius: 7, field: 3, party: 6, koWin: 4, ailments: ['slp', 'par', 'brn'] };

// 걸 수 없는 상태이상만 거는 변화 기술 (퀵모드에서는 카드 덱·시작 기술에서 뺀다)
function quickUseless(id) {
  const m = MOVES[id], f = (m && m.fx) || {};
  return !!m && m.cls === 'status' && !!f.ailment && !QUICK.ailments.includes(f.ailment) && !f.stats && !f.heal;
}

const benchOf = team => (G.bench ? G.bench[team] : []);
const fieldCount = team => G.units.filter(u => u.team === team && u.alive).length;

// ---- 파티 만들기 ----
// 자유 편성: 고른 순서대로 앞 3마리가 출전. 탐험 규칙: 두 팀이 번갈아 속성 주사위를 굴려 한 마리씩 뽑는다.
async function buildQuickParties(free) {
  const my = G;
  G.bench = [[], []]; G.fallen = []; G.kos = [0, 0]; G.partySize = [0, 0];
  const add = (team, i, dex, moves) => {
    G.partySize[team] = i + 1;
    if (i < QUICK.field) return spawnUnit(team, dex, moves, startTile(team, i));
    const u = makeUnit(team, dex, moves, startTile(team, 0)); u.benched = true; u.id = ''; G.bench[team].push(u); return u;
  };
  if (free) SETUP.teams.forEach((tm, team) => tm.slice(0, QUICK.party).forEach((m, i) => add(team, i, m.dex, m.moves)));
  else {
    log(`두 플레이어가 번갈아 속성 주사위를 굴려 ${QUICK.party}마리씩 정한다!`, 'round');
    for (let i = 0; i < QUICK.party; i++) for (const team of [0, 1]) {
      const dex = await draftPokemon(team);
      if (G !== my) return;
      const u = add(team, i, dex, freeMoves(dex));
      renderBoard(); Cards.renderHand();
      await Cards.reveal({ html: Cards.pokemon(dex, { unit: u }), title: `${TEAM_NAME[team]}의 ${i + 1}번째 포켓몬!`, sub: `${DEX[dex].ko} — ${i < QUICK.field ? '출전' : '대기'}`, color: TEAM_COLOR[team], auto: 1200 });
      if (G !== my) return;
    }
  }
  renderBoard(); Cards.renderHand();
}
// 속성 주사위를 굴려 그 속성 카드 덱에서 무작위로 한 마리 (이미 나온 계열은 다시 나오지 않는다)
// choose=true (전략모드): 그 속성 덱의 위 3장을 후보로 보여 주고 한 마리를 고른다. 고르지 않은 카드는 덱 맨 아래로 돌아간다.
async function draftPokemon(team, choose = false) {
  const startOk = id => !choose || evolutionsOf(id).length > 0;   // 전략모드의 시작 후보는 진화가 남은 포켓몬만
  const my = G, type = await rollTypeD20(team, new Set(TYPE_DIE.filter(t => G.pdecks[t].some(id => !G.drawnP.has(id) && startOk(id)))));
  if (G !== my) return null;
  const skipped = [];
  const draw = () => { for (let n = drawPokemon(type); n != null; n = drawPokemon(type)) { if (startOk(n)) return n; skipped.push(n); } return null; };
  let dex = draw();
  if (choose && dex != null) {
    const cands = [dex];
    while (cands.length < 3) { const n = draw(); if (n == null) break; cands.push(n); }
    let pick = 0;
    if (cands.length > 1) {
      const sum = id => BG[id].hp + BG[id].attack + BG[id].defense + BG[id].speed;
      const foes = G.units.filter(x => x.alive && x.team !== team);
      if (isHumanTeam(team)) {
        pick = await askChoice(`${TEAM_NAME[team]}: ${TYPE_KO[type]} 속성 후보 중 한 마리를 고르세요`, cands.map(id => ({
          label: DEX[id].ko, color: TYPE_COLOR[DEX[id].types[0]],
          sub: `${DEX[id].types.map(t => TYPE_KO[t]).join('/')} · HP ${hpOf(id)} · 공격 ${sg(BG[id].attack)} · 방어 ${sg(BG[id].defense)} · 스피드 ${sg(BG[id].speed)}`,
        })), { col: true, sub: '고르지 않은 포켓몬은 덱 맨 아래로 돌아갑니다' });
        if (G !== my) return null;
      } else {   // 컴퓨터: 능력치 합 + 이미 나온 상대 포켓몬에 대한 상성
        const score = id => sum(id) + 40 * foes.reduce((s, f) => s + typeMult(DEX[id].types[0], f.types) - typeMult(f.types[0], DEX[id].types), 0);
        pick = cands.map((id, i) => [score(id), i]).sort((a, b) => b[0] - a[0])[0][1];
      }
    }
    cands.forEach((id, i) => { if (i !== pick) { G.drawnP.delete(id); G.pdecks[type].unshift(id); } });
    dex = cands[pick];
  }
  skipped.forEach(id => { G.drawnP.delete(id); G.pdecks[type].unshift(id); });   // 건너뛴 포켓몬은 덱 맨 아래로 (탐험으로는 얻을 수 있다)
  log(`${TEAM_NAME[team]}: ${DEX[dex].ko} (${TYPE_KO[type]} 덱)`, 'good');
  return dex;
}
// k번째 시작 자리: 팀의 꼭짓점 3곳을 차례로. 4마리째부터는 그 꼭짓점 주변 빈칸
const startTile = (team, k) => { const c = G.board.corners[team][k % 3]; return unitAt(c.q, c.r) ? freeNear(c) : c; };
function freeNear(c) {
  const free = [...G.board.tiles.values()].filter(t => !t.obs && !unitAt(t.q, t.r));
  return free.sort((a, b) => hexDist(a, c) - hexDist(b, c))[0];
}
const CORNER_KO = [['왼쪽 끝', '오른쪽 위 끝', '오른쪽 아래 끝'], ['오른쪽 끝', '왼쪽 위 끝', '왼쪽 아래 끝']];
// 쓰러진 자리를 잇는 포켓몬이 설 곳: 팀의 꼭짓점 3곳 중 하나 (누가 서 있으면 그 옆 칸)
async function pickStart(team, name) {
  const spots = G.board.corners[team].map((c, i) => {
    const tile = startTile(team, i);
    const foe = Math.min(99, ...G.units.filter(x => x.alive && x.team !== team).map(x => hexDist(x, tile)));
    return { tile, foe, label: CORNER_KO[team][i] + (tile === c ? '' : ' (옆 칸)') };
  });
  if (!isHumanTeam(team)) return spots.sort((a, b) => b.foe - a.foe)[0].tile;
  const i = await askChoice(`${name}을(를) 어디에서 내보낼까요?`, spots.map(s => ({ label: s.label, sub: s.foe < 99 ? `가장 가까운 적까지 ${s.foe}칸` : '' })), { col: true });
  return spots[i].tile;
}

// ---- 대기 포켓몬 내보내기 ----
function enterField(u, index, tile) {
  u.id = index; u.benched = false; u.q = tile.q; u.r = tile.r; u.born = G.round; u.waitFor = null;
  G.units[index] = u;
}
async function pickBench(team, title, canCancel) {
  const list = benchOf(team);
  if (!isHumanTeam(team)) return list.indexOf(list.slice().sort((a, b) => b.hp / b.stats.hp - a.hp / a.stats.hp)[0]);
  const opts = list.map(b => ({ label: b.ko, color: TYPE_COLOR[b.types[0]], sub: `HP ${b.hp}/${b.stats.hp} · ${b.types.map(t => TYPE_KO[t]).join('/')}${b.status ? ' · ' + ST_KO[b.status] : ''}` }));
  if (canCancel) opts.push({ label: '취소' });
  const i = await askChoice(title, opts, { col: true });
  return i < list.length ? i : -1;
}
const needReinforce = () => isQuick() && [0, 1].some(t => benchOf(t).length && fieldCount(t) < QUICK.field && G.units.some(u => u.team === t && !u.alive));
async function reinforce() {
  const my = G;
  for (const team of [0, 1]) {
    while (benchOf(team).length && fieldCount(team) < QUICK.field) {
      const index = G.units.findIndex(u => u.team === team && !u.alive);
      if (index < 0) break;
      const i = await pickBench(team, `${TEAM_NAME[team]}: 다음에 내보낼 포켓몬을 고르세요`);
      if (G !== my) return;
      const tile = await pickStart(team, benchOf(team)[i].ko);
      if (G !== my) return;
      const u = benchOf(team).splice(i, 1)[0], gone = G.units[index];
      gone.benched = true; gone.id = ''; G.fallen.push(gone);
      enterField(u, index, tile);
      log(`${TEAM_NAME[team]}: ${u.ko}, 나가라!`, 'good'); Sfx.cry(u.dex);
      renderAll(); float(u, 'GO!', 'good');
    }
  }
}

// ---- 교체 (플레이어 행동, 라운드당 1회): 지금 차례의 포켓몬을 대기 포켓몬과 바꾼다. 들어온 포켓몬은 다음 라운드부터 행동한다. ----
async function swapOut(index) {
  if (!isQuick() || G.over || G.busy || teamActed(G.turn.unit.team) || G.turn.ended) return;
  const my = G, out = G.turn.unit, team = out.team;
  if (!benchOf(team).length) return;
  G.busy = true; renderAll();
  const i = index != null ? index : await pickBench(team, `${out.ko} 대신 내보낼 포켓몬`, true);
  if (G !== my) return;
  G.busy = false;
  if (i < 0) return renderAll();
  const u = benchOf(team).splice(i, 1)[0], at = out.id, tile = { q: out.q, r: out.r };
  out.benched = true; out.id = ''; out.stages = {}; out.cnf = 0;
  G.bench[team].push(out);
  enterField(u, at, tile);
  log(`${TEAM_NAME[team]}: ${out.ko}, 돌아와! ${u.ko}, 나가라!`, 'good'); Sfx.cry(u.dex);
  G.teamActed[team] = true; G.turn.acted = true; G.turn.ended = true; UI.mode = 'idle';
  renderAll(); float(u, '교체', 'good');
  nextTurn();
}
