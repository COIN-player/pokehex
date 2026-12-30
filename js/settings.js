// 설정 화면: 게임 규칙 / 속성 상성표 / 주사위 자동 굴리기 / 화면(카메라·미니맵) / 소리. 값은 이 기기(localStorage)에 저장된다.
const Settings = (() => {
  const KEY = 'pkbg_settings_v1';
  const DEF = {
    dice: { type: false, catch: false, tool: false, hit: true },   // true = 자동 굴리기
    view: { battle: true, evolution: true, focus: true, followAI: true, minimap: true, miniOpacity: 85 },
    sound: { on: true, volume: 70, cry: true, dice: true, skill: true, explore: true, evolve: true, ui: true },
  };
  const data = JSON.parse(JSON.stringify(DEF));
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    for (const g in DEF) for (const k in DEF[g]) if (saved[g] && typeof saved[g][k] === typeof DEF[g][k]) data[g][k] = saved[g][k];
  } catch (_) {}

  const get = path => { const [g, k] = path.split('.'); return data[g][k]; };
  function set(path, v) {
    const [g, k] = path.split('.'); data[g][k] = v;
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (_) {}
    apply();
  }
  function apply() {
    document.documentElement.style.setProperty('--mini-op', data.view.miniOpacity / 100);
    if (typeof drawMini === 'function') drawMini();
  }

  const GROUPS = [
    ['🎲 주사위 자동 굴리기', '끄면 내 차례에 주사위를 직접 눌러서 굴립니다 (컴퓨터는 항상 자동)', [
      ['dice.type', '속성 주사위 (d20)'], ['dice.catch', '포켓몬 조우 주사위 (d6)'],
      ['dice.tool', '도구 주사위 (d6)'], ['dice.hit', '명중 주사위 (d20)'],
    ]],
    ['📷 화면', '', [
      ['view.battle', '기술 배틀 화면'], ['view.evolution', '진화 장면 (끄면 바로 진화)'],['view.focus', '차례인 포켓몬으로 화면 이동'], ['view.followAI', '컴퓨터가 움직일 때 따라가기'],
      ['view.minimap', '미니맵 표시'], ['view.miniOpacity', '미니맵 진하기', 20, 100],
    ]],
    ['🔊 소리', '', [
      ['sound.on', '소리 켜기'], ['sound.volume', '음량', 0, 100], ['sound.cry', '포켓몬 울음소리'], ['sound.dice', '주사위'], ['sound.skill', '기술·피해·회복'],
      ['sound.explore', '탐험·획득'], ['sound.evolve', '진화'], ['sound.ui', '버튼·차례 알림'],
    ]],
  ];

  // ---- 속성 상성표 (값은 전투 계산에 쓰는 CHART 그대로) ----
  let view = 'main', picked = 'normal';
  const MARK = { 2: '2', 0.5: '½', 0: '0', 1: '' };
  const CLS = { 2: 'x2', 0.5: 'xh', 0: 'x0', 1: '' };
  function chartHtml() {
    const types = Object.keys(TYPE_KO);
    const list = (mult, of) => types.filter(t => of(t) === mult).map(t => typeChip(t)).join('') || '<span class="tc-none">없음</span>';
    const rows = (title, of, marks) => `<h4>${title}</h4>` + marks.map(([m, label]) => `<div class="tc-row"><b class="${CLS[m]}">${label}</b><div>${list(m, of)}</div></div>`).join('');
    const head = t => `<i class="tc-type" style="background:${TYPE_COLOR[t]}" title="${TYPE_KO[t]}">${typeIcon(t)}<span>${TYPE_KO[t].slice(0, 2)}</span></i>`;
    return `<div class="set-head"><h3>📊 속성 상성표</h3><span><button type="button" data-back>설정으로</button> <button type="button" data-close>닫기</button></span></div>` +
      `<section><p>속성을 누르면 그 속성의 상성을 정리해 보여줍니다.</p><div class="tc-pick">${types.map(t => `<button type="button" data-type="${t}" class="${t === picked ? 'on' : ''}" style="background:${TYPE_COLOR[t]}">${typeIcon(t)}${TYPE_KO[t]}</button>`).join('')}</div></section>` +
      `<section>${rows(`${TYPE_KO[picked]} 기술로 공격할 때`, d => typeMult(picked, [d]), [[2, '2배'], [0.5, '½배'], [0, '0배']])}` +
      `${rows(`${TYPE_KO[picked]} 포켓몬이 공격받을 때`, a => typeMult(a, [picked]), [[2, '2배'], [0.5, '½배'], [0, '0배']])}</section>` +
      `<section><h4>전체 표</h4><p>세로: 공격 기술 · 가로: 방어하는 포켓몬 · 빈칸은 1배. 속성이 2개인 포켓몬은 두 값을 곱합니다.</p>` +
      `<div class="tc-wrap"><table class="tc-table"><tr><th></th>${types.map(d => `<th class="${d === picked ? 'on' : ''}">${head(d)}</th>`).join('')}</tr>` +
      types.map(a => `<tr class="${a === picked ? 'on' : ''}"><th>${head(a)}</th>${types.map(d => { const m = typeMult(a, [d]); return `<td class="${CLS[m]}${d === picked ? ' col' : ''}" title="${TYPE_KO[a]} → ${TYPE_KO[d]}">${MARK[m]}</td>`; }).join('')}</tr>`).join('') +
      '</table></div></section>';
  }

  // ---- 게임 규칙: 시작 화면의 규칙 카드를 그대로 가져온다 (문구는 index.html 한 곳에서 관리) ----
  let ruleMode = 'strategy';
  function rulesHtml() {
    const ids = ruleMode === 'quick' ? ['quickInfo'] : SETUP.rule === 'free' ? ['exploreInfo', 'slotInfo'] : ['exploreInfo'];
    const tab = (m, label) => `<button type="button" data-rule="${m}" class="${ruleMode === m ? 'on' : ''}">${label}</button>`;
    return `<div class="set-head"><h3>📘 게임 규칙</h3><span><button type="button" data-back>설정으로</button> <button type="button" data-close>닫기</button></span></div>` +
      `<div class="rule-tabs">${tab('strategy', '전략모드')}${tab('quick', '퀵모드')}</div>` +
      ids.map(id => `<div class="rules">${document.getElementById(id).innerHTML}</div>`).join('');
  }

  let el = null;
  const isOpen = () => !!el && !el.classList.contains('hidden');
  function render() {
    if (view === 'rules') { el.innerHTML = `<div class="box small set-box chart">${rulesHtml()}</div>`; return; }
    if (view === 'chart') { el.innerHTML = `<div class="box small set-box chart">${chartHtml()}</div>`; return; }
    el.innerHTML = `<div class="box small set-box"><div class="set-head"><h3>⚙️ 설정</h3><button type="button" data-close>닫기</button></div>` +
      '<button type="button" class="tc-open" data-rules>📘 게임 규칙 보기</button>' +
      '<button type="button" class="tc-open" data-chart>📊 속성 상성표 보기</button>' +
      GROUPS.map(([title, desc, rows]) => `<section><h4>${title}</h4>${desc ? `<p>${desc}</p>` : ''}${rows.map(([path, label, min, max]) =>
        min === undefined
          ? `<label><span>${label}</span><input type="checkbox" data-k="${path}" ${get(path) ? 'checked' : ''}></label>`
          : `<label><span>${label}</span><input type="range" data-k="${path}" min="${min}" max="${max}" step="5" value="${get(path)}"></label>`).join('')}</section>`).join('') +
      '</div>';
  }
  function open() {
    if (!el) {
      el = document.createElement('div'); el.id = 'settings'; el.className = 'modal hidden'; document.body.appendChild(el);
      el.addEventListener('click', e => {
        if (e.target === el || e.target.closest('[data-close]')) return close();
        const pick = e.target.closest('[data-type]'), nav = e.target.closest('[data-chart],[data-rules],[data-back]'), rule = e.target.closest('[data-rule]');
        if (rule) { ruleMode = rule.dataset.rule; return render(); }
        if (pick) { const box = el.firstChild, top = box.scrollTop; picked = pick.dataset.type; render(); el.firstChild.scrollTop = top; }
        else if (nav) { view = nav.hasAttribute('data-chart') ? 'chart' : nav.hasAttribute('data-rules') ? 'rules' : 'main'; ruleMode = isQuick() ? 'quick' : 'strategy'; render(); el.firstChild.scrollTop = 0; }
      });
      el.addEventListener('input', e => {
        const i = e.target; if (!i.dataset.k) return;
        set(i.dataset.k, i.type === 'checkbox' ? i.checked : +i.value);
      });
      el.addEventListener('change', e => { if (e.target.dataset.k === 'sound.volume' || e.target.dataset.k === 'sound.on') Sfx.play('item'); });
    }
    view = 'main'; render(); el.classList.remove('hidden');
  }
  const close = () => el && el.classList.add('hidden');
  // 설정 창이 열려 있으면 게임 단축키를 막는다
  window.addEventListener('keydown', e => { if (!isOpen()) return; if (e.key === 'Escape') close(); e.stopImmediatePropagation(); }, true);
  document.addEventListener('click', e => { if (e.target.closest('[data-settings]')) open(); });
  apply();
  return { get, set, open, close, isOpen };
})();
