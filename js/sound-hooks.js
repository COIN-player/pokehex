// 연출 함수에 효과음을 연결한다 (game.js 뒤에 불러온다)
(() => {
  const wrap = (obj, name, before) => {
    const fn = obj && obj[name]; if (typeof fn !== 'function') return;
    obj[name] = function (...args) { try { before(...args); } catch (_) {} return fn.apply(this, args); };
  };
  wrap(DiceFx, 'small', () => Sfx.play('check'));
  wrap(Fx, 'cast', (user, mv) => { Sfx.cry(user.dex); Sfx.cast(mv.type); });
  wrap(Battle, 'play', (user, mv) => { Sfx.cry(user.dex); setTimeout(() => Sfx.cast(mv.type), 650); });
  wrap(Fx, 'dash', () => Sfx.play('dash'));
  wrap(Fx, 'hit', (u, power = 1) => Sfx.play(power >= 1.8 ? 'crit' : power < 1 ? 'weak' : 'hit'));
  wrap(Fx, 'heal', () => Sfx.play('heal'));
  wrap(Fx, 'stat', (u, up) => Sfx.play(up ? 'statUp' : 'statDown'));
  wrap(Fx, 'status', () => Sfx.play('status'));
  wrap(Fx, 'faint', u => { Sfx.cry(u.dex); Sfx.play('faint'); });
  wrap(Scene, 'start', () => Sfx.play('explore'));
  wrap(Scene, 'rustle', () => Sfx.play('rustle'));
  wrap(Scene, 'note', () => setTimeout(() => Sfx.play('fail'), 500));
  wrap(Scene, 'popOut', spec => { if (spec.kind === 'pokemon') Sfx.cry(spec.dex, .5); });
  wrap(Scene, 'popOut', spec => Sfx.play(spec.kind === 'pokemon' ? 'ally' : spec.kind === 'event' ? 'event' : spec.kind === 'tool' ? 'item' : 'found'));

  const evolve = Cards.evolve;
  Cards.evolve = (from, to, opts = {}) => {
    if (!Settings.get('view.evolution'))   // 장면을 끄면 완료음과 울음소리만 낸다
      return evolve(from, to, { ...opts, onFlash: () => { Sfx.play('evoDone'); Sfx.cry(to, .3); if (opts.onFlash) opts.onFlash(); } });
    Sfx.play('evoStart');
    return evolve(from, to, { ...opts, onFlash: () => { Sfx.play('evoFlash'); setTimeout(() => Sfx.play('evoDone'), 600); Sfx.cry(to, 1.5); if (opts.onFlash) opts.onFlash(); } });
  };
  document.addEventListener('click', e => { if (e.target.closest('button')) Sfx.play('click'); }, true);
})();
