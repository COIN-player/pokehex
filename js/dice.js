// 주사위 연출: images/dice/*.svg 를 굴리는 애니메이션으로 보여준다.
//  - big(): 화면 가운데 큰 주사위 (속성 주사위·탐험 d6/d3) — 끝날 때까지 기다릴 수 있다(Promise)
//  - small(): 위쪽 트레이에 쌓이는 작은 주사위 (명중·급소·보너스 판정) — 기다리지 않는다
const DiceFx = (() => {
  const DIR = 'images/dice/';
  const pad = (kind, n) => `${DIR}${kind}_${n}.svg`;
  const FACES = {
    d20: Array.from({ length: 20 }, (_, i) => pad('d20', i + 1)),
    type: Array.from({ length: 20 }, (_, i) => pad('type', i + 1)),
    bonus: ['plus', 'minus', 'zero'].map(k => pad('d6', k)),
    d6: Array.from({ length: 6 }, (_, i) => pad('d6', i + 1)),
    tool: Array.from({ length: 6 }, (_, i) => pad('tool', i + 1)),
  };
  Object.values(FACES).flat().forEach(src => { const im = new Image(); im.src = src; });  // 미리 불러오기

  const wait = ms => new Promise(r => setTimeout(r, ms));
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const $id = id => document.getElementById(id);
  const fx = { enabled: false, fast: false };

  // 굴러가는 동안 면을 바꿔 가며 보여 주다가 마지막에 결과 면으로 멈춘다.
  async function tumble(img, set, final, ms, step = 70) {
    img.classList.remove('land'); img.classList.add('roll');
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { img.src = pick(set); await wait(step); }
    img.src = final; img.classList.remove('roll'); void img.offsetWidth; img.classList.add('land');
  }

  // 큰 주사위: { set, final, title, result, hold }
  fx.big = async function (spec) {
    const box = $id('diceBig');
    if (!fx.enabled || !box) return;
    const auto = !!spec.kind && typeof Settings !== 'undefined' && Settings.get('dice.' + spec.kind);
    const manual = !!fx.manual && !fx.fast && !auto; fx.manual = false;   // 사람 플레이어의 굴림: 주사위를 직접 클릭해야 굴러간다
    box.innerHTML = `<div class="dtitle">${spec.title || ''}</div><img alt=""><div class="dres"></div>` + (manual ? '<div class="dprompt">🎲 주사위를 눌러서 굴리세요!</div>' : '');
    const img = box.querySelector('img'), res = box.querySelector('.dres');
    if (manual) {
      img.src = pick(spec.set); box.classList.add('manual');
      box.classList.add('show');
      await new Promise(done => {
        const go = () => { document.removeEventListener('keydown', key); box.onclick = null; done(); };
        const key = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); go(); } };
        box.onclick = go; document.addEventListener('keydown', key);
      });
      box.classList.remove('manual'); const pr = box.querySelector('.dprompt'); if (pr) pr.remove();
    }
    box.classList.add('show');
    if (typeof Sfx !== 'undefined') Sfx.play('dice');
    await tumble(img, spec.set, spec.final, fx.fast ? 250 : 750);
    if (typeof Sfx !== 'undefined') Sfx.play('land');
    res.textContent = spec.result || '';
    res.classList.add('show');
    await wait(fx.fast ? 250 : spec.hold || 750);
    box.classList.remove('show');
    await wait(120);
  };

  // 작은 주사위: { set, final, text, cls }
  fx.small = function (spec) {
    const tray = $id('diceTray');
    if (!fx.enabled || !tray) return;
    while (tray.children.length >= 8) tray.firstChild.remove();
    const el = document.createElement('div');
    el.className = 'dchip';
    el.innerHTML = `<img alt=""><span></span>`;
    tray.appendChild(el);
    const img = el.querySelector('img'), cap = el.querySelector('span');
    cap.textContent = spec.label || '';
    tumble(img, spec.set, spec.final, 450, 60).then(() => {
      cap.textContent = spec.text || '';
      el.classList.add(spec.cls || 'neutral');
      setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, 1800);
    });
  };

  // ---- 용도별 도우미 ----
  // 속성 주사위(d20). who: '플레이어 1 (파랑)' 같은 이름
  fx.type = (d, who, resultText) => fx.big({ kind: 'type', set: FACES.type, final: pad('type', d), title: `${who || ''} — 속성 주사위 (d20)`, result: resultText || `d20 = ${d}` });
  // 탐험 d6 (+ + − − 0 0)
  // 포켓몬 조우 판정 d6: (7 − need) 이상이면 만난다 (확률 need/6)
  fx.catch = (d6, need, ok, who) => fx.big({ kind: 'catch', set: FACES.d6, final: pad('d6', d6), title: `${who || ''} — 조우 판정 (d6 ≥ ${7 - need})`, result: `d6 = ${d6} → ${ok ? '야생 포켓몬 조우!' : '놓쳤다…'}` });
  // 도구 얻기: d6 한 번으로 6종 중 하나 (1 상처약 / 2 진화의 돌 / 3 만병통치제 / 4 스피드업 / 5 공격업 / 6 방어업)
  fx.tool = (d6, itemKo, who) => fx.big({ kind: 'tool', set: FACES.tool, final: pad('tool', isQuick() ? TOOL_D6.indexOf(toolOfD6(d6)) + 1 : d6), title: `${who || ''} — 도구 주사위 (d6)`, result: `d6 = ${d6} → ${itemKo}` });
  // 명중 주사위를 직접 굴릴 때 (설정에서 '명중 주사위' 자동 굴리기를 끈 경우)
  fx.hitRoll = (v, need, who) => fx.big({ kind: 'hit', set: FACES.d20, final: pad('d20', v), title: `${who} — 명중 주사위 (d20 ≥ ${21 - need})`, result: `d20 = ${v} → ${v >= 21 - need ? '명중!' : '빗나감…'}`, hold: 500 });
  // 판정 d20: (21 − need) 이상이 나오면 성공 (확률 = need × 5%)
  fx.check = (v, need, ok, tag) => fx.small({ set: FACES.d20, final: pad('d20', v), label: `${tag} ${need * 5}%`, text: `${v} ≥ ${21 - need}? ${ok ? '성공' : '실패'}`, cls: ok ? 'ok' : 'fail' });
  // 보너스 주사위 d6 (+ + − − 0 0) 와, +/−일 때 굴리는 d20
  fx.bonus = (face, d20, delta) => {
    fx.small({ set: FACES.bonus, final: pad('d6', face === '+' ? 'plus' : face === '-' ? 'minus' : 'zero'), label: '보너스 d6', text: face === '0' ? '그대로' : face === '+' ? '피해 +' : '피해 −', cls: face === '+' ? 'ok' : face === '-' ? 'fail' : 'neutral' });
    if (d20) fx.small({ set: FACES.d20, final: pad('d20', d20), label: '보너스 d20÷2', text: `${d20}÷2 = ${Math.floor(d20 / 2)} → ${delta > 0 ? '+' : ''}${delta}`, cls: delta > 0 ? 'ok' : 'fail' });
  };
  return fx;
})();
