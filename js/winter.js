(() => {
  'use strict';

  /* ================= SETTINGS: edit these ================= */
  const SETTINGS = {
    // 'auto' = follow the dates below, 'on' = always show, 'off' = never show
    mode: 'auto',

    // Month-day. Repeats every year, and may run across New Year.
    // Both days are included.
    start: '12-01',
    end: '01-31',

    // Hidden under the snow. Keep it short so it stays readable on phones.
    message: 'Happy Holidays from Satyam!'
  };
  /* Testing: add ?winter=on or ?winter=off to the page address.
     Add ?winterdate=07-15 to pretend it is another day.        */
  /* ======================================================== */

  const STORE = 'winter-snow-off';
  const params = new URLSearchParams(location.search);
  const forced = params.get('winter');

  function inSeason(md, start, end) {
    return start <= end ? md >= start && md <= end : md >= start || md <= end;
  }
  function today() {
    const t = params.get('winterdate');
    if (/^\d\d-\d\d$/.test(t || '')) return t;
    const d = new Date();
    return String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function available() {
    if (forced === 'on') return true;
    if (forced === 'off' || SETTINGS.mode === 'off') return false;
    return SETTINGS.mode === 'on' || inSeason(today(), SETTINGS.start, SETTINGS.end);
  }
  const store = {
    isOff() { try { return localStorage.getItem(STORE) === '1'; } catch { return false; } },
    set(off) { try { off ? localStorage.setItem(STORE, '1') : localStorage.removeItem(STORE); } catch { /* private mode */ } }
  };

  const section = document.getElementById('about');
  const content = document.querySelector('.content');
  if (!section || !content || !available()) return;

  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let stop = null, onButton = null;

  function show() {
    if (onButton) { onButton.remove(); onButton = null; }
    if (stop) stop();
    try { stop = scene(motion.matches); } catch (e) { fail(e); }
  }
  function fail(e) {
    console.warn('Winter scene stopped:', e);
    if (stop) { const s = stop; stop = null; try { s(); } catch { /* already gone */ } }
    clean();
  }
  function clean() {
    section.classList.remove('winter');
    document.documentElement.classList.remove('winter-party');
    section.querySelectorAll('[data-winter]').forEach(n => n.remove());
  }
  function turnOff() {
    store.set(true);
    if (stop) { stop(); stop = null; }
    showOnButton(true);
  }
  function showOnButton(focus) {
    onButton = document.createElement('button');
    onButton.type = 'button';
    onButton.className = 'winter-on-btn';
    onButton.textContent = '❄ Turn on snow';
    onButton.addEventListener('click', () => {
      store.set(false); show();
      const b = section.querySelector('[data-act="off"]');
      if (b) b.focus({ preventScroll: true });
    });
    section.append(onButton);
    if (focus) onButton.focus({ preventScroll: true });
  }

  if (store.isOff() && forced !== 'on') showOnButton(false); else show();
  motion.addEventListener('change', () => { if (stop) show(); });

  /* ==================== The scene ==================== */
  function scene(still) {
    const ac = new AbortController();
    const TAU = Math.PI * 2, G = 1400;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const rand = (a, b) => a + Math.random() * (b - a);

    /* ----- Page elements ----- */
    const el = (tag, cls) => {
      const n = document.createElement(tag);
      n.className = cls; n.dataset.winter = ''; return n;
    };
    const canvas = el('canvas', 'winter-canvas');
    canvas.setAttribute('aria-hidden', 'true');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas is not available');
    const stage = el('div', 'winter-stage' + (still ? ' is-still' : ''));
    stage.setAttribute('role', 'img');
    stage.setAttribute('aria-label', 'A snowy evening with a snowman, snowballs and a Santa hat.');
    const bar = el('div', 'winter-bar');
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', 'Snow scene tools');
    const hint = el('p', 'winter-hint');
    hint.textContent = still
      ? 'A still picture is shown because your device asks for reduced motion.'
      : 'Drag the snow to roll a ball, stack three to build a snowman, flick a small ball to throw it. Something is buried under the snow.';
    const status = el('p', 'winter-status');
    status.setAttribute('role', 'status');

    const CLOTHES = { hat: 'Santa hat', cap: 'Grad cap', scarf: 'Scarf', glasses: 'Glasses' };
    const button = (act, label) => {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.act = act;
      if (act === 'shovel' || CLOTHES[act]) {
        const c = document.createElement('canvas');
        c.width = c.height = 78; c.setAttribute('aria-hidden', 'true');
        const x = c.getContext('2d');
        x.scale(3, 3);
        if (act === 'shovel') { x.translate(8, 21); x.scale(.42, .42); drawShovel(x); }
        else { x.translate(13, { hat: 22, cap: 17, scarf: 9, glasses: 13 }[act]); drawItem(x, act, act === 'hat' ? 11 : 12); }
        b.append(c);
      }
      b.append(label); bar.append(b); return b;
    };
    let shovelBtn = null;
    if (!still) {
      shovelBtn = button('shovel', 'Shovel');
      shovelBtn.setAttribute('aria-pressed', 'false');
      for (const k in CLOTHES) button(k, CLOTHES[k]).className = 'winter-item';
      button('fresh', 'Fresh snow');
    }
    button('off', 'Turn off snow');

    section.classList.add('winter');
    const stats = section.querySelector('.stats');
    section.prepend(canvas);
    [stage, bar, hint, status].forEach(n => section.insertBefore(n, stats));

    /* ----- State. Positions are measured from the top left of the stage. ----- */
    let W = 0, H = 0, S = 1, top = 0, dpr = 1, GT = 0;   // GT = where the snow begins
    let bg, snow, thick, chip, grid, cols = 0, rows = 0;
    const CELL = 8;
    let stacks = [], items = [], piles = [], bits = [], flying = [], flakes = [];
    let revealed = false, party = 0, clock = 0, shovel = false, drag = null, land = null;
    let look = { x: 0, y: 0 }, shovelAt = null, raf = 0, last = 0, onScreen = true, partyTimer = 0;

    const layer = (w, h) => {
      const c = document.createElement('canvas');
      c.width = Math.ceil(w * dpr); c.height = Math.ceil(h * dpr);
      const x = c.getContext('2d'); x.scale(dpr, dpr);
      return { c, x, w, h };
    };
    const minY = () => GT + 16;
    const maxY = () => H - 8;
    const surface = x => GT + Math.sin(x * .011) * 5 + Math.sin(x * .031 + 1) * 3;

    function layout() {
      const cs = getComputedStyle(content);
      const padTop = parseFloat(cs.paddingTop), padLeft = parseFloat(cs.paddingLeft);
      const w = Math.floor(document.documentElement.clientWidth - content.getBoundingClientRect().left);
      const h = stage.offsetHeight, t = stage.offsetTop + padTop, d = Math.min(devicePixelRatio || 1, 2);
      if (w < 50 || (w === W && h === H && t === top && d === dpr)) return;
      const oldW = W, resized = w !== W || h !== H || d !== dpr, dy = h - H;
      W = w; H = h; top = t; dpr = d;
      S = W < 560 ? .78 : 1;
      GT = Math.round(H * .52);
      canvas.width = Math.round(W * dpr); canvas.height = Math.round((top + H) * dpr);
      canvas.style.cssText = `left:${-padLeft}px;top:${-padTop}px;width:${W}px;height:${top + H}px`;
      stage.style.marginLeft = -padLeft + 'px';
      stage.style.marginRight = padLeft - W + 'px';   // stops the wide stage from stretching the page
      stage.style.width = W + 'px';
      paintBackground();
      if (resized) {
        coverGround();
        if (revealed) clearRect(chip.x - 8, chip.y - 8, chip.w + 16, chip.h + 16);
        if (!oldW) begin();
        else for (const o of [...stacks, ...items, ...piles]) {
          o.x = clamp(o.x * W / oldW, 24, W - 24);
          o.y = clamp(o.y + dy, minY(), maxY());
        }
      }
      const n = Math.round(clamp(W * (top + H) / 9000, 40, 120));
      flakes = Array.from({ length: n }, () => ({ x: rand(0, W), y: rand(-top, GT + 30), r: rand(.8, 2.6), v: rand(16, 44), p: rand(0, TAU) }));
      draw();
    }

    function begin() {
      stacks = [
        makeStack(W * .76, GT + 30, [40 * S, 31 * S, 24 * S]),
        makeStack(W * .14, GT + 44, [17 * S]),
        makeStack(W * .34, GT + 34, [19 * S])
      ];
      items = [makeItem('hat', W * .52, GT + 42)];
    }
    function makeStack(x, y, balls) {
      return { x, y, balls, z: 0, vz: 0, vx: 0, rot: 0, wear: {}, headless: false, wobble: 0 };
    }
    function makeItem(type, x, y) { return { type, x, y, z: 0, vz: 0, vx: 0 }; }
    const maxR = () => 46 * S;

    // Centre of every ball in a stack, bottom first
    function centres(s) {
      const out = []; let y = s.y - s.z - s.balls[0];
      s.balls.forEach((r, i) => {
        if (i) y -= (s.balls[i - 1] + r) * .82;
        out.push({ x: s.x + Math.sin(clock * 22) * s.wobble * i * 5, y, r });
      });
      return out;
    }
    const headOf = s => centres(s)[s.balls.length - 1];

    /* ----- Snow cover ----- */
    function coverGround() {
      const fill = (l, a, b) => {
        const g = l.x.createLinearGradient(0, GT - 8, 0, H);
        g.addColorStop(0, a); g.addColorStop(1, b);
        l.x.fillStyle = g; l.x.beginPath(); l.x.moveTo(0, H);
        for (let x = 0; x <= W + 8; x += 8) l.x.lineTo(x, surface(x));
        l.x.lineTo(W + 8, H); l.x.fill();
      };
      snow = layer(W, H); thick = layer(W, H);
      fill(snow, '#f4eee3', '#cfdedd'); fill(thick, '#9db6b8', '#86a3a7');
      // soft drifts and sparkles
      for (let i = 0; i < W / 26; i++) {
        const x = rand(0, W), y = rand(GT + 18, H - 6);
        snow.x.fillStyle = 'rgba(134,165,170,.13)';
        snow.x.beginPath(); snow.x.ellipse(x, y, rand(20, 60), rand(2, 5), 0, 0, TAU); snow.x.fill();
        snow.x.fillStyle = 'rgba(255,255,255,.9)';
        snow.x.fillRect(rand(0, W), rand(GT + 14, H), 1.5, 1.5);
      }
      cols = Math.ceil(W / CELL); rows = Math.ceil((H - GT) / CELL);
      grid = new Uint8Array(cols * rows);
    }
    function erase(path) {
      for (const l of [snow, thick]) {
        l.x.save(); l.x.globalCompositeOperation = 'destination-out';
        l.x.fillStyle = '#000'; l.x.beginPath(); path(l.x); l.x.fill(); l.x.restore();
      }
    }
    // Marks the grid as bare and returns how much new ground was cleared
    function mark(x, y, rx, ry) {
      let n = 0;
      const c0 = Math.max(0, Math.floor((x - rx) / CELL)), c1 = Math.min(cols - 1, Math.floor((x + rx) / CELL));
      const r0 = Math.max(0, Math.floor((y - ry - GT) / CELL)), r1 = Math.min(rows - 1, Math.floor((y + ry - GT) / CELL));
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
        const cx = (c + .5) * CELL, cy = GT + (r + .5) * CELL;
        if (Math.abs(cx - x) <= rx && Math.abs(cy - y) <= ry && !grid[r * cols + c]) { grid[r * cols + c] = 1; n++; }
      }
      return n;
    }
    function clearRect(x, y, w, h) {
      erase(c => c.rect(x, y, w, h));
      mark(x + w / 2, y + h / 2, w / 2, h / 2);
    }
    function trail(x0, y0, x1, y1, r) {
      const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 4));
      for (let i = 1; i <= n; i++) {
        const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n;
        const ry = Math.max(4, r * .3);
        erase(c => c.ellipse(x, y - ry * .5, r * .75, ry, 0, 0, TAU));
        mark(x, y - ry * .5, r * .6, ry);
      }
      checkMessage();
    }
    function checkMessage() {
      if (revealed) return;
      let all = 0, bare = 0;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const x = (c + .5) * CELL, y = GT + (r + .5) * CELL;
        if (x > chip.x && x < chip.x + chip.w && y > chip.y && y < chip.y + chip.h) { all++; bare += grid[r * cols + c]; }
      }
      if (bare / all < .9) return;
      revealed = true;
      clearRect(chip.x - 8, chip.y - 8, chip.w + 16, chip.h + 16);
      for (const o of [...stacks, ...items]) if (o.y > chip.y - 6) o.toY = GT + 34;   // step off the message
      status.textContent = 'You uncovered the hidden message: ' + SETTINGS.message;
      celebrate(chip.x + chip.w / 2, chip.y);
    }

    /* ----- Background, and the circuit board under the snow ----- */
    function paintBackground() {
      bg = layer(W, top + H);
      const c = bg.x; c.translate(0, top);
      const sky = c.createLinearGradient(0, -top, 0, GT);
      const edge = top / (top + GT);          // where the text ends
      sky.addColorStop(0, '#0d211e'); sky.addColorStop(edge * .75, '#14332d');
      sky.addColorStop(edge, '#1d463e'); sky.addColorStop(edge + (1 - edge) * .55, '#6d7a60');
      sky.addColorStop(1, '#e0a263');
      c.fillStyle = sky; c.fillRect(0, -top, W, top + H);

      const hill = (base, amp, f, p, color) => {
        const at = x => base + Math.sin(x * f + p) * amp + Math.sin(x * f * 2.3 + p) * amp * .4;
        c.fillStyle = color; c.beginPath(); c.moveTo(0, H);
        for (let x = 0; x <= W + 10; x += 10) c.lineTo(x, at(x));
        c.lineTo(W + 10, H); c.fill(); return at;
      };
      hill(GT - 72, 20, .0062, 1, '#7f8f7d');
      const mid = hill(GT - 38, 13, .0085, 3, '#4f7268');
      const tree = (x, y, h, color, snowy) => {
        c.fillStyle = color;
        for (let i = 0; i < 3; i++) {
          const w = h * (.2 + i * .09), ty = y - h + i * h * .24;
          c.beginPath(); c.moveTo(x, ty); c.lineTo(x + w, ty + h * .42); c.lineTo(x - w, ty + h * .42); c.fill();
          if (snowy) {
            c.save(); c.fillStyle = 'rgba(240,240,232,.75)';
            c.beginPath(); c.moveTo(x, ty); c.lineTo(x + w * .45, ty + h * .19); c.lineTo(x, ty + h * .13); c.lineTo(x - w * .45, ty + h * .19); c.fill(); c.restore();
          }
        }
        c.fillRect(x - h * .03, y - h * .12, h * .06, h * .14);
      };
      const noise = i => { const n = Math.sin(i * 91.7) * 4375.5; return n - Math.floor(n); };
      for (let i = 0; i * 34 < W + 30; i++) { const x = i * 34 + noise(i) * 22; tree(x, mid(x) + 5, 22 + noise(i + 50) * 16, '#365e53', false); }
      const near = hill(GT - 12, 7, .01, 5, '#a9bcb4');
      for (let i = 0; i * 105 < W + 60; i++) {
        const x = i * 105 + noise(i + 9) * 70;
        tree(x, near(x) + 8, (52 + noise(i + 20) * 34) * S, '#17403a', true);
      }

      // Bare ground: a circuit board
      c.fillStyle = '#12332c'; c.beginPath(); c.moveTo(0, H);
      for (let x = 0; x <= W + 8; x += 8) c.lineTo(x, surface(x) + 4);
      c.lineTo(W + 8, H); c.fill();

      const cw = Math.min(W - 40, 600), chH = Math.round((H - GT) * .46);
      chip = { x: (W - cw) / 2, y: H - chH - 24, w: cw, h: chH };
      c.strokeStyle = 'rgba(200,121,43,.6)'; c.fillStyle = 'rgba(200,121,43,.75)'; c.lineWidth = 1.5;
      const pad = (x, y) => { c.beginPath(); c.arc(x, y, 2.6, 0, TAU); c.fill(); };
      for (let i = 0, x = chip.x + 16; x < chip.x + chip.w - 8; i++, x += 22) {
        const up = 10 + (i * 7) % 20, side = i % 2 ? 9 : -9;
        c.beginPath(); c.moveTo(x, chip.y); c.lineTo(x, chip.y - up); c.lineTo(x + side, chip.y - up - 9); c.stroke(); pad(x + side, chip.y - up - 9);
        c.beginPath(); c.moveTo(x, chip.y + chip.h); c.lineTo(x, H); c.stroke();
      }
      for (let i = 0; i < 5; i++) {
        const y = chip.y + 10 + i * (chip.h - 20) / 4;
        for (const [from, to, dir] of [[chip.x, 0, -1], [chip.x + chip.w, W, 1]]) {
          const bend = from + dir * (14 + i * 16);
          c.beginPath(); c.moveTo(from, y); c.lineTo(bend, y); c.lineTo(bend + dir * 10, y - 10); c.lineTo(to, y - 10); c.stroke();
        }
      }
      c.fillStyle = '#d9b27c';
      for (let x = chip.x + 12; x < chip.x + chip.w - 8; x += 22) { c.fillRect(x, chip.y - 5, 8, 6); c.fillRect(x, chip.y + chip.h - 1, 8, 6); }
      c.fillStyle = '#0a1614'; c.fillRect(chip.x, chip.y, chip.w, chip.h);
      c.strokeStyle = '#2f5149'; c.strokeRect(chip.x + 5, chip.y + 5, chip.w - 10, chip.h - 10);
      c.fillStyle = '#2f5149'; c.beginPath(); c.arc(chip.x + 15, chip.y + 15, 4, 0, TAU); c.fill();
      message(c, false);
    }
    function message(c, glow) {
      const face = '"JetBrains Mono", ui-monospace, monospace';
      let size = 26;
      c.save(); c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = `500 ${size}px ${face}`;
      size = Math.min(size, size * (chip.w - 36) / c.measureText(SETTINGS.message).width);
      c.font = `500 ${size}px ${face}`;
      c.fillStyle = glow ? '#ffd9a6' : '#f3e3d0';
      if (glow) { c.shadowColor = '#ff9d3c'; c.shadowBlur = (12 + Math.sin(clock * 3) * 7) * dpr; }
      c.fillText(SETTINGS.message, chip.x + chip.w / 2, chip.y + chip.h / 2);
      c.restore();
    }

    /* ----- Drawing ----- */
    function drawBall(c, x, y, r, rot) {
      const g = c.createRadialGradient(x - r * .35, y - r * .4, r * .1, x, y, r);
      g.addColorStop(0, '#ffffff'); g.addColorStop(.6, '#e9efec'); g.addColorStop(1, '#a5bcbe');
      c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
      c.fillStyle = 'rgba(120,150,155,.28)';
      for (let i = 0; i < 4; i++) {
        const a = rot + i * 1.7, d = r * (.3 + i * .13);
        c.beginPath(); c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, r * .06, 0, TAU); c.fill();
      }
    }
    function drawItem(c, type, R) {
      c.save(); c.lineJoin = c.lineCap = 'round';
      if (type === 'hat') {
        c.fillStyle = '#b5392f'; c.beginPath(); c.moveTo(-R * .82, -R * .1);
        c.quadraticCurveTo(-R * .5, -R * 1.25, R * .25, -R * 1.4);
        c.quadraticCurveTo(R * 1.05, -R * 1.35, R * 1.1, -R * .7);
        c.quadraticCurveTo(R * .75, -R * .95, R * .6, -R * .8);
        c.lineTo(R * .82, -R * .1); c.fill();
        c.fillStyle = '#fbf6ea';
        c.beginPath(); c.arc(R * 1.08, -R * .58, R * .22, 0, TAU); c.fill();
        c.beginPath(); c.roundRect(-R * .98, -R * .22, R * 1.96, R * .4, R * .2); c.fill();
      } else if (type === 'cap') {
        c.fillStyle = '#1a2422'; c.beginPath(); c.moveTo(-R * .68, -R * .35); c.lineTo(R * .68, -R * .35);
        c.lineTo(R * .68, R * .05); c.quadraticCurveTo(0, R * .25, -R * .68, R * .05); c.fill();
        c.fillStyle = '#2b3a37'; c.beginPath(); c.moveTo(0, -R * .85); c.lineTo(R * 1.2, -R * .45); c.lineTo(0, -R * .08); c.lineTo(-R * 1.2, -R * .45); c.fill();
        c.strokeStyle = '#e39a52'; c.lineWidth = R * .09; c.beginPath(); c.moveTo(0, -R * .47); c.lineTo(R * .92, -R * .4); c.lineTo(R * .92, R * .1); c.stroke();
        c.fillStyle = '#e39a52'; c.fillRect(R * .82, R * .05, R * .2, R * .3);
      } else if (type === 'scarf') {
        c.fillStyle = '#c8792b';
        c.beginPath(); c.roundRect(R * .25, 0, R * .42, R * 1.15, R * .08); c.fill();
        c.fillStyle = '#e39a52'; c.beginPath(); c.roundRect(-R * .92, -R * .2, R * 1.84, R * .44, R * .22); c.fill();
        c.fillStyle = '#1f5a4e';
        c.fillRect(R * .25, R * .45, R * .42, R * .13); c.fillRect(R * .25, R * .75, R * .42, R * .13);
        c.fillRect(-R * .5, -R * .2, R * .14, R * .44); c.fillRect(-R * .1, -R * .2, R * .14, R * .44);
      } else {
        c.strokeStyle = '#17302b'; c.lineWidth = Math.max(1.6, R * .11); c.fillStyle = 'rgba(165,220,203,.35)';
        for (const d of [-1, 1]) { c.beginPath(); c.arc(d * R * .4, 0, R * .3, 0, TAU); c.fill(); c.stroke(); }
        c.beginPath(); c.moveTo(-R * .1, 0); c.lineTo(R * .1, 0); c.moveTo(-R * .7, 0); c.lineTo(-R * .92, -R * .1); c.moveTo(R * .7, 0); c.lineTo(R * .92, -R * .1); c.stroke();
      }
      c.restore();
    }
    function drawShovel(c) {
      c.save(); c.lineCap = 'round'; c.strokeStyle = '#a8662a'; c.lineWidth = 5;
      c.beginPath(); c.moveTo(4, -8); c.lineTo(25, -40); c.moveTo(19, -45); c.lineTo(32, -37); c.stroke();
      c.fillStyle = '#e39a52'; c.beginPath(); c.moveTo(-14, -14); c.lineTo(16, -14); c.lineTo(13, 10); c.quadraticCurveTo(0, 17, -13, 10); c.fill();
      c.strokeStyle = '#6f431b'; c.lineWidth = 2; c.stroke(); c.restore();
    }
    function shadow(x, y, r) {
      ctx.fillStyle = 'rgba(28,62,66,.28)';
      ctx.beginPath(); ctx.ellipse(x + r * .15, y, r * .95, r * .24, 0, 0, TAU); ctx.fill();
    }
    function drawStack(s) {
      const cs = centres(s), n = cs.length;
      shadow(s.x, s.y, s.balls[0] * Math.max(.4, 1 - s.z / 300));
      const headAt = n > 1 && !s.headless ? n - 1 : -1;
      const armsAt = s.headless ? n - 1 : n - 2;
      cs.forEach((b, i) => {
        if (n > 1 && i === armsAt) {
          ctx.strokeStyle = '#5a3d25'; ctx.lineWidth = 3.2 * S; ctx.lineCap = 'round';
          for (const d of [-1, 1]) {
            const x = b.x + d * b.r * .85, y = b.y - b.r * .15, l = b.r * .95;
            ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + d * l, y - l * .6);
            ctx.moveTo(x + d * l * .65, y - l * .39); ctx.lineTo(x + d * l * .72, y - l * .8); ctx.stroke();
          }
        }
        drawBall(ctx, b.x, b.y, b.r, n > 1 ? .8 : s.rot);
        if (n > 1 && i === armsAt) {
          ctx.fillStyle = '#22302d';
          for (const k of [-.25, .15, .55]) { ctx.beginPath(); ctx.arc(b.x, b.y + b.r * k, b.r * .085, 0, TAU); ctx.fill(); }
        }
      });
      const h = cs[n - 1];
      if (s.wear.scarf) {
        const neck = headAt >= 0 ? h.y + h.r * .82 : h.y - h.r * .82, R = headAt >= 0 ? h.r : h.r * .8;
        ctx.save(); ctx.translate(h.x, neck); drawItem(ctx, 'scarf', R); ctx.restore();
      }
      if (headAt < 0) return;
      // The face turns towards the cursor
      const dx = look.x - h.x, dy = look.y - h.y, d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 120);
      const fx = dx / d * k * h.r * .26, fy = dy / d * k * h.r * .16;
      ctx.save(); ctx.translate(h.x + fx, h.y + fy);
      ctx.fillStyle = '#1b2624';
      for (const e of [-1, 1]) { ctx.beginPath(); ctx.arc(e * h.r * .34, -h.r * .2, h.r * .115, 0, TAU); ctx.fill(); }
      ctx.fillStyle = '#fff';
      for (const e of [-1, 1]) { ctx.beginPath(); ctx.arc(e * h.r * .34 + fx * .2, -h.r * .23 + fy * .2, h.r * .04, 0, TAU); ctx.fill(); }
      ctx.strokeStyle = '#1b2624'; ctx.lineWidth = h.r * .07; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, h.r * .12, h.r * .42, .35, Math.PI - .35); ctx.stroke();
      ctx.fillStyle = '#d9752a'; ctx.beginPath();
      ctx.moveTo(0, -h.r * .06); ctx.lineTo(fx * 1.7 + (dx < 0 ? -1 : 1) * h.r * .3, h.r * .1 + fy); ctx.lineTo(0, h.r * .17); ctx.fill();
      if (s.wear.glasses) { ctx.translate(0, -h.r * .2); drawItem(ctx, 'glasses', h.r * .92); }
      ctx.restore();
      if (s.wear.head) { ctx.save(); ctx.translate(h.x, h.y - h.r * .68); drawItem(ctx, s.wear.head, h.r * .95); ctx.restore(); }
    }
    function drawPile(p) {
      const w = p.r * 1.5, h = p.r * .85;
      shadow(p.x, p.y, w);
      const g = ctx.createLinearGradient(0, p.y - h, 0, p.y);
      g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#b7cbcb');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(p.x - w, p.y);
      ctx.quadraticCurveTo(p.x - w * .8, p.y - h * .6, p.x - w * .4, p.y - h * .7);
      ctx.quadraticCurveTo(p.x - w * .1, p.y - h * 1.2, p.x + w * .25, p.y - h * .85);
      ctx.quadraticCurveTo(p.x + w * .8, p.y - h * .7, p.x + w, p.y);
      ctx.quadraticCurveTo(p.x, p.y + h * .16, p.x - w, p.y); ctx.fill();
    }
    function draw() {
      if (!bg) return;
      const c = ctx;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.drawImage(bg.c, 0, 0, W, top + H);
      c.translate(0, top);
      c.fillStyle = '#f6f3ec';
      for (const f of flakes) {
        c.globalAlpha = f.y < 0 ? .38 : .8;
        c.beginPath(); c.arc(f.x + Math.sin(clock + f.p) * 8, f.y, f.r, 0, TAU); c.fill();
      }
      c.globalAlpha = 1;
      if (party > 0) {   // the sidebar's clock waveform, across the sky
        c.save(); c.globalAlpha = Math.min(1, party); c.strokeStyle = '#ffc27a'; c.lineWidth = 2.5;
        c.beginPath();
        const y = 30, a = 22, off = clock * 160 % 80;
        for (let x = -80 - off; x < W + 80; x += 80) { c.lineTo(x, y + a); c.lineTo(x, y); c.lineTo(x + 40, y); c.lineTo(x + 40, y + a); }
        c.stroke(); c.restore();
      }
      if (revealed) message(c, true);
      c.drawImage(thick.c, 0, 4, W, H);
      c.drawImage(snow.c, 0, 0, W, H);

      const all = [...piles.map(o => [o, drawPile]), ...stacks.map(o => [o, drawStack]),
        ...items.map(o => [o, i => {
          const R = 22 * S, lift = { hat: .1, cap: .2, scarf: .5, glasses: .35 }[i.type] * R;
          shadow(i.x, i.y, R * .8); c.save(); c.translate(i.x, i.y - i.z - lift); drawItem(c, i.type, R); c.restore();
        }])];
      all.sort((a, b) => a[0].y - b[0].y).forEach(([o, f]) => f(o));

      if (land) {
        c.save(); c.setLineDash([6, 5]); c.strokeStyle = '#c8792b'; c.lineWidth = 2.5;
        c.beginPath(); c.arc(land.x, land.y, land.r, 0, TAU); c.stroke(); c.restore();
      }
      for (const f of flying) drawBall(c, f.x, f.y, f.r, clock * 9);
      for (const b of bits) {
        c.globalAlpha = clamp(b.life * 1.6, 0, 1);
        if (b.text) { c.fillStyle = '#ffc27a'; c.font = '500 15px "JetBrains Mono", monospace'; c.fillText(b.text, b.x, b.y); }
        else { c.fillStyle = '#fff'; c.beginPath(); c.arc(b.x, b.y, b.r, 0, TAU); c.fill(); }
      }
      c.globalAlpha = 1;
      if (shovel && shovelAt) { c.save(); c.translate(shovelAt.x, shovelAt.y); c.scale(S * 1.35, S * 1.35); drawShovel(c); c.restore(); }
    }

    /* ----- Movement ----- */
    function step(dt) {
      clock += dt; party = Math.max(0, party - dt);
      for (const f of flakes) { f.y += f.v * dt; if (f.y > GT + 30) { f.y = -top - 5; f.x = rand(0, W); } }
      for (const o of [...stacks, ...items]) {
        if (o.wobble) o.wobble = Math.max(0, o.wobble - dt * 1.6);
        if (drag && drag.o === o) { delete o.toY; continue; }
        if (o.toY) { o.y += (o.toY - o.y) * Math.min(1, dt * 4); if (Math.abs(o.toY - o.y) < 1) delete o.toY; }
        if (o.z > 0 || o.vz) {
          o.vz -= G * dt; o.z += o.vz * dt;
          if (o.z <= 0) { o.z = 0; o.vz = o.vz < -260 ? -o.vz * .28 : 0; }
        }
        if (o.vx) {
          const x0 = o.x, m = (o.balls ? o.balls[0] : 20) + 2;
          o.x += o.vx * dt;
          if (o.x < m || o.x > W - m) { o.x = clamp(o.x, m, W - m); o.vx *= -.3; }
          if (o.balls) { o.rot += (o.x - x0) / o.balls[0]; if (!o.z) trail(x0, o.y, o.x, o.y, o.balls[0]); }
          if (!o.z) o.vx *= Math.exp(-3 * dt);
          if (Math.abs(o.vx) < 8) o.vx = 0;
        }
      }
      for (const p of piles) if (!(drag && drag.pile === p)) p.y += (GT + 20 - p.y) * Math.min(1, dt * 5);
      for (let i = flying.length - 1; i >= 0; i--) {
        const f = flying[i];
        f.vy += G * dt; f.x += f.vx * dt; f.y += f.vy * dt;
        if (hit(f)) { flying.splice(i, 1); continue; }
        if (f.x < f.r || f.x > W - f.r) { f.x = clamp(f.x, f.r, W - f.r); f.vx *= -.3; }
        if (f.vy > 0 && f.y >= f.ground - f.r) {
          flying.splice(i, 1);
          const s = makeStack(f.x, f.ground, [f.r]); s.vx = f.vx * .25; addStack(s); puff(f.x, f.ground, 6);
        }
      }
      for (const b of bits) { b.life -= dt; b.vy += (b.text ? 60 : 700) * dt; b.x += b.vx * dt; b.y += b.vy * dt; }
      bits = bits.filter(b => b.life > 0);
    }
    function puff(x, y, n) {
      for (let i = 0; i < n; i++) bits.push({ x, y, r: rand(1.5, 4.5), vx: rand(-150, 150), vy: rand(-210, 30), life: rand(.3, .7) });
    }
    function hit(f) {
      for (const s of stacks) {
        if (s.balls.length < 2) continue;
        const cs = centres(s);
        for (let i = cs.length - 1; i >= 0; i--) {
          const b = cs[i];
          if (f.aim === s && i < cs.length - 1 && f.vy < 0) continue;   // still rising towards the head
          if (Math.hypot(b.x - f.x, b.y - f.y) > b.r + f.r * .7) continue;
          puff(f.x, f.y, 16); s.wobble = .6;
          if (i === cs.length - 1 && !s.headless) knock(s, b, Math.sign(f.vx) || 1);
          return true;
        }
      }
      return false;
    }
    function knock(s, head, dir) {
      const drop = (type, k) => items.push(Object.assign(makeItem(type, s.x, clamp(s.y + 10, minY(), maxY())), { z: s.y - head.y, vz: 220, vx: dir * k }));
      if (s.wear.head || s.wear.glasses) {
        if (s.wear.head) drop(s.wear.head, 190);
        if (s.wear.glasses) drop('glasses', 120);
        delete s.wear.head; delete s.wear.glasses;
      } else {
        const r = s.balls.pop();
        const loose = makeStack(s.x, clamp(s.y + 6, minY(), maxY()), [r]);
        Object.assign(loose, { z: s.y - head.y - r, vz: 200, vx: dir * 210 });
        stacks.push(loose);
        s.headless = s.balls.length > 1;
        if (!s.headless && s.wear.scarf) { delete s.wear.scarf; drop('scarf', 60); }
      }
      while (items.length > 10) items.shift();
    }
    function addStack(s) {
      stacks.push(s);
      const loose = stacks.filter(o => o.balls.length === 1 && o !== s);
      if (loose.length > 7) stacks.splice(stacks.indexOf(loose[0]), 1);
    }
    function celebrate(x, y) {
      party = 3.2;
      for (let i = 0; i < 34; i++) bits.push({ text: i % 2 ? '1' : '0', x: x + rand(-60, 60), y: y + rand(-10, 10), vx: rand(-130, 130), vy: rand(-190, -50), life: rand(1, 2.4) });
      document.documentElement.classList.add('winter-party');
      clearTimeout(partyTimer);
      partyTimer = setTimeout(() => document.documentElement.classList.remove('winter-party'), 3200);
    }

    /* ----- Clothes ----- */
    const slot = t => (t === 'hat' || t === 'cap' ? 'head' : t);
    const wears = (s, t) => (slot(t) === 'head' ? s.wear.head === t : !!s.wear[t]);
    function dress(s, t) {
      if (slot(t) === 'head') s.wear.head = t; else s.wear[t] = true;
      s.wobble = .25;
    }
    const people = () => stacks.filter(s => s.balls.length > 1 && !s.headless);
    function clickItem(t) {
      const all = people();
      const s = all.find(p => !wears(p, t) && !(slot(t) === 'head' && p.wear.head)) || all.find(p => !wears(p, t));
      if (s) {
        dress(s, t);
        const i = items.findIndex(o => o.type === t);
        if (i >= 0) items.splice(i, 1);   // use the one lying on the snow
      } else if (all.length) all.forEach(p => delete p.wear[slot(t)]);
      else status.textContent = 'Build a snowman first, then dress it up.';
    }
    function dropItem(o, x, y) {
      const s = people().find(p => centres(p).some(b => Math.hypot(b.x - x, b.y - y) < b.r + 22));
      if (s) { items.splice(items.indexOf(o), 1); dress(s, o.type); }
    }

    /* ----- Pointer input ----- */
    const guard = f => e => { try { f(e); } catch (err) { fail(err); } };
    const on = (t, n, f, o) => t.addEventListener(n, guard(f), { signal: ac.signal, ...o });
    const at = e => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top - top }; };

    function pick(p, slack) {
      for (const i of [...items].reverse()) if (Math.hypot(i.x - p.x, i.y - 12 * S - p.y) < 22 * S + slack) return { kind: 'item', o: i };
      for (const s of [...stacks].sort((a, b) => b.y - a.y)) {
        if (s.wear.head && s.balls.length > 1) {
          const h = headOf(s);
          if (Math.hypot(h.x - p.x, h.y - h.r * 1.25 - p.y) < h.r * .6) return { kind: 'worn', s };
        }
        if (centres(s).some(b => Math.hypot(b.x - p.x, b.y - p.y) < b.r + slack)) return { kind: 'stack', o: s };
      }
      return p.y > GT ? { kind: 'new' } : null;
    }
    function hold(o, x, y, low) {   // puts something at the pointer, lifted if above the snow
      const m = o.balls ? o.balls[0] + 2 : 20;
      o.x = clamp(x, m, W - m);
      const base = y + low;
      o.y = clamp(base, minY(), maxY());
      o.z = Math.max(0, Math.min(o.y - base, o.y - low - 10));
    }
    function findLanding(b) {
      const r = b.balls[0], y = b.y - b.z - r;
      let best = null, bestD = 1e9;
      for (const s of stacks) {
        if (s === b || s.balls.length > 2 || s.z) continue;
        const t = headOf(s);
        // Two loose balls: the larger size always ends up at the bottom
        const base = s.balls.length === 1 ? Math.max(r, t.r) : t.r;
        const size = clamp(Math.min(r, t.r), base * .55, base * .82), ly = t.y + t.r - base - (base + size) * .82;
        const d = Math.abs(b.x - s.x);
        if (d < Math.max(30 * S, (r + t.r) * .75) && y > ly - 60 && y < s.y + 34 && d < bestD) { bestD = d; best = { s, x: t.x, y: ly, r: size, base }; }
      }
      return best;
    }

    function start(d, e) {
      if (drag) return;
      drag = Object.assign(d, { id: e.pointerId, x0: e.clientX, y0: e.clientY, moved: false, path: [] });
    }
    if (!still) {
      on(stage, 'mousedown', e => e.preventDefault());
      on(stage, 'pointerdown', e => {
        if (e.button || drag) return;
        const p = at(e), slack = e.pointerType === 'touch' ? 12 : 4;
        shovelAt = p;
        const d = shovel ? { kind: 'sweep' } : pick(p, slack);
        if (d) { d.from = p; start(d, e); }
      });
      on(bar, 'pointerdown', e => {
        const b = e.target.closest('.winter-item');
        if (b && !e.button) start({ kind: 'tool', type: b.dataset.act, from: at(e) }, e);
      });
      let swallow = false;
      on(bar, 'click', e => {
        const b = e.target.closest('button');
        if (!b || (swallow && e.detail)) { swallow = false; return; }
        const act = b.dataset.act;
        if (act === 'shovel') setShovel(!shovel);
        else if (act === 'fresh') fresh();
        else if (CLOTHES[act]) clickItem(act);
      });
      on(window, 'pointermove', e => {
        const p = at(e);
        look = p;
        if (shovel) shovelAt = p.y > 0 && p.y < H ? p : null;
        if (!drag || e.pointerId !== drag.id) return;
        if (!drag.moved) {
          if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 6) return;
          drag.moved = true; begunDrag(p);
        }
        moveDrag(p);
      });
      on(window, 'pointerup', e => {
        if (!drag || e.pointerId !== drag.id) return;
        swallow = drag.kind === 'item' && drag.fromBar;
        if (swallow) setTimeout(() => { swallow = false; }, 0);
        endDrag(at(e), false);
      });
      on(window, 'pointercancel', e => { if (drag && e.pointerId === drag.id) endDrag(null, true); });
    }
    on(bar, 'click', e => { if (e.target.closest('[data-act="off"]')) turnOff(); });

    function begunDrag(p) {
      const d = drag;
      stage.classList.add('is-dragging');
      if (d.kind === 'new') { d.kind = 'stack'; d.o = makeStack(d.from.x, clamp(d.from.y, minY(), maxY()), [9 * S]); addStack(d.o); }
      if (d.kind === 'worn') { d.o = makeItem(d.s.wear.head, p.x, minY()); delete d.s.wear.head; items.push(d.o); d.kind = 'item'; }
      if (d.kind === 'tool') { d.o = makeItem(d.type, p.x, maxY()); items.push(d.o); d.kind = 'item'; d.fromBar = true; }
      if (d.kind === 'stack') {
        d.o.vx = d.o.vz = 0;
        d.dx = d.o.x - d.from.x;
        d.dy = d.o.y - d.o.z - d.from.y;      // keeps the grip where it was picked up
      }
      d.prev = d.from;
    }
    function moveDrag(p) {
      const d = drag, now = performance.now();
      d.path.push({ x: p.x, y: p.y, t: now });
      while (d.path.length > 2 && now - d.path[0].t > 90) d.path.shift();
      if (d.kind === 'sweep') sweep(d, p);
      else if (d.kind === 'item') hold(d.o, p.x, p.y, 10);
      else {
        const o = d.o, x = o.x, y = o.y, wasDown = o.z < 3;
        hold(o, p.x + d.dx, p.y, d.dy);
        const dist = Math.hypot(o.x - x, o.y - y);
        o.rot += (o.x - x) / o.balls[0];
        if (o.z < 3 && wasDown && dist) {
          if (o.balls.length === 1) { const grow = Math.min(maxR(), o.balls[0] + dist * .07 * S); d.dy += grow - o.balls[0]; o.balls[0] = grow; }
          trail(x, y, o.x, o.y, o.balls[0]);
        }
        land = o.balls.length === 1 ? findLanding(o) : null;
      }
      d.prev = p;
    }
    function sweep(d, p) {
      const a = d.prev, dist = Math.hypot(p.x - a.x, p.y - a.y), n = Math.max(1, Math.ceil(dist / 5));
      const rx = 22 * S, ry = 24 * S;
      let got = 0;
      for (let i = 1; i <= n; i++) {
        const x = a.x + (p.x - a.x) * i / n, y = a.y + (p.y - a.y) * i / n;
        if (y < GT - 10) continue;
        erase(c => c.roundRect(x - rx, y - ry, rx * 2, ry * 2, 9));
        got += mark(x, y, rx, ry);
      }
      if (got && !d.pile) { d.pile = { x: p.x, y: p.y, r: 6, n: 0 }; piles.push(d.pile); while (piles.length > 6) piles.shift(); }
      if (d.pile) {
        d.pile.n += got; d.pile.r = Math.min(34 * S, 6 + Math.sqrt(d.pile.n) * 1.7);
        if (Math.abs(p.x - a.x) > .5) d.dir = Math.sign(p.x - a.x);
        d.pile.x = clamp(p.x + (d.dir || 1) * (rx + d.pile.r * .8), 20, W - 20);
        d.pile.y = clamp(p.y + ry * .7, minY(), maxY());
      }
      checkMessage();
    }
    function endDrag(p, cancelled) {
      const d = drag, target = land;
      drag = null; land = null; stage.classList.remove('is-dragging');
      if (!d.moved) return;
      if (d.kind === 'item') {
        if (!cancelled) {
          if (p.y > H + 4) items.splice(items.indexOf(d.o), 1);   // dropped back on the toolbar
          else dropItem(d.o, p.x, p.y);
        }
        return;
      }
      if (d.kind !== 'stack' || cancelled) return;
      const o = d.o, a = d.path[0], b = d.path[d.path.length - 1];
      const idle = performance.now() - b.t > 90;
      const t = Math.max(.012, (b.t - a.t) / 1000);
      const vx = idle ? 0 : (b.x - a.x) / t, vy = idle ? 0 : (b.y - a.y) / t, speed = Math.hypot(vx, vy);
      if (o.balls.length === 1 && o.balls[0] <= 24 * S && speed > 550) return toss(o, vx, vy, speed);
      if (target) {
        stacks.splice(stacks.indexOf(o), 1);
        const s = target.s; s.balls[s.balls.length - 1] = target.base; s.balls.push(target.r); s.headless = false; s.wobble = .4; s.vx = 0;
        puff(target.x, target.y + target.r, 10);
        if (s.balls.length === 3) { status.textContent = 'You built a snowman!'; celebrate(target.x, target.y); }
        return;
      }
      if (o.balls.length === 1 && !o.z) o.vx = clamp(vx * .5, -420, 420);
    }
    function toss(o, vx, vy, speed) {
      stacks.splice(stacks.indexOf(o), 1);
      const r = o.balls[0], f = { x: o.x, y: o.y - o.z - r, r, ground: o.y, vx: clamp(vx, -1100, 1100), vy: clamp(Math.min(vy, -Math.abs(vx) * .3), -720, 0) };
      // A little help with the aim, so sideways flicks work on phones
      let near = 1e9;
      for (const s of people()) {
        const h = headOf(s), dx = h.x - f.x, dy = h.y - f.y;
        let turn = Math.abs(Math.atan2(dy, dx) - Math.atan2(vy, vx)); turn = Math.min(turn, TAU - turn);
        const far = Math.hypot(dx, dy), sideways = Math.abs(vx) > Math.abs(vy) && vx * dx > 0;
        if ((turn < .9 || sideways) && far < near) {
          near = far;
          const t = clamp(far / speed, .22, .6);
          f.vx = dx / t; f.vy = dy / t - G * t / 2; f.aim = s;
        }
      }
      flying.push(f);
    }
    function setShovel(v) {
      shovel = v; shovelAt = null;
      shovelBtn.setAttribute('aria-pressed', String(v));
      stage.classList.toggle('is-shovel', v);
    }
    function fresh() {   // new snow; snowmen stay where they are
      revealed = false; piles = []; status.textContent = 'Fresh snow has covered the ground.';
      coverGround();
      const loose = stacks.filter(s => s.balls.length === 1).length;
      if (loose < 2) addStack(makeStack(W * .14, GT + 44, [17 * S]));
      if (loose < 1) addStack(makeStack(W * .34, GT + 34, [19 * S]));
    }

    /* ----- Run only when visible ----- */
    const active = () => !still && onScreen && !document.hidden && !ac.signal.aborted;
    function frame(t) {
      raf = 0;
      if (!active()) return;
      try { step(Math.min(.034, (t - last) / 1000 || 0)); last = t; draw(); } catch (e) { return fail(e); }
      raf = requestAnimationFrame(frame);
    }
    function wake() { if (active() && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }

    const io = new IntersectionObserver(es => { onScreen = es[es.length - 1].isIntersecting; wake(); });
    const ro = new ResizeObserver(() => { try { layout(); } catch (e) { fail(e); } });
    const destroy = () => {
      ac.abort(); cancelAnimationFrame(raf); clearTimeout(partyTimer); io.disconnect(); ro.disconnect(); clean();
    };
    try {
      layout(); look = { x: W * .4, y: 40 }; draw();
      io.observe(canvas); ro.observe(section); ro.observe(document.documentElement);
      on(document, 'visibilitychange', wake);
      on(window, 'resize', layout);
      if (document.fonts) document.fonts.ready.then(() => { if (!ac.signal.aborted) { paintBackground(); draw(); } }).catch(() => {});
    } catch (e) { destroy(); throw e; }

    if (forced === 'on') {   // lets the scene be checked while testing
      window.winterTest = () => ({ W, H, S, GT, top, chip, stacks, items, piles, flying, revealed, party, land, running: !!raf, shovel, clock });
    }
    wake();
    return destroy;
  }
})();
