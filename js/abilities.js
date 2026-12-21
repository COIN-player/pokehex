// 특성(Ability) 규칙. 효과 문구는 data/abilities.js, 분류표는 docs/abilities.md 참고.
// 각 포켓몬은 특성 1개를 가진다(숨겨진 특성이 아닌 첫 번째). 진화하면 진화 후 포켓몬의 특성으로 바뀐다.
const ABIL = window.ABILITY || {};
if (window.SPECIAL) for (const [k, rule] of Object.entries(SPECIAL.abilities)) if (!ABIL[k]) ABIL[k] = { c: 'B', rule };
const abilityOf = dex => { if (isQuick()) return null; const l = (DEX[dex] && DEX[dex].abilities) || []; const a = l.find(x => !x.hidden) || l[0]; return a ? a.ko : null; };
const abText = name => (ABIL[name] ? ABIL[name].rule : '');

// 상대의 '틀깨기'가 무시하는 방어형 특성
const MOLD_IGNORE = new Set(['부유', '두꺼운지방', '복슬복슬', '멀티스케일', '얼음인분', '불가사의부적', '저수', '축전', '피뢰침', '초식', '전기엔진', '타오르는불꽃', '방진', '방탄', '방음', '펑크록', '탈', '일루전', '위험예지', '매직미러', '인분', '클리어바디', '괴력집게', '부풀린가슴', '미러아머', '필터', '파동의방호']);
// 현재 유효한 특성 이름. by(공격자)가 틀깨기면 방어형 특성은 무시된다.
function ab(u, by) {
  if (!u) return null;
  const n = u.tmpAb || u.ab || null;
  if (by && by !== u && (by.tmpAb || by.ab) === '틀깨기' && MOLD_IGNORE.has(n)) return null;
  return n;
}
const abShow = (u, text, cls = 'good') => { if (typeof float === 'function') float(u, `「${text}」`, cls, 14); };
const isContact = mv => !!mv.contact;     // '접촉' = 돌진(대시) 공격: 원래 사거리 1 직선 공격 기술
const foesNear = (u, d) => G.units.filter(x => x.alive && x.team !== u.team && hexDist(x, u) <= d).sort((a, b) => hexDist(a, u) - hexDist(b, u));
const allyAdj = u => G.units.filter(x => x.alive && x !== u && x.team === u.team && hexDist(x, u) <= 1);
const tileH = u => { const t = G && G.board && G.board.tiles.get(key(u.q, u.r)); return t ? t.h : 0; };
const hpFrac = u => u.hp / u.stats.hp;

// ---------- 능력 등급 보정(조건부) ----------
function abStat(u, st) {
  const A = ab(u); if (!A) return 0;
  const sick = !!u.status;
  let b = 0;
  if (st === 'atk') {
    if (A === '근성' && sick) b += 1;
    if (A === '의욕') b += 1;
    if (A === '천하장사') b += 2;
    if (A === '무기력' && u.hp * 2 <= u.stats.hp) b -= 2;
    if (A === '선파워') b += 1;
    if (A === '플러스' && typeof G !== 'undefined' && G && allyAdj(u).length) b += 1;
    if (A === '배틀스위치' && u.bsw === 'atk') b += 1;
    if (A === '다운로드' && typeof G !== 'undefined' && G) { const e = foesNear(u, 3)[0]; if (e && effDefense(e) <= 0) b += 1; }
  } else if (st === 'def') {
    if (A === '이상한비늘' && sick) b += 1;
    if (A === '헤비메탈') b += 1;
    if (A === '배틀스위치' && u.bsw === 'def') b += 1;
  } else if (st === 'spe') {
    if (A === '속보' && sick) b += 1;
  }
  return b;
}
// 이동력 보정
function abMove(u) {
  const A = ab(u); let b = 0;
  if (['도주', '엽록소', '쓱쓱', '모래헤치기', '라이트메탈', '서투름'].includes(A)) b += 1;
  if (A === '헤비메탈') b -= 1;
  if (typeof G !== 'undefined' && G && G.units) {
    for (const e of G.units) {
      if (!e.alive || e.team === u.team || hexDist(e, u) > 1) continue;
      const E = ab(e, u);
      if (E === '개미지옥' && !u.types.includes('flying') && A !== '부유') b -= 2;
      if (E === '자력' && u.types.includes('steel')) b -= 2;
      if (E === '그림자밟기') b -= 2;
    }
  }
  return b;
}

// ---------- 명중 ----------
function abHit(att, def, mv) {
  const A = ab(att), D = ab(def, att);
  if (A === '노가드' || D === '노가드') return { sure: true };
  let acc = att.stages.acc || 0, eva = def.stages.eva || 0;
  if (A === '복안') acc += 1;
  if (A === '의욕') acc -= 1;
  if (A === '날카로운눈') { acc = Math.max(0, acc); eva = 0; }
  if ((D === '모래숨기' || D === '눈숨기') && tileH(def) > tileH(att)) eva += 1;
  return { acc, eva };
}

// ---------- 기술 속성 / 피해 보정 ----------
function abMoveType(att, mv) {
  const A = ab(att);
  if (mv.type === 'normal' && mv.cls !== 'status') { if (A === '프리즈스킨') return 'ice'; if (A === '페어리스킨') return 'fairy'; if (A === '스카이스킨') return 'flying'; }
  return mv.type;
}
const CRISIS = { '심록': 'grass', '맹화': 'fire', '급류': 'water', '벌레의알림': 'bug' };
function aura(u, t) {
  if (!G || !G.units) return false;
  if (G.units.some(x => x.alive && ab(x) === '날씨부정' && hexDist(x, u) <= 2)) return false;
  return G.units.some(a => a.alive && a.team === u.team && hexDist(a, u) <= 2 && ((ab(a) === '가뭄' && t === 'fire') || (ab(a) === '눈퍼뜨리기' && t === 'ice') || (ab(a) === '모래날림' && ['rock', 'ground', 'steel'].includes(t))));
}
function abDamage(att, def, mv, mt, eff) {
  const A = ab(att), D = ab(def, att), f = mv.fx || {};
  let mul = 1, stab = 1.5, crit = 1.5;
  const area = mv.shape === 'cone' || mv.shape === 'circle';
  if (A) {
    if (CRISIS[A] === mt && att.hp * 3 <= att.stats.hp) mul *= 1.5;
    if (A === '테크니션' && mv.power <= 40) mul *= 1.5;
    if (A === '철주먹' && mv.ko.includes('펀치')) mul *= 1.2;
    if (A === '옹골찬턱' && /물기|엄니|깨물/.test(mv.ko)) mul *= 1.5;
    if (A === '예리함' && /베기|가르기|커터|칼날|자르기/.test(mv.ko)) mul *= 1.5;
    if (A === '우격다짐' && (f.ailment || (f.stats && f.statTarget !== 'self'))) mul *= 1.3;
    if (A === '이판사판' && f.recoil) mul *= 1.2;
    if ((A === '프리즈스킨' || A === '페어리스킨' || A === '스카이스킨') && mv.type === 'normal') mul *= 1.2;
    if ((A === '단단한발톱' || A === '관통드릴') && isContact(mv)) mul *= 1.3;
    if (A === '보이지않는주먹' && isContact(mv)) mul *= 1.2;
    if (A === '메가런처' && mv.ko.includes('파동')) mul *= 1.5;
    if (A === '일렉트릭메이커' && mt === 'electric') mul *= 1.3;
    if (A === '모래의힘' && ['rock', 'ground', 'steel'].includes(mt)) mul *= 1.2;
    if (A === '촉촉보이스' && mt === 'water') mul *= 1.1;
    if (att.ffBoost && mt === 'fire') mul *= 1.5;
    if (A === '애널라이즈' && G.order && G.order.length && G.order.filter(x => x.alive).pop() === att) mul *= 1.3;
    if (A === '투쟁심' && att.types.some(t => def.types.includes(t))) mul *= 1.25;
    if (A === '색안경' && eff < 1) mul *= 2;
    if (A === '펑크록' && area) mul *= 1.3;
    if (A === '적응력') stab = 2;
    if (A === '변환자재') var alwaysStab = true;
    if (A === '스나이퍼') crit = 2.25;
  }
  if (aura(att, mt)) mul *= 1.1;
  if (D) {
    if (D === '두꺼운지방' && (mt === 'fire' || mt === 'ice')) mul *= 0.5;
    if (D === '필터' && eff > 1) mul *= 0.75;
    if (D === '파동의방호') mul *= 0.8;
    if (D === '복슬복슬') { if (isContact(mv)) mul *= 0.5; if (mt === 'fire') mul *= 2; }
    if (D === '멀티스케일' && def.hp === def.stats.hp) mul *= 0.5;
    if (D === '얼음인분' && mv.cls === 'special') mul *= 0.5;
    if (D === '위험예지' && eff > 1) mul *= 0.8;
    if (D === '방음' && area) mul *= 0.75;
    if (D === '펑크록' && area) mul *= 0.5;
  }
  if (G.units.some(x => x.alive && x !== def && x.team === def.team && hexDist(x, def) <= 1 && ab(x) === '프렌드가드')) mul *= 0.75;
  return { mul, stab, crit, alwaysStab: !!alwaysStab };
}

// ---------- 속성 흡수·무효 ----------
const ABSORB = { '저수': ['water', 'heal'], '축전': ['electric', 'heal'], '피뢰침': ['electric', 'atk'], '초식': ['grass', 'atk'], '전기엔진': ['electric', 'spe'], '타오르는불꽃': ['fire', 'ff'], '부유': ['ground', null] };
// 반환 true면 이 공격은 무효(이미 처리됨)
function abAbsorb(user, t, mv, mt) {
  if (mv.cls === 'status') return false;
  const D = ab(t, user); if (!D) return false;
  const e = ABSORB[D];
  if (e && e[0] === mt) {
    log(`${t.ko}의 「${D}」! ${mv.ko}은(는) 효과가 없다!`, 'good'); abShow(t, D);
    if (e[1] === 'heal') heal(t, Math.floor(t.stats.hp / 4));
    else if (e[1] === 'ff') { t.ffBoost = true; log(`${t.ko}의 불꽃 기술이 강해졌다!`, 'good'); }
    else if (e[1]) applyStage(t, e[1], 1);
    return true;
  }
  if (D === '불가사의부적' && typeMult(mt, t.types) <= 1) { log(`${t.ko}의 「불가사의부적」! 효과가 굉장하지 않은 공격은 통하지 않는다!`, 'good'); abShow(t, D); return true; }
  return false;
}
function abBlockByName(user, t, mv) {
  const D = ab(t, user);
  if (D === '방진' && mv.cls === 'status' && /가루|포자/.test(mv.ko)) { log(`${t.ko}의 「방진」으로 ${mv.ko}을(를) 막았다!`, 'good'); return true; }
  if (D === '방탄' && /볼|탄|폭탄|총/.test(mv.ko)) { log(`${t.ko}의 「방탄」으로 ${mv.ko}을(를) 막았다!`, 'good'); return true; }
  if (ab(user) === '배짱') return false;
  return false;
}
// 처음 받는 공격을 막는 특성 (탈 · 일루전)
function abShield(t, user) {
  const D = ab(t, user);
  if (D === '탈' && !t.shieldUsed) { t.shieldUsed = true; log(`${t.ko}의 「탈」이 공격을 막고 벗겨졌다!`, 'good'); abShow(t, '탈'); return true; }
  if (D === '일루전' && !t.shieldUsed) { t.shieldUsed = true; if (chance(50, '일루전')) { log(`${t.ko}의 「일루전」! 공격은 환영을 갈랐다!`, 'good'); abShow(t, '일루전'); return true; } }
  return false;
}
function abImmuneCrit(t, user) { const D = ab(t, user); return D === '조가비갑옷' || D === '전투무장'; }

// ---------- 상태이상·능력 변화 ----------
function abBlocksAilment(t, a, src) {
  const D = ab(t, src);
  if (!D) return false;
  if (D === '리프가드' && t.hp === t.stats.hp) return true;
  return (a === 'cnf' && ['마이페이스', '둔감', '정신력'].includes(D)) || (a === 'par' && D === '유연') || (a === 'psn' && D === '면역') || (a === 'slp' && D === '의기양양');
}
function abAfterAilment(t, a, src) {
  const D = ab(t, src);
  if (D === '싱크로' && src && src !== t && ['psn', 'brn', 'par'].includes(a) && src.alive) { log(`${t.ko}의 「싱크로」! ${src.ko}에게도 같은 상태이상이 옮겨졌다!`, 'good'); applyAilment(src, a, true); }
}
// 능력 변화를 가로채는 특성. 반환: 'blocked' | 숫자(바뀐 변화량)
function abStageFilter(u, st, c, src) {
  let A = ab(u, src);
  if (A === '심술꾸러기') { c = -c; abShow(u, A); }
  if (c < 0 && src && src !== u && A) {
    if (A === '클리어바디' || (A === '괴력집게' && st === 'atk') || (A === '부풀린가슴' && st === 'def')) { log(`${u.ko}의 「${A}」로 능력이 떨어지지 않았다!`, 'good'); abShow(u, A); return 'blocked'; }
    if (A === '미러아머') { log(`${u.ko}의 「미러아머」! 능력 하락이 ${src.ko}에게 반사되었다!`, 'good'); abShow(u, A); applyStage(src, st, c); return 'blocked'; }
  }
  return c;
}
function abAfterStage(u, c, src) {
  if (c >= 0 || !src || src === u) return;
  const A = ab(u, src);
  if (A === '오기' || A === '승기') { abShow(u, A); applyStage(u, 'atk', 2); }
  if (A === '불굴의마음') { abShow(u, A); applyStage(u, 'spe', 1); }
}

// ---------- 도구 ----------
function stealItem(from, to, why) {
  const bag = G.bags[from.team]; const ids = Object.keys(bag).filter(k => bag[k] > 0);
  if (!ids.length) return;
  const id = ids[Math.floor(Math.random() * ids.length)];
  bag[id]--; G.bags[to.team][id]++;
  log(`${to.ko}은(는) 「${why}」로 ${from.ko}측의 ${ITEMS[id].ko}을(를) 빼앗았다!`, 'info'); abShow(to, why);
}
function itemLocked(user, itemId) {
  if (ab(user) === '서투름') return '「서투름」 때문에 도구를 쓸 수 없다';
  if (ITEMS[itemId].heal && foesNear(user, 3).some(e => ab(e, user) === '긴장감')) return '「긴장감」 때문에 회복 도구를 쓸 수 없다';
  return '';
}

// ---------- 공격 적중 후 반응 ----------
function abAfterHit(user, t, mv, total, crit) {
  const D = ab(t, user), U = ab(user);
  if (total > 0 && D) {
    if (crit && D === '분노의경혈') { abShow(t, D); applyStage(t, 'atk', 3); }
    if (D === '주눅' && ['dark', 'ghost', 'bug'].includes(mv.type)) { abShow(t, D); applyStage(t, 'spe', 1); }
    if (D === '정의의마음' && mv.type === 'dark') { abShow(t, D); applyStage(t, 'atk', 1); }
    if (D === '프레셔') { const s = user.slots.find(x => x && x.id === mv.id); if (s) s.pp = Math.max(0, s.pp - 1); abShow(t, D); }
    if (D === '저주받은바디' && chance(30, D)) { const s = user.slots.find(x => x && x.id === mv.id); if (s) { s.pp = Math.max(0, s.pp - 3); log(`${t.ko}의 「저주받은바디」! ${mv.ko}의 PP가 줄었다!`, 'info'); abShow(t, D); } }
    if (isContact(mv) && U !== '원격' && user.alive) {
      if (D === '깨어진갑옷') { abShow(t, D); applyStage(t, 'def', -1); applyStage(t, 'spe', 1); }
      if (D === '정전기' && chance(30, D)) { abShow(t, D); applyAilment(user, 'par', true, t); }
      if (D === '독가시' && chance(30, D)) { abShow(t, D); applyAilment(user, 'psn', true, t); }
      if (D === '불꽃몸' && chance(30, D)) { abShow(t, D); applyAilment(user, 'brn', true, t); }
      if (D === '헤롱헤롱바디' && chance(30, D)) { abShow(t, D); applyAilment(user, 'cnf', true, t); }
      if (D === '포자' && chance(30, D)) { const d = rnd(1, 6); abShow(t, D); applyAilment(user, d <= 2 ? 'psn' : d <= 4 ? 'par' : 'slp', true, t); }
      if (D === '까칠한피부') { const d = Math.max(1, Math.floor(user.stats.hp / 8)); user.hp = Math.max(0, user.hp - d); log(`${user.ko}은(는) ${t.ko}의 「까칠한피부」로 ${d} 피해를 입었다!`, 'dmg'); float(user, `-${d}`, 'dmg'); abShow(t, D); }
      if (D === '미끈미끈') { abShow(t, D); applyStage(user, 'spe', -1, t); }
      if (D === '나쁜손버릇') stealItem(user, t, D);
    }
  }
  if (total > 0 && U === '매지션' && user.alive && chance(30, U)) stealItem(t, user, U);
  if (total > 0 && U === '악취' && t.alive && chance(10, U)) { abShow(user, U); applyStage(t, 'spe', -1, user); }
  if (t.hp <= 0 && U === '자기과신') { abShow(user, U); applyStage(user, 'atk', 1); }
  if (D === '배틀스위치') { /* 사용 기술 종류는 resolveMove에서 처리 */ }
}

// ---------- 턴 시작 / 턴 종료 ----------
function abRoundStart() { G.units.forEach(u => { u.mmUsed = false; }); }
function abTurnStart(u) {
  if (u.statBackup) { Object.assign(u.stats, u.statBackup); u.statBackup = null; }
  u.tmpAb = null; u.bsw = null;
  let A = ab(u);
  if (A === '트레이스') { const e = foesNear(u, 2).find(x => x.ab && x.ab !== '트레이스'); if (e) { u.tmpAb = e.ab; log(`${u.ko}은(는) 「트레이스」로 ${e.ko}의 「${e.ab}」을(를) 복사했다!`, 'info'); abShow(u, '트레이스'); A = ab(u); } }
  if (A === '괴짜') { const e = foesNear(u, 3)[0]; if (e) { u.statBackup = { atk: u.stats.atk, def: u.stats.def, spe: u.stats.spe }; Object.assign(u.stats, { atk: e.stats.atk, def: e.stats.def, spe: e.stats.spe }); log(`${u.ko}은(는) 「괴짜」로 ${e.ko}의 능력을 따라 했다!`, 'info'); abShow(u, '괴짜'); } }
  if (A === '위협') {
    u.intim = u.intim || new Set();
    const e = foesNear(u, 2).find(x => !u.intim.has(x.id));
    if (e) {
      u.intim.add(e.id); abShow(u, '위협'); log(`${u.ko}의 「위협」!`, 'info');
      const E = ab(e, u);
      if (['정신력', '둔감', '배짱'].includes(E)) { log(`${e.ko}은(는) ${E} 덕분에 위협당하지 않았다.`, 'good'); }
      else { applyStage(e, 'atk', -1, u); }
    }
  }
  if (A === '변덕쟁이') { const st = ['atk', 'def', 'spe'], i = rnd(0, 2), j = (i + rnd(1, 2)) % 3; abShow(u, '변덕쟁이'); applyStage(u, st[i], 1); applyStage(u, st[j], -1); }
  if (A === '총대장') { const a = allyAdj(u)[0]; if (a) { abShow(u, '총대장'); applyStage(a, 'atk', 1); applyStage(a, 'def', 1); } }
  if (A === '다운로드' || A === '플러스') { /* 조건부 보정은 abStat에서 계산 */ }
}
function abTurnEnd(u) {
  if (!u.alive) return;
  const A = ab(u);
  const maxHp = u.stats.hp;
  const regen = n => { if (u.hp < maxHp) heal(u, Math.max(1, Math.floor(n))); };
  if (u.status === 'psn' && A === '포이즌힐') { abShow(u, A); regen(maxHp / 8); }
  else if ((u.status === 'psn' || u.status === 'brn') && A !== '매직가드') {
    const d = Math.max(1, Math.floor(maxHp / (u.status === 'brn' ? 16 : 8)));
    u.hp = Math.max(0, u.hp - d);
    log(`${u.ko}은(는) ${ST_KO[u.status]} 때문에 ${d} 피해를 입었다!`, 'dmg'); float(u, `-${d}`, 'dmg'); checkFaints();
  }
  if (!u.alive) return;
  if (A === '재생력') { abShow(u, A); regen(maxHp / 8); }
  if (A === '아이스바디' || A === '젖은접시') regen(maxHp * 0.05);
  if (A === '선파워' && u.alive) { const d = Math.max(1, Math.floor(maxHp * 0.05)); u.hp = Math.max(0, u.hp - d); log(`${u.ko}은(는) 「선파워」의 반동으로 ${d} 피해!`, 'dmg'); float(u, `-${d}`, 'dmg'); checkFaints(); }
  if (A === '가속' && u.alive && effSpeed(u) < 3) { abShow(u, A); applyStage(u, 'spe', 1); }
  if ((A === '탈피' || A === '촉촉바디') && (u.status || u.cnf) && chance(30, A)) { u.status = null; u.cnf = 0; log(`${u.ko}은(는) 「${A}」로 상태이상이 회복되었다!`, 'good'); abShow(u, A); }
  if (A === '자연회복' && (u.status || u.cnf) && chance(50, A)) { u.status = null; u.cnf = 0; log(`${u.ko}은(는) 「자연회복」으로 상태이상이 회복되었다!`, 'good'); abShow(u, A); }
  if (A === '치유의마음') { const a = allyAdj(u).find(x => x.status && x.alive); if (a && chance(30, A)) { a.status = null; log(`${u.ko}의 「치유의마음」으로 ${a.ko}의 상태이상이 회복되었다!`, 'good'); abShow(u, A); } }
}
function abAfterAction(user, mv) {
  if (ab(user) === '배틀스위치') user.bsw = mv.cls === 'status' ? 'def' : 'atk';
}
