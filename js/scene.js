// 풀숲 탐험 연출: 풀숲을 헤치고 들어가 → 주사위 → 풀이 흔들리고 → 포켓몬/도구/기술이 튀어나온다
const Scene = (() => {
  const sc = { ts: 1 };
  const $id = id => document.getElementById(id);
  const wait = ms => new Promise(r => setTimeout(r, ms * sc.ts));
  const rr = (a, b) => a + Math.random() * (b - a);
  let built = false;
  const TYPE_EMOJI = { normal: '⭐', fire: '🔥', water: '💧', electric: '⚡', grass: '🍃', ice: '❄️', fighting: '👊', poison: '☠️', ground: '⛰️', flying: '🪶', psychic: '🔮', bug: '🐛', rock: '🪨', ghost: '👻', dragon: '🐉', dark: '🌑', steel: '⚙️', fairy: '✨' };
  const TOOL_EMOJI = { 'potion': '🧪', 'evolution-stone': '💎', 'full-heal': '💊', 'speed-up': '⚡', 'attack-up': '⚔️', 'defense-up': '🛡️' };
  const TOOL_COLOR = { 'potion': '#3aa0d8', 'evolution-stone': '#8e6cd1', 'full-heal': '#e0a030', 'speed-up': '#16a34a', 'attack-up': '#dc2626', 'defense-up': '#2563eb' };

  function blades(n, hMin, hMax, wMin, wMax, colors, extra = '') {
    let s = '';
    for (let i = 0; i < n; i++) {
      const w = rr(wMin, wMax), h = rr(hMin, hMax), c = colors[Math.floor(Math.random() * colors.length)];
      s += `<i class="es-blade${Math.random() < .5 ? ' f' : ''}" style="left:${(i / n * 100 + rr(-1.2, 1.2)).toFixed(1)}%;width:${w.toFixed(0)}px;height:${h.toFixed(0)}px;background:linear-gradient(${c[0]},${c[1]} 55%,${c[2] || c[1]});--d:${rr(1.8, 3.2).toFixed(2)}s;--dl:${(-rr(0, 3)).toFixed(2)}s;--r:${rr(3, 9).toFixed(1)}deg;${extra}"></i>`;
    }
    return s;
  }
  // 포켓몬 애니메이션의 '키 큰 풀숲'처럼: 줄기가 모인 풀 뭉치(여러 가닥이 부채꼴로 퍼짐)를 여러 겹으로 깐다
  function clumps(n, hMin, hMax, colors, extra = '') {
    let s = '';
    for (let i = 0; i < n; i++) {
      const h = rr(hMin, hMax), c = colors[Math.floor(Math.random() * colors.length)], k = 5;
      let b = '';
      for (let j = 0; j < k; j++) {
        const a = (j - (k - 1) / 2) * 17 + rr(-5, 5), hh = h * (1 - Math.abs(j - (k - 1) / 2) * .13) * rr(.9, 1.05);
        b += `<b style="height:${hh.toFixed(0)}px;transform:rotate(${a.toFixed(0)}deg);background:linear-gradient(${c[0]},${c[1]} 58%,${c[2]})"></b>`;
      }
      s += `<u class="es-clump" style="left:${(i / n * 100 + rr(-2, 2)).toFixed(1)}%;--d:${rr(2, 3.6).toFixed(2)}s;--dl:${(-rr(0, 3)).toFixed(2)}s;--r:${rr(1.5, 4.5).toFixed(1)}deg;${extra}">${b}</u>`;
    }
    return s;
  }
  function build() {
    const el = $id('expScene'); if (!el || built) return;
    built = true;
    //            꼭대기(밝음)  중간      뿌리(어두움)
    const far = [['#4f9a6e', '#2f7a58', '#1c4f3b']], dark = [['#3f9a3a', '#23702a', '#124a1f'], ['#2f8a38', '#1d6a2a', '#0f4620']],
      mid = [['#7fd04a', '#3f9a2c', '#1d6a22'], ['#6cc343', '#368f2b', '#1b6422']], light = [['#c8f27a', '#6cc03a', '#2f8a28'], ['#b4e866', '#5cb536', '#2a7c26'], ['#d9f78c', '#7ccf45', '#37912c']];
    el.innerHTML = `<div class="es-sun"></div>
      <i class="es-cloud" style="top:7%;animation-duration:80s;animation-delay:-12s"></i><i class="es-cloud" style="top:15%;transform:scale(.75);animation-duration:105s;animation-delay:-60s"></i><i class="es-cloud" style="top:24%;transform:scale(.5);animation-duration:120s;animation-delay:-30s"></i>
      <svg class="es-mtn" viewBox="0 0 1200 220" preserveAspectRatio="none"><polygon points="0,220 0,150 110,70 200,130 330,40 470,140 600,80 730,150 860,55 980,135 1100,85 1200,140 1200,220" fill="#9db8d9"/><polygon points="0,220 0,175 140,120 260,170 400,105 540,175 690,120 820,180 960,125 1090,170 1200,135 1200,220" fill="#7fa5c9"/></svg>
      <div class="es-forest"></div><div class="es-hills"></div><div class="es-hills h2"></div>
      <div class="es-title"></div>
      <div class="es-field">
        <div class="es-row far">${clumps(34, 50, 80, far)}</div>
        <div class="es-row mid">${clumps(26, 100, 140, [['#58b84a', '#2f8a34', '#17592a']])}</div>
        <div class="es-row back">${clumps(22, 130, 190, dark)}</div>
        <div class="es-rays"></div>
        <img class="es-unit" alt="">
        <div class="es-alert">!</div>
        <div class="es-pop"></div>
        <div class="es-bush"><div class="bb">${blades(24, 110, 180, 24, 42, mid)}</div><div class="bf">${blades(20, 80, 130, 26, 44, light)}</div></div>
        <div class="es-row front">${clumps(18, 90, 140, light, 'bottom:-22px;')}</div>
        <div class="es-row front f2">${Array.from({ length: 14 }, () => `<i class="es-flower" style="left:${rr(2, 96).toFixed(1)}%;bottom:${rr(4, 40).toFixed(0)}px;background:${['#fff', '#ffe36e', '#ff9ec7', '#c9b6ff'][Math.floor(Math.random() * 4)]}"></i>`).join('')}</div>
      </div>
      ${Array.from({ length: 14 }, () => `<span class="es-mote" style="left:${rr(0, 100).toFixed(0)}%;bottom:${rr(0, 40).toFixed(0)}%;animation-duration:${rr(5, 10).toFixed(1)}s;animation-delay:${-rr(0, 9).toFixed(1)}s"></span>`).join('')}
      ${Array.from({ length: 6 }, (_, i) => `<span class="es-fall" style="left:${i * 17 + rr(0, 8)}%;animation-duration:${rr(7, 12).toFixed(1)}s;animation-delay:${-rr(0, 8).toFixed(1)}s">🍃</span>`).join('')}
      <div class="es-vig"></div>`;
  }  const part = s => document.querySelector('#expScene ' + s);

  // 풀숲 장면 시작: 탐험하는 포켓몬이 풀숲을 헤치고 걸어 들어온다
  const skip = () => typeof simSpeed === 'function' && simSpeed() > 1;   // 배속 시뮬레이션 중에는 탐험 장면 생략
  sc.start = async function (u, who) {
    const el = $id('expScene'); if (!el || skip()) return;
    build();
    el.style.setProperty('--ts', sc.ts);
    part('.es-title').innerHTML = `🌿 ${u.ko}의 풀숲 탐험!<small>${who || ''}</small>`;
    const img = part('.es-unit'); img.src = spr(u.dex); img.className = 'es-unit';
    part('.es-pop').innerHTML = ''; part('.es-bush').classList.remove('rustle');
    el.classList.remove('hidden'); void el.offsetWidth; el.classList.add('show');
    await wait(350);
    img.classList.add('walk');
    await wait(1500);
    img.classList.remove('walk'); img.classList.add('stand');
    await wait(250);
  };
  // 부스럭부스럭: 풀숲이 격하게 흔들리고 잎이 튄다
  sc.rustle = async function (ms = 900) {
    if (!$id('expScene') || !built || skip()) return;
    const bush = part('.es-bush'), img = part('.es-unit');
    bush.classList.add('rustle'); img.classList.remove('stand'); img.classList.add('peek');
    const al = part('.es-alert'); if (al) { al.classList.remove('on'); void al.offsetWidth; al.classList.add('on'); }
    const f = part('.es-field');
    for (let i = 0; i < 10; i++) {
      const l = document.createElement('span'); l.className = 'es-leaf'; l.textContent = i % 3 ? '🍃' : '🌿';
      l.style.left = `calc(55% + ${rr(-90, 90)}px)`; l.style.bottom = '90px'; f.appendChild(l);
      l.animate([{ opacity: 0, transform: 'translate(0,0) rotate(0)' }, { opacity: 1, offset: .2 }, { opacity: 0, transform: `translate(${rr(-160, 160)}px, ${-rr(80, 220)}px) rotate(${rr(-300, 300)}deg)` }], { duration: rr(700, 1100) * sc.ts, delay: rr(0, 500) * sc.ts, fill: 'forwards' }).onfinish = () => l.remove();
    }
    await wait(ms);
    bush.classList.remove('rustle'); img.classList.remove('peek'); img.classList.add('stand');
  };
  // 튀어나오기: spec = { kind: 'pokemon'|'tool'|'move', ... }
  sc.popOut = async function (spec) {
    if (!$id('expScene') || !built || skip()) return;
    const pop = part('.es-pop'); let html, color, label;
    if (spec.kind === 'pokemon') { html = `<img class="pk" src="images/artwork_m/${imgId(spec.dex)}.png" alt="">`; color = TYPE_COLOR[DEX[spec.dex].types[0]]; label = `야생의 ${DEX[spec.dex].ko}이(가) 튀어나왔다!`; }
    else if (spec.kind === 'tool') { color = TOOL_COLOR[spec.item]; html = `<div class="orb" style="--c:${color}">${TOOL_EMOJI[spec.item]}</div>`; label = `${ITEMS[spec.item].ko}을(를) 발견했다!`; }
    else if (spec.kind === 'event') { color = '#a855f7'; html = `<div class="orb mv" style="--c:${color}">🎴<small>이벤트 카드</small></div>`; label = '특수 이벤트 카드를 발견했다!'; }
    else { color = TYPE_COLOR[spec.mv.type]; html = `<div class="orb mv" style="--c:${color}">${TYPE_EMOJI[spec.mv.type]}<small>기술 카드</small></div>`; label = `기술 '${spec.mv.ko}'을(를) 발견했다!`; }
    pop.innerHTML = `<div class="it" style="--c:${color}">${html}<div class="cap">${label}</div></div>`;
    const rays = part('.es-rays'); rays.style.background = `repeating-conic-gradient(from 0deg, ${color}aa 0 8deg, #0000 8deg 22deg)`; rays.classList.remove('on'); void rays.offsetWidth; rays.classList.add('on');
    const it = pop.firstChild; void it.offsetWidth; it.classList.add('go');
    // 튀어오를 때 잎사귀 한 번 더
    sc.rustle(450);
    await wait(1700);
  };
  // 결과가 없을 때 알리는 한 줄 (예: 조우 실패)
  sc.note = async function (text) {
    if (!$id('expScene') || !built || skip()) return;
    await sc.rustle(700);
    part('.es-pop').innerHTML = `<div class="it go note" style="--c:#94a3b8"><div class="cap">${text}</div></div>`;
    await wait(1500);
  };
  sc.end = async function () {
    const el = $id('expScene');
    if (!el || el.classList.contains('hidden')) return;
    el.classList.remove('show');
    await wait(380);
    el.classList.add('hidden');
  };
  return sc;
})();
