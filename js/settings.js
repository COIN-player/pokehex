// 설정 화면: 주사위 자동 굴리기 / 화면(카메라·미니맵) / 소리. 값은 이 기기(localStorage)에 저장된다.
const Settings = (() => {
  const KEY = 'pkbg_settings_v1';
  const DEF = {
    dice: { type: false, catch: false, tool: false, hit: true },   // true = 자동 굴리기
    view: { battle: true, evolution: true, focus: true, followAI: true, minimap: true, miniOpacity: 60 },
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

  let el = null;
  const isOpen = () => !!el && !el.classList.contains('hidden');
  function render() {
    el.innerHTML = `<div class="box small set-box"><div class="set-head"><h3>⚙️ 설정</h3><button type="button" data-close>닫기</button></div>` +
      GROUPS.map(([title, desc, rows]) => `<section><h4>${title}</h4>${desc ? `<p>${desc}</p>` : ''}${rows.map(([path, label, min, max]) =>
        min === undefined
          ? `<label><span>${label}</span><input type="checkbox" data-k="${path}" ${get(path) ? 'checked' : ''}></label>`
          : `<label><span>${label}</span><input type="range" data-k="${path}" min="${min}" max="${max}" step="5" value="${get(path)}"></label>`).join('')}</section>`).join('') +
      '</div>';
  }
  function open() {
    if (!el) {
      el = document.createElement('div'); el.id = 'settings'; el.className = 'modal hidden'; document.body.appendChild(el);
      el.addEventListener('click', e => { if (e.target === el || e.target.closest('[data-close]')) close(); });
      el.addEventListener('input', e => {
        const i = e.target; if (!i.dataset.k) return;
        set(i.dataset.k, i.type === 'checkbox' ? i.checked : +i.value);
      });
      el.addEventListener('change', e => { if (e.target.dataset.k === 'sound.volume' || e.target.dataset.k === 'sound.on') Sfx.play('item'); });
    }
    render(); el.classList.remove('hidden');
  }
  const close = () => el && el.classList.add('hidden');
  // 설정 창이 열려 있으면 게임 단축키를 막는다
  window.addEventListener('keydown', e => { if (!isOpen()) return; if (e.key === 'Escape') close(); e.stopImmediatePropagation(); }, true);
  document.addEventListener('click', e => { if (e.target.closest('[data-settings]')) open(); });
  apply();
  return { get, set, open, close, isOpen };
})();
