// Day Zero Live: the full-screen attack sequence on the big screen, timed to drumroll.mp3.
//
// The drumroll builds until one big hit at 4.25s, then rings out until about 6.4s.
// A radar sweep rolls round all nine attacks, slows down, and locks on exactly on the hit.
// The attack then bursts into the middle and hands over to the result screen before the
// server sends results at 6.5s (SPIN_DURATION).
//
// Every frame is worked out from the time alone, so a dropped frame never puts it out of
// step, and any moment can be drawn on its own with frame().
(function (root) {
  'use strict';

  const T = Object.freeze({ rollStart: 350, landing: 3950, hit: 4250, detail: 4850, checking: 5250, handoff: 5700, morph: 450, end: 6200 });

  // Gaps between the last highlights, working back from the landing, so it slows right down
  const SLOWING = [430, 360, 300, 250, 210, 180, 155, 135, 118, 104, 92, 82];
  const FAST_GAP = 75;
  const TICKS = (() => {
    const times = [T.landing];
    for (let i = 0; ; i++) {
      const next = times[0] - (SLOWING[i] || FAST_GAP);
      if (next < T.rollStart) return times;
      times.unshift(next);
    }
  })();

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const span = (t, a, b) => clamp((t - a) / (b - a));
  const easeOut = x => 1 - Math.pow(1 - x, 3);
  const easeInOut = x => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const overshoot = x => { const c = 1.70158; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
  const mod = (a, n) => ((a % n) + n) % n;

  // Which attack is highlighted at time t. The last tick always lands on the real attack.
  function highlight(t, target, count) {
    let k = -1;
    while (k + 1 < TICKS.length && TICKS[k + 1] <= t) k++;
    const at = i => mod(target - (TICKS.length - 1 - i), count);
    if (k < 0) return { k, index: -1, prev: -1, since: 0, gap: FAST_GAP };
    const gap = k + 1 < TICKS.length ? TICKS[k + 1] - TICKS[k] : T.hit - TICKS[k];
    return { k, index: at(k), prev: k > 0 ? at(k - 1) : -1, since: t - TICKS[k], gap };
  }

  const CSS = `
  .afx{position:fixed;inset:0;z-index:130;overflow:hidden;color:#fff;user-select:none;-webkit-user-select:none}
  .afx[hidden]{display:none}
  .afx>*{position:absolute}
  .afx-bg{inset:0;will-change:opacity;background:radial-gradient(ellipse at 50% 48%,#220d16 0%,#0c0d16 52%,#05060a 100%)}
  .afx-stage{inset:0;will-change:transform}
  .afx-stage>*{position:absolute}
  .afx-grid{inset:-60px;background-image:linear-gradient(rgba(148,163,184,.07) 1px,transparent 1px),linear-gradient(90deg,rgba(148,163,184,.07) 1px,transparent 1px);background-size:48px 48px}
  .afx-radar,.afx-ring{left:50%;top:50%;border-radius:50%;pointer-events:none}
  .afx-radar{background:conic-gradient(from 0deg,rgba(239,68,68,0) 0deg,rgba(239,68,68,0) 292deg,rgba(239,68,68,.3) 358deg,rgba(252,165,165,.95) 359.4deg,rgba(239,68,68,0) 360deg);will-change:transform}
  .afx-ring{border:1px solid rgba(248,113,113,.2);will-change:opacity}
  .afx-tiles{left:0;top:0}
  .afx-tile{position:absolute;left:0;top:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.5vh;width:min(13.5vw,22vh);min-height:min(14vh,10.5vw);padding:.8vh .5vw;border-radius:14px;background:rgba(15,18,29,.92);border:2px solid rgba(148,163,184,.22);text-align:center;will-change:transform,opacity}
  .afx-tile b{font-size:min(5.8vh,4.4vw);font-weight:400;line-height:1.1}
  .afx-tile span{font-size:max(12px,min(2.15vh,1.45vw));font-weight:800;line-height:1.15;color:#cbd5e1}
  .afx-tile.on{background:linear-gradient(180deg,#b91c1c,#6b1010);border-color:#fecaca;box-shadow:0 0 0 4px rgba(248,113,113,.35),0 0 48px 6px rgba(239,68,68,.65);z-index:2}
  .afx-tile.on span{color:#fff}
  .afx-tile.trail{border-color:rgba(248,113,113,.65);background:rgba(69,16,22,.92)}
  .afx-center{left:50%;top:50%;transform:translate(-50%,-50%);width:94vw;display:flex;flex-direction:column;align-items:center;text-align:center;pointer-events:none;z-index:3}
  .afx-kicker{font-size:max(14px,min(2.7vh,2.1vw));font-weight:900;letter-spacing:.3em;text-transform:uppercase;color:#fca5a5;white-space:nowrap;will-change:transform,opacity}
  .afx-window{height:min(19vh,15vw);width:min(40vw,40vh);display:flex;align-items:center;justify-content:center;overflow:hidden}
  .afx-window.open{overflow:visible}
  .afx-icon{font-size:min(21.6vh,16.8vw);line-height:1.15;will-change:transform,opacity}
  .afx-name{font-size:min(8.8vh,6.35vw);font-weight:900;line-height:1.15;white-space:nowrap;will-change:transform,opacity}
  .afx-after{position:absolute;left:0;right:0;top:100%;display:flex;flex-direction:column;align-items:center;padding-top:6vh}
  .afx-plain{max-width:34em;font-size:max(16px,min(3.2vh,2.3vw));font-weight:600;line-height:1.4;color:#f1f5f9}
  .afx-checking{margin-top:2.6vh;font-size:max(14px,min(2.6vh,2vw));font-weight:700;color:#a8b5c8;font-variant-numeric:tabular-nums}
  .afx-round{left:3vw;top:4.5vh;font-size:max(13px,min(2.1vh,1.6vw));font-weight:900;letter-spacing:.2em;text-transform:uppercase;color:#a8b5c8}
  .afx-track{left:50%;bottom:min(3.8vh,3vw);transform:translateX(-50%);width:min(44vw,620px);display:grid;grid-template-columns:1fr auto;gap:6px 14px;align-items:end}
  .afx-track-label{font-size:max(12px,min(1.8vh,1.35vw));font-weight:800;letter-spacing:.22em;text-transform:uppercase;color:#a8b5c8}
  .afx-pct{font-size:max(13px,min(2.2vh,1.7vw));font-weight:900;font-variant-numeric:tabular-nums}
  .afx-bar{grid-column:1/-1;height:8px;border-radius:4px;background:rgba(148,163,184,.2);overflow:hidden}
  .afx-bar i{display:block;height:100%;width:100%;transform-origin:left;transform:scaleX(0);will-change:transform;background:linear-gradient(90deg,#f97316,#ef4444)}
  .afx-wave{left:50%;top:50%;width:20vh;height:20vh;margin:-10vh 0 0 -10vh;border-radius:50%;border:5px solid rgba(252,165,165,.95);box-shadow:0 0 40px rgba(239,68,68,.85),inset 0 0 40px rgba(239,68,68,.5);opacity:0;pointer-events:none;will-change:transform,opacity}
  .afx-hazard{left:-60px;right:-60px;height:min(1.9vh,14px);background:repeating-linear-gradient(135deg,#ef4444 0 16px,#16070b 16px 32px);will-change:transform}
  .afx-hazard.top{top:0}
  .afx-hazard.bottom{bottom:0}
  .afx-vignette{inset:0;pointer-events:none;will-change:opacity;opacity:.2;background:radial-gradient(ellipse 78% 74% at 50% 50%,rgba(220,38,38,0) 55%,rgba(220,38,38,.55) 82%,rgba(220,38,38,.95) 100%)}
  .afx-sparks{inset:0;width:100%;height:100%;pointer-events:none}
  .afx-flash{inset:0;pointer-events:none;will-change:opacity;opacity:0;background:radial-gradient(circle at 50% 50%,rgba(255,228,214,.95),rgba(239,68,68,.8) 38%,rgba(127,29,29,.35) 100%)}
  /* short windows: drop the decorative bar and round label to make room */
  @media (max-height:460px){.afx-track,.afx-round{display:none}.afx-kicker{letter-spacing:.16em}}
  /* upright screens (a phone previewing it): narrower ring, tiles sized by width */
  @media (max-aspect-ratio:1/1){
    .afx-tile{width:21vw;min-height:0;gap:2px;padding:5px 2px}
    .afx-tile b{font-size:7vw}
    .afx-tile span{font-size:max(12px,2.8vw)}
    .afx-kicker{font-size:max(13px,3.4vw);letter-spacing:.16em}
    .afx-window{height:21vw;width:44vw}
    .afx-icon{font-size:24vw}
    .afx-name{font-size:8.2vw}
    .afx-plain{font-size:max(15px,4.2vw);padding:0 7vw}
    .afx-checking{font-size:max(13px,3.6vw)}
    .afx-track{width:78vw}
  }
  `;

  const HTML = `
    <div class="afx-bg"></div>
    <div class="afx-stage">
      <div class="afx-grid"></div>
      <div class="afx-ring" data-ring="1"></div><div class="afx-ring" data-ring="0.66"></div><div class="afx-ring" data-ring="0.33"></div>
      <div class="afx-radar"></div>
      <div class="afx-tiles"></div>
      <div class="afx-wave"></div><div class="afx-wave"></div>
      <div class="afx-center">
        <div class="afx-kicker"></div>
        <div class="afx-window"><div class="afx-icon"></div></div>
        <div class="afx-name"></div>
        <div class="afx-after"><div class="afx-plain"></div><div class="afx-checking"></div></div>
      </div>
      <div class="afx-round"></div>
      <div class="afx-track"><span class="afx-track-label"></span><span class="afx-pct"></span><div class="afx-bar"><i></i></div></div>
    </div>
    <div class="afx-hazard top"></div><div class="afx-hazard bottom"></div>
    <div class="afx-vignette"></div>
    <canvas class="afx-sparks"></canvas>
    <div class="afx-flash"></div>`;

  // The same burst every time, from a small fixed random sequence
  function makeSparks(count) {
    let seed = 20261127;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    return Array.from({ length: count }, () => ({ angle: rnd() * Math.PI * 2, speed: 0.3 + rnd() * 1.1, size: 1.5 + rnd() * 3.5, life: 650 + rnd() * 950, tone: rnd() }));
  }

  function create(attacks) {
    if (!document.getElementById('afx-style')) {
      const style = document.createElement('style');
      style.id = 'afx-style';
      style.textContent = CSS;
      document.head.appendChild(style);
    }
    const el = document.createElement('div');
    el.className = 'afx';
    el.id = 'attack-fx';
    el.hidden = true;
    el.setAttribute('role', 'img');
    el.innerHTML = HTML;
    document.body.appendChild(el);

    const q = s => el.querySelector(s);
    const bg = q('.afx-bg'), stage = q('.afx-stage'), radar = q('.afx-radar'), rings = [...el.querySelectorAll('.afx-ring')];
    const tilesBox = q('.afx-tiles'), kicker = q('.afx-kicker'), win = q('.afx-window'), icon = q('.afx-icon'), nameEl = q('.afx-name');
    const plain = q('.afx-plain'), checking = q('.afx-checking'), roundEl = q('.afx-round'), track = q('.afx-track');
    const trackLabel = q('.afx-track-label'), pctEl = q('.afx-pct'), bar = q('.afx-bar i'), waves = [...el.querySelectorAll('.afx-wave')];
    const hazards = [...el.querySelectorAll('.afx-hazard')], vignette = q('.afx-vignette'), canvas = q('.afx-sparks'), flash = q('.afx-flash');
    const ctx = canvas.getContext('2d');
    const sparks = makeSparks(170);

    tilesBox.innerHTML = attacks.map(a => '<div class="afx-tile"><b></b><span></span></div>').join('');
    const tiles = [...tilesBox.children];
    tiles.forEach((tile, i) => { tile.children[0].textContent = attacks[i].icon; tile.children[1].textContent = attacks[i].name; });
    const angleOf = i => -90 + i * (360 / attacks.length); // first at the top, then clockwise

    let run = null; // the sequence being shown
    let raf = null, safety = null;

    // Writing the same text again still makes the browser re-lay out, so only write changes
    const setText = (node, text) => { if (node.afxText !== text) { node.afxText = text; node.textContent = text; } };
    let laidOut = '', sparksDirty = false;

    function size() {
      const W = el.clientWidth, H = el.clientHeight;
      const upright = W <= H;
      return { W, H, upright, cx: W / 2, cy: H / 2, rx: Math.min(W * (upright ? 0.38 : 0.39), H * 0.72), ry: H * (upright ? 0.36 : 0.335) };
    }

    function setShown(value) {
      setText(icon, value ? value.icon : '📡');
      setText(nameEl, value ? value.name : 'Scanning…');
    }

    // The radar and rings only need sizing when the screen size changes
    function layOut(s) {
      const key = s.W + 'x' + s.H;
      if (key === laidOut) return;
      laidOut = key;
      const d = s.rx * 2.35;
      Object.assign(radar.style, { width: d + 'px', height: d + 'px', margin: `${-d / 2}px 0 0 ${-d / 2}px` });
      rings.forEach(ring => {
        const f = Number(ring.dataset.ring), w = s.rx * 2 * f, h = s.ry * 2 * f;
        Object.assign(ring.style, { width: w + 'px', height: h + 'px', margin: `${-h / 2}px 0 0 ${-w / 2}px` });
      });
    }

    function setup(attack, options) {
      const target = attacks.findIndex(a => a.id === attack.id);
      const calm = options.reducedMotion != null ? options.reducedMotion
        : !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
      run = { attack, target: Math.max(0, target), options, calm, hitDone: false, handedOff: false, morph: null };
      el.hidden = false;
      el.setAttribute('aria-label', 'An attack is on its way');
      laidOut = '';
      setShown(null);
      setText(roundEl, options.round ? `Round ${options.round}${options.maxRounds ? ' of ' + options.maxRounds : ''}` : '');
      setText(plain, attack.plain || attack.desc || '');
      [bg, stage, kicker, plain, checking, track, roundEl, ...hazards, vignette].forEach(n => { n.style.opacity = ''; });
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      sparksDirty = false;
    }

    function drawRadar(t, s, hl) {
      layOut(s);
      const step = 360 / attacks.length;
      const first = angleOf(mod(run.target - (TICKS.length - 1), attacks.length));
      let sweep;
      if (hl.k < 0) sweep = first - step * (1 + (T.rollStart - t) / FAST_GAP);
      else sweep = first + (hl.k - 1 + easeOut(clamp(hl.since / Math.min(110, hl.gap)))) * step;
      radar.style.transform = `scaleY(${s.ry / s.rx}) rotate(${sweep + 90}deg)`;
      radar.style.opacity = String(span(t, 150, 600) * (1 - span(t, T.hit, T.hit + 450)));
      const ringLevel = String(span(t, 100, 500) * (1 - span(t, T.hit, T.hit + 600)));
      rings.forEach(ring => { ring.style.opacity = ringLevel; });
    }

    function drawTiles(t, s, hl) {
      const burst = easeOut(span(t, T.hit, T.hit + 620));
      tiles.forEach((tile, i) => {
        const a = angleOf(i) * Math.PI / 180;
        const spread = 1 + (run.calm ? 0 : burst * 0.95);
        const x = s.cx + s.rx * spread * Math.cos(a), y = s.cy + s.ry * spread * Math.sin(a);
        const pop = easeOut(span(t, 60 + i * 38, 360 + i * 38));
        const locked = t >= T.landing;
        const on = hl.index === i && (t < T.hit || i === run.target);
        const trail = !locked && hl.prev === i && hl.since < 160;
        let scale = 0.6 + 0.4 * pop;
        // on an upright screen there's less room at the sides, so the highlight grows less
        const grow = s.upright ? 0.5 : 1;
        if (on) scale *= locked && !run.calm ? 1 + grow * (0.2 + 0.05 * Math.sin((t - T.landing) / 38)) : 1 + grow * 0.17;
        tile.classList.toggle('on', on);
        tile.classList.toggle('trail', trail);
        tile.style.transform = `translate3d(${x}px,${y}px,0) translate(-50%,-50%) scale(${scale})`;
        const dim = locked ? 0.28 : 0.5;
        tile.style.opacity = String(pop * (on ? 1 : trail ? 0.85 : dim) * (1 - burst));
      });
    }

    function drawCenter(t, s, hl) {
      const vh = s.H / 100;
      if (t < T.hit) {
        setShown(hl.index >= 0 ? attacks[hl.index] : null);
        // each new highlight rolls up into the window
        const p = hl.index < 0 ? 1 : easeOut(clamp(hl.since / Math.min(150, hl.gap * 0.8)));
        const windUp = 1 - 0.12 * easeInOut(span(t, T.hit - 170, T.hit)); // a small pull back before the hit
        const lift = run.calm ? 0 : (1 - p) * 62;
        win.classList.remove('open');
        icon.style.transform = `translateY(${lift}%) scale(${0.625 * windUp})`;
        icon.style.opacity = String(0.3 + 0.7 * p);
        nameEl.style.transform = `translateY(${lift * 0.45}%) scale(${0.725 * windUp})`;
        nameEl.style.opacity = String((0.3 + 0.7 * p) * span(t, 120, 420));
        nameEl.style.textShadow = '0 4px 30px rgba(0,0,0,.8)';
        setText(kicker, t < T.landing ? '⚠ Incoming attack' : '⚠ Locking on…');
        const intro = easeOut(span(t, 0, 450));
        kicker.style.transform = `scale(${run.calm ? 1 : 1.7 - 0.7 * intro})`;
        kicker.style.opacity = String(intro * (0.78 + 0.22 * Math.abs(Math.cos(t / 330))));
      } else {
        setShown(run.attack);
        const since = t - T.hit;
        win.classList.add('open');
        const grow = run.calm ? 1 : overshoot(span(t, T.hit, T.hit + 470));
        icon.style.transform = `translateY(${-3.2 * vh}px) scale(${0.55 + 0.45 * grow})`;
        icon.style.opacity = '1';
        const slam = run.calm ? 1 : easeOut(span(t, T.hit, T.hit + 250));
        nameEl.style.transform = `translateY(${2.4 * vh}px) scale(${1.74 - 0.74 * slam})`;
        nameEl.style.opacity = String(run.calm ? 1 : span(t, T.hit, T.hit + 110));
        // the name glitches apart and settles
        const glitch = run.calm ? 0 : Math.pow(1 - span(t, T.hit, T.hit + 620), 2) * 16;
        const dx = glitch * (Math.sin(since / 23) > 0 ? 1 : -0.6);
        nameEl.style.textShadow = `${dx}px 0 rgba(56,189,248,.85),${-dx}px 0 rgba(239,68,68,.9),0 0 42px rgba(239,68,68,.55)`;
        setText(kicker, run.options.round ? `Round ${run.options.round} attack` : 'Attack');
        kicker.style.transform = `translateY(${-6.4 * vh}px)`;
        kicker.style.opacity = String(span(t, T.hit + 60, T.hit + 320));
      }
      const detail = easeOut(span(t, T.detail, T.detail + 380));
      plain.style.opacity = String(detail);
      plain.style.transform = `translateY(${(1 - detail) * 18}px)`;
      checking.style.opacity = String(span(t, T.checking, T.checking + 300));
      setText(checking, "Checking everyone's defences" + '.'.repeat(1 + (Math.floor(t / 260) % 3)));
    }

    function drawImpact(t, s) {
      const since = t - T.hit;
      // one soft flash only, so nothing strobes
      flash.style.opacity = String(!run.calm && since >= 0 ? 0.55 * (1 - span(t, T.hit, T.hit + 400)) : 0);
      waves.forEach((wave, i) => {
        const start = T.hit + i * 140, p = span(t, start, start + 760);
        wave.style.opacity = String(!run.calm && p > 0 && p < 1 ? 1 - p : 0);
        wave.style.transform = `scale(${0.35 + easeOut(p) * 7})`;
      });
      // a slow push in while it rolls, then a short shake on the hit
      let sx = 0, sy = 0, zoom = 1;
      if (!run.calm) {
        if (since < 0) zoom = 1 + (s.upright ? 0 : 0.045) * easeInOut(span(t, 0, T.hit)); // no room on upright screens
        else if (since < 500) {
          const amp = 16 * Math.pow(1 - since / 500, 2);
          sx = amp * Math.sin(since * 0.095);
          sy = amp * Math.cos(since * 0.123);
        }
      }
      stage.style.transform = `translate(${sx}px,${sy}px) scale(${zoom})`;

      const sparking = !run.calm && since >= 0 && since <= 1700;
      if (!sparking && !sparksDirty) return;
      const dpr = Math.min(1.5, root.devicePixelRatio || 1);
      if (canvas.width !== Math.round(s.W * dpr) || canvas.height !== Math.round(s.H * dpr)) {
        canvas.width = Math.round(s.W * dpr);
        canvas.height = Math.round(s.H * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, s.W, s.H);
      sparksDirty = sparking;
      if (!sparking) return;
      const reach = Math.min(s.W, s.H) * 1.5, originY = s.cy - s.H * 0.03;
      const where = (spark, ms) => {
        const sec = ms / 1000, dist = spark.speed * reach * (1 - Math.exp(-2.6 * sec)) / 2.6 * 1.6;
        return [s.cx + Math.cos(spark.angle) * dist, originY + Math.sin(spark.angle) * dist * 0.72 + 220 * sec * sec];
      };
      ctx.lineCap = 'round';
      sparks.forEach(spark => {
        if (since >= spark.life) return;
        const fade = 1 - since / spark.life;
        const [x, y] = where(spark, since), [px, py] = where(spark, Math.max(0, since - 38));
        ctx.globalAlpha = fade;
        ctx.strokeStyle = spark.tone < 0.5 ? '#f87171' : spark.tone < 0.82 ? '#fb923c' : '#fff7ed';
        ctx.lineWidth = spark.size * (0.5 + fade * 0.5);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(x, y);
        ctx.stroke();
      });
      ctx.globalAlpha = 1;
    }

    function drawChrome(t) {
      const pct = t < T.hit ? Math.floor(99 * easeInOut(span(t, T.rollStart, T.landing + 200))) : 100;
      setText(trackLabel, t < T.hit ? 'Tracing the attack' : 'Threat locked');
      setText(pctEl, pct + '%');
      bar.style.transform = `scaleX(${pct / 100})`;
      track.style.opacity = String(span(t, 200, 600));
      const slide = run.calm ? 1 : easeOut(span(t, 0, 420));
      hazards.forEach((h, i) => {
        const away = (1 - slide) * (i ? 100 : -100);
        h.style.transform = `translate(${run.calm ? 0 : (t * 0.05) % 45.25}px,${away}%)`;
      });
      const pulse = run.calm ? 0 : 0.06 * Math.sin((t / 1000) * 2 * Math.PI * 1.4);
      vignette.style.opacity = String(t < T.hit ? 0.14 + 0.36 * span(t, 0, T.hit) + pulse : 0.62 - 0.34 * span(t, T.hit, T.hit + 1200));
    }

    // The attack's icon and name glide into their places on the result screen underneath
    function startMorph() {
      run.handedOff = true;
      const targets = run.options.onHandoff ? run.options.onHandoff(run.attack) : null;
      if (!targets || !targets.icon || !targets.name) { run.morph = { none: true }; return; }
      const plan = (from, to) => {
        const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
        const m = new DOMMatrixReadOnly(getComputedStyle(from).transform);
        const fromScale = m.a || 1;
        const sizeRatio = parseFloat(getComputedStyle(to).fontSize) / (parseFloat(getComputedStyle(from).fontSize) * fromScale);
        return { tx: m.e, ty: m.f, scale: fromScale, dx: (b.left + b.width / 2) - (a.left + a.width / 2), dy: (b.top + b.height / 2) - (a.top + a.height / 2), ratio: sizeRatio };
      };
      run.morph = { icon: plan(icon, targets.icon), name: plan(nameEl, targets.name), hidden: [targets.icon, targets.name] };
      run.morph.hidden.forEach(n => { n.style.visibility = 'hidden'; });
    }

    function drawMorph(t) {
      const p = easeInOut(span(t, T.handoff, T.handoff + T.morph));
      // the scan's own words go first, then its backdrop, so text never sits on top of text
      const fadeTo = (nodes, level) => nodes.forEach(n => { n.style.opacity = String(Math.min(Number(n.style.opacity || 1), level)); });
      fadeTo([kicker, plain, checking, track, roundEl], 1 - span(t, T.handoff, T.handoff + 150));
      fadeTo([bg, vignette, ...hazards], 1 - easeInOut(span(t, T.handoff + 150, T.handoff + T.morph)));
      if (run.morph.none) { stage.style.opacity = String(1 - p); return; }
      tiles.forEach(tile => { tile.style.opacity = '0'; });
      const move = (node, m) => { node.style.transform = `translate(${m.tx + m.dx * p}px,${m.ty + m.dy * p}px) scale(${m.scale * (1 + (m.ratio - 1) * p)})`; };
      move(icon, run.morph.icon);
      move(nameEl, run.morph.name);
      nameEl.style.textShadow = `0 0 42px rgba(239,68,68,${0.55 * (1 - p)})`;
    }

    function render(t) {
      if (!run) return;
      const s = size();
      const holdT = Math.min(t, T.handoff);
      const hl = highlight(holdT, run.target, attacks.length);
      drawRadar(holdT, s, hl);
      drawTiles(holdT, s, hl);
      drawCenter(holdT, s, hl);
      drawChrome(holdT);
      drawImpact(t, s);
      if (t >= T.hit && !run.hitDone) {
        run.hitDone = true;
        el.setAttribute('aria-label', 'Attack: ' + run.attack.name);
        if (run.options.onImpact) run.options.onImpact(run.attack);
      }
      if (t >= T.handoff) {
        if (!run.handedOff) startMorph();
        drawMorph(t);
      }
    }

    function stop() {
      cancelAnimationFrame(raf);
      clearTimeout(safety);
      raf = safety = null;
      if (run && run.morph && run.morph.hidden) run.morph.hidden.forEach(n => { n.style.visibility = ''; });
      run = null;
      el.hidden = true;
      stage.style.opacity = '';
    }

    // options: round, maxRounds, clock() → ms since the reel began, onImpact(),
    // onHandoff(attack) → { icon, name } elements to glide into, reducedMotion
    function play(attack, options = {}) {
      stop();
      setup(attack, options);
      const began = performance.now();
      const clock = options.clock || (() => performance.now() - began);
      render(0);
      const tick = () => {
        const t = clock();
        render(t);
        if (t < T.end) raf = requestAnimationFrame(tick);
        else stop();
      };
      raf = requestAnimationFrame(tick);
      // If the browser stops drawing frames (a hidden tab), still hand over and finish on time
      safety = setTimeout(() => { render(T.end); stop(); }, T.end + 300);
    }

    // Draw one moment as a still (used for testing and previews)
    function frame(attack, options, t) {
      stop();
      setup(attack, options || {});
      render(t);
    }

    // draw(t) redraws the sequence set up by play() or frame(), for timing tests
    return { play, frame, draw: render, stop, element: el, get running() { return !!run; } };
  }

  const api = { create, TIMING: T, TICKS, highlight };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.AttackFX = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
