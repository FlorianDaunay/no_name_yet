/* Périhélie — rendu Canvas 2D (aucune image externe : tout est procédural). */
(function (root) {
  'use strict';
  const P = root.PERI.Physics;
  const TAU = Math.PI * 2;
  const R = {};

  let insets = { l: 0, r: 0, t: 0, b: 0 };
  let cv, ctx, dpr = 1, cw = 0, ch = 0, scale = 1, ox = 0, oy = 0;
  let bg = null;           // canvas d'arrière-plan pré-rendu
  let hue = 200;
  let level = null;
  let sprites = [];        // sprites des corps
  let belts = [];          // rochers des ceintures
  let stars = [];          // étoiles scintillantes (dessinées en direct)
  const glowCache = new Map();
  const particles = [];
  let shake = 0, flash = 0, flashColor = '255,255,255';
  const wallFlash = [];

  // ---------- utilitaires ----------
  function mulberry(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  R.rng = mulberry;
  const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;

  function glow(color) { // color "r,g,b"
    let g = glowCache.get(color);
    if (g) return g;
    g = document.createElement('canvas');
    g.width = g.height = 128;
    const c = g.getContext('2d');
    const gr = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, `rgba(${color},1)`);
    gr.addColorStop(0.18, `rgba(${color},0.55)`);
    gr.addColorStop(0.45, `rgba(${color},0.15)`);
    gr.addColorStop(1, `rgba(${color},0)`);
    c.fillStyle = gr; c.fillRect(0, 0, 128, 128);
    glowCache.set(color, g);
    return g;
  }
  function drawGlow(x, y, r, color, alpha = 1) {
    ctx.globalAlpha = alpha;
    ctx.drawImage(glow(color), x - r, y - r, r * 2, r * 2);
    ctx.globalAlpha = 1;
  }

  // ---------- init / taille ----------
  R.init = function (canvas) {
    cv = canvas; ctx = cv.getContext('2d');
    R.resize();
  };
  R.resize = function () {
    dpr = Math.min(root.devicePixelRatio || 1, 2);
    cw = cv.clientWidth; ch = cv.clientHeight;
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
    const aw = cw - insets.l - insets.r, ah = ch - insets.t - insets.b;
    scale = Math.min(aw / P.W, ah / P.H);
    ox = insets.l + (aw - P.W * scale) / 2; oy = insets.t + (ah - P.H * scale) / 2;
    buildBackground();
  };
  R.setInsets = function (l, r, t, b) {
    const n = { l: l || 0, r: r || 0, t: t || 0, b: b || 0 };
    if (n.l === insets.l && n.r === insets.r && n.t === insets.t && n.b === insets.b) return;
    insets = n; R.resize();
  };
  R.toWorld = function (clientX, clientY) {
    const r = cv.getBoundingClientRect();
    return [(clientX - r.left - ox) / scale, (clientY - r.top - oy) / scale];
  };
  R.screenScale = () => scale;
  R.worldRect = () => ({ x: ox, y: oy, w: P.W * scale, h: P.H * scale });

  function buildBackground() {
    if (!cv) return;
    bg = document.createElement('canvas');
    bg.width = cv.width; bg.height = cv.height;
    const c = bg.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    // fond profond
    const g = c.createLinearGradient(0, 0, 0, ch);
    g.addColorStop(0, hsl(hue + 20, 45, 5));
    g.addColorStop(1, hsl(hue - 20, 50, 3));
    c.fillStyle = g; c.fillRect(0, 0, cw, ch);
    const rnd = mulberry(hue * 7919 + 13);
    // nébuleuses
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 9; i++) {
      const x = rnd() * cw, y = rnd() * ch, r = (0.25 + rnd() * 0.5) * Math.max(cw, ch);
      const h = hue + (rnd() - 0.5) * 80;
      const ng = c.createRadialGradient(x, y, 0, x, y, r);
      ng.addColorStop(0, hsl(h, 70, 40, 0.07 + rnd() * 0.05));
      ng.addColorStop(0.5, hsl(h + 20, 70, 25, 0.03));
      ng.addColorStop(1, hsl(h, 70, 20, 0));
      c.fillStyle = ng; c.fillRect(0, 0, cw, ch);
    }
    // poussière d'étoiles
    const n = Math.floor(cw * ch / 900);
    for (let i = 0; i < n; i++) {
      const x = rnd() * cw, y = rnd() * ch;
      const b = rnd();
      c.fillStyle = `rgba(${200 + rnd() * 55 | 0},${200 + rnd() * 55 | 0},255,${0.15 + b * b * 0.6})`;
      const s = b > 0.97 ? 1.6 : b > 0.85 ? 1.1 : 0.7;
      c.fillRect(x, y, s, s);
    }
    c.globalCompositeOperation = 'source-over';
    // étoiles scintillantes (dessinées en direct)
    stars = [];
    for (let i = 0; i < 70; i++) stars.push({ x: rnd() * cw, y: rnd() * ch, p: rnd() * TAU, s: 0.6 + rnd() * 1.6, f: 0.5 + rnd() * 2 });
  }

  // ---------- préparation d'un niveau ----------
  const PALETTES = {
    rock: { base: [28, 25, 45], dark: [20, 30, 25], spots: 'crater' },
    ice: { base: [190, 55, 82], dark: [200, 50, 55], spots: 'streak' },
    gas: { base: [30, 70, 62], dark: [15, 60, 40], spots: 'band' },
    lava: { base: [10, 40, 18], dark: [0, 30, 8], spots: 'crack' },
    ocean: { base: [210, 70, 45], dark: [220, 70, 25], spots: 'land' },
    moon: { base: [230, 8, 62], dark: [230, 10, 35], spots: 'crater' },
    sun: { base: [42, 100, 62], dark: [25, 100, 50], spots: 'sun' },
  };

  function planetSprite(b, seed) {
    const SS = 2; // sur-échantillonnage
    const pad = 4;
    const size = Math.ceil((b.r + pad) * 2 * SS);
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const x = c.getContext('2d');
    const r = b.r * SS, cx = size / 2, cy = size / 2;
    const rnd = mulberry(seed);
    const pal = PALETTES[b.style] || PALETTES.rock;
    const [h, s, l] = pal.base;
    x.save();
    x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.clip();
    // base
    const g = x.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
    g.addColorStop(0, hsl(h, s, Math.min(l + 15, 95)));
    g.addColorStop(1, hsl(pal.dark[0], pal.dark[1], pal.dark[2]));
    x.fillStyle = g; x.fillRect(0, 0, size, size);
    // détails
    if (pal.spots === 'band') {
      const tilt = (rnd() - 0.5) * 0.5;
      x.translate(cx, cy); x.rotate(tilt); x.translate(-cx, -cy);
      for (let i = 0; i < 14; i++) {
        const y = cy - r + rnd() * 2 * r, hh = r * (0.04 + rnd() * 0.18);
        x.fillStyle = hsl(h + (rnd() - 0.5) * 30, s, l + (rnd() - 0.5) * 30, 0.35);
        x.fillRect(cx - r, y, 2 * r, hh);
      }
      if (rnd() < 0.6) { // tempête
        x.fillStyle = hsl(h - 15, s, l - 15, 0.6);
        x.beginPath(); x.ellipse(cx + (rnd() - 0.5) * r, cy + (rnd() - 0.2) * r * 0.6, r * 0.18, r * 0.09, 0, 0, TAU); x.fill();
      }
    } else if (pal.spots === 'crater') {
      for (let i = 0; i < 18; i++) {
        const a = rnd() * TAU, d = Math.sqrt(rnd()) * r, cr = r * (0.04 + rnd() * 0.16);
        const px = cx + Math.cos(a) * d, py = cy + Math.sin(a) * d;
        x.fillStyle = hsl(h, s, l - 18, 0.5);
        x.beginPath(); x.arc(px, py, cr, 0, TAU); x.fill();
        x.strokeStyle = hsl(h, s, l + 15, 0.35); x.lineWidth = cr * 0.25;
        x.beginPath(); x.arc(px - cr * 0.1, py - cr * 0.1, cr, Math.PI * 0.9, Math.PI * 1.7); x.stroke();
      }
    } else if (pal.spots === 'streak') {
      for (let i = 0; i < 12; i++) {
        x.strokeStyle = hsl(195, 60, 95, 0.25 + rnd() * 0.3); x.lineWidth = r * (0.02 + rnd() * 0.06);
        x.beginPath();
        const y = cy + (rnd() - 0.5) * 2 * r;
        x.moveTo(cx - r, y); x.bezierCurveTo(cx - r / 3, y + (rnd() - 0.5) * r, cx + r / 3, y + (rnd() - 0.5) * r, cx + r, y + (rnd() - 0.5) * r * 0.5);
        x.stroke();
      }
    } else if (pal.spots === 'crack') {
      x.strokeStyle = 'rgba(255,120,30,0.9)'; x.lineCap = 'round';
      for (let i = 0; i < 9; i++) {
        let px = cx + (rnd() - 0.5) * 2 * r, py = cy + (rnd() - 0.5) * 2 * r;
        x.lineWidth = r * (0.02 + rnd() * 0.05);
        x.beginPath(); x.moveTo(px, py);
        for (let k = 0; k < 6; k++) { px += (rnd() - 0.5) * r * 0.5; py += (rnd() - 0.5) * r * 0.5; x.lineTo(px, py); }
        x.stroke();
      }
      x.globalCompositeOperation = 'lighter';
      const lg = x.createRadialGradient(cx, cy, 0, cx, cy, r);
      lg.addColorStop(0, 'rgba(255,90,0,0.25)'); lg.addColorStop(1, 'rgba(255,60,0,0)');
      x.fillStyle = lg; x.fillRect(0, 0, size, size);
      x.globalCompositeOperation = 'source-over';
    } else if (pal.spots === 'land') {
      for (let i = 0; i < 7; i++) {
        x.fillStyle = hsl(100 + rnd() * 40, 45, 35 + rnd() * 10, 0.85);
        x.beginPath();
        const px = cx + (rnd() - 0.5) * 1.6 * r, py = cy + (rnd() - 0.5) * 1.6 * r, cr = r * (0.15 + rnd() * 0.3);
        for (let k = 0; k <= 10; k++) {
          const a = k / 10 * TAU, rr = cr * (0.6 + rnd() * 0.6);
          k ? x.lineTo(px + Math.cos(a) * rr, py + Math.sin(a) * rr) : x.moveTo(px + Math.cos(a) * rr, py + Math.sin(a) * rr);
        }
        x.fill();
      }
      for (let i = 0; i < 8; i++) { // nuages
        x.fillStyle = 'rgba(255,255,255,0.35)';
        x.beginPath(); x.ellipse(cx + (rnd() - 0.5) * 2 * r, cy + (rnd() - 0.5) * 2 * r, r * (0.1 + rnd() * 0.3), r * 0.05, (rnd() - 0.5) * 0.4, 0, TAU); x.fill();
      }
    } else if (pal.spots === 'sun') {
      for (let i = 0; i < 60; i++) {
        const a = rnd() * TAU, d = Math.sqrt(rnd()) * r;
        x.fillStyle = `rgba(255,${200 + rnd() * 55 | 0},${120 + rnd() * 100 | 0},0.25)`;
        x.beginPath(); x.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, r * (0.03 + rnd() * 0.08), 0, TAU); x.fill();
      }
    }
    // ombre (terminateur)
    if (b.style !== 'sun') {
      const sh = x.createRadialGradient(cx - r * 0.45, cy - r * 0.45, r * 0.2, cx - r * 0.2, cy - r * 0.2, r * 1.5);
      sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(0.55, 'rgba(0,0,0,0.1)'); sh.addColorStop(1, 'rgba(0,0,10,0.85)');
      x.fillStyle = sh; x.fillRect(0, 0, size, size);
    }
    x.restore();
    // liseré d'atmosphère
    x.strokeStyle = b.style === 'sun' ? 'rgba(255,240,200,0.9)' : hsl(h, Math.min(s + 20, 100), Math.min(l + 25, 90), 0.5);
    x.lineWidth = 1.5 * SS;
    x.beginPath(); x.arc(cx, cy, r - 0.5, Math.PI * 0.9, Math.PI * 1.9); x.stroke();
    return { c, size: size / SS, ring: b.style === 'gas' && rnd() < 0.75, ringTilt: 0.25 + rnd() * 0.25, ringAng: (rnd() - 0.5) * 0.8 };
  }

  function beltRocks(w, seed) {
    const rnd = mulberry(seed);
    const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
    const rocks = [];
    for (let u = -L / 2; u <= L / 2; u += 6 + rnd() * 5) {
      const n = 6 + (rnd() * 4 | 0), rr = 3.5 + rnd() * 5.5;
      const pts = [];
      for (let k = 0; k < n; k++) pts.push(rr * (0.7 + rnd() * 0.45));
      rocks.push({ u, v: (rnd() - 0.5) * 10, r: rr, pts, rot: rnd() * TAU, spin: (rnd() - 0.5) * 1.5, l: 25 + rnd() * 25 });
    }
    return { L, rocks };
  }

  R.setLevel = function (lv, h) {
    level = lv;
    if (h != null && h !== hue) { hue = h; buildBackground(); }
    sprites = lv.bodies.map((b, i) => (b.type === 'planet' || !b.type) ? planetSprite(b, 1000 + i * 7 + Math.round(b.r * 13 + b.m)) : null);
    belts = lv.walls.map((w, i) => w.bounce ? null : beltRocks(w, 77 + i * 31));
    wallFlash.length = 0;
    particles.length = 0;
  };
  R.setHue = function (h) { if (h !== hue) { hue = h; buildBackground(); } };

  // ---------- particules / effets ----------
  R.burst = function (x, y, color, n, speed, life = 1, size = 2.5) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, v = speed * (0.2 + Math.random() * 0.8);
      particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: life * (0.5 + Math.random() * 0.5), max: life, color, size: size * (0.5 + Math.random()) });
    }
  };
  R.emit = function (x, y, vx, vy, color, life = 0.5, size = 2) {
    particles.push({ x, y, vx, vy, life, max: life, color, size });
  };
  R.shake = function (amt) { shake = Math.max(shake, amt); };
  R.flash = function (amt, color = '255,255,255') { flash = Math.max(flash, amt); flashColor = color; };
  R.wallHit = function (i) { wallFlash[i] = 1; };
  R.update = function (dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles[i] = particles[particles.length - 1]; particles.pop(); continue; }
      p.vx *= (1 - 1.5 * dt); p.vy *= (1 - 1.5 * dt);
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
    shake *= Math.pow(0.002, dt);
    flash *= Math.pow(0.02, dt);
    for (let i = 0; i < wallFlash.length; i++) if (wallFlash[i]) wallFlash[i] = Math.max(0, wallFlash[i] - dt * 3);
  };

  // ---------- dessin des éléments ----------
  const bp = [0, 0], wp = [0, 0, 0, 0];

  function drawGrid(lv, t, time) {
    // grille d'espace-temps déformée par les masses
    const step = 50, cols = P.W / step, rows = P.H / step;
    const bs = lv.bodies.map(b => { const p = P.bodyPos(b, t); return [p[0], p[1], b.m]; });
    const disp = (x, y, out) => {
      let dx = 0, dy = 0;
      for (const [bx, by, m] of bs) {
        const ex = bx - x, ey = by - y;
        const d = Math.hypot(ex, ey) + 1e-3;
        let k = (m / 1000) * 9 / (d + 40);
        if (k > 0) k = Math.min(k, d * 0.55 / d * 0.9 * d / d) * Math.min(1, d / 30);
        dx += ex / d * k * Math.min(d, 60) / 10 * 3;
        dy += ey / d * k * Math.min(d, 60) / 10 * 3;
      }
      out[0] = x + dx; out[1] = y + dy;
    };
    const o = [0, 0];
    ctx.strokeStyle = hsl(hue, 70, 65, 0.07);
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        disp(i * step, j * step, o);
        i ? ctx.lineTo(o[0], o[1]) : ctx.moveTo(o[0], o[1]);
      }
    }
    for (let i = 0; i <= cols; i++) {
      for (let j = 0; j <= rows; j++) {
        disp(i * step, j * step, o);
        j ? ctx.lineTo(o[0], o[1]) : ctx.moveTo(o[0], o[1]);
      }
    }
    ctx.stroke();
  }

  function drawCurrents(lv, time) {
    for (const c of lv.currents) {
      ctx.save();
      ctx.beginPath(); ctx.rect(c.x, c.y, c.w, c.h); ctx.clip();
      const mag = Math.hypot(c.fx, c.fy) || 1;
      const ux = c.fx / mag, uy = c.fy / mag;
      const gr = ctx.createLinearGradient(c.x, c.y, c.x + c.w * Math.abs(ux) + 1, c.y + c.h * Math.abs(uy) + 1);
      gr.addColorStop(0, 'rgba(255,200,90,0.03)'); gr.addColorStop(1, 'rgba(255,200,90,0.09)');
      ctx.fillStyle = gr; ctx.fillRect(c.x, c.y, c.w, c.h);
      // traînées qui suivent le courant
      const rnd = mulberry(Math.round(c.x * 3 + c.y * 7));
      const n = Math.round(c.w * c.h / 2500);
      const span = Math.abs(ux) * c.w + Math.abs(uy) * c.h + 80;
      ctx.lineCap = 'round';
      for (let i = 0; i < n; i++) {
        const sx = c.x + rnd() * c.w, sy = c.y + rnd() * c.h;
        const sp = (0.4 + rnd() * 0.6) * mag * 0.9;
        const off = ((time * sp + rnd() * span) % span) - span / 2;
        let x = sx + ux * off, y = sy + uy * off;
        // ré-enrouler dans le rectangle
        x = c.x + (((x - c.x) % c.w) + c.w) % c.w; y = c.y + (((y - c.y) % c.h) + c.h) % c.h;
        const len = 10 + sp * 0.08;
        ctx.strokeStyle = `rgba(255,${190 + rnd() * 60 | 0},120,${0.15 + rnd() * 0.25})`;
        ctx.lineWidth = 1 + rnd() * 1.5;
        ctx.beginPath(); ctx.moveTo(x - ux * len, y - uy * len); ctx.lineTo(x, y); ctx.stroke();
      }
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,200,120,0.18)'; ctx.setLineDash([4, 8]); ctx.lineWidth = 1;
      ctx.strokeRect(c.x, c.y, c.w, c.h); ctx.setLineDash([]);
      // chevron d'indication au centre
      ctx.save();
      ctx.translate(c.x + c.w / 2, c.y + c.h / 2); ctx.rotate(Math.atan2(uy, ux));
      ctx.strokeStyle = 'rgba(255,210,140,0.35)'; ctx.lineWidth = 3;
      const ph = (time * 0.8) % 1;
      for (let k = -1; k <= 1; k++) {
        const xx = k * 22 + ph * 22 - 11;
        ctx.globalAlpha = 1 - Math.abs(xx) / 40;
        ctx.beginPath(); ctx.moveTo(xx - 8, -10); ctx.lineTo(xx + 4, 0); ctx.lineTo(xx - 8, 10); ctx.stroke();
      }
      ctx.restore(); ctx.globalAlpha = 1;
    }
  }

  function drawOrbits(lv) {
    ctx.setLineDash([3, 9]);
    ctx.lineWidth = 1;
    for (const b of lv.bodies) {
      if (!b.orbit) continue;
      ctx.strokeStyle = hsl(hue, 40, 70, 0.18);
      ctx.beginPath(); ctx.arc(b.orbit.cx, b.orbit.cy, b.orbit.R, 0, TAU); ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  function drawBodies(lv, t, time) {
    lv.bodies.forEach((b, i) => {
      P.bodyPos(b, t, bp);
      const x = bp[0], y = bp[1];
      if (b.type === 'blackhole') return drawBlackhole(b, x, y, time, i);
      if (b.type === 'repulsor') return drawRepulsor(b, x, y, time);
      const sp = sprites[i];
      // halo
      if (b.style === 'sun') {
        ctx.globalCompositeOperation = 'lighter';
        drawGlow(x, y, b.r * 4.2, '255,170,60', 0.55 + 0.08 * Math.sin(time * 1.7));
        drawGlow(x, y, b.r * 2.2, '255,230,160', 0.6);
        // couronne
        ctx.save(); ctx.translate(x, y);
        for (let k = 0; k < 18; k++) {
          const a = k / 18 * TAU + time * 0.05;
          const len = b.r * (0.25 + 0.18 * Math.sin(time * 2 + k * 1.7));
          ctx.strokeStyle = 'rgba(255,190,90,0.18)'; ctx.lineWidth = 6;
          ctx.beginPath(); ctx.moveTo(Math.cos(a) * b.r, Math.sin(a) * b.r); ctx.lineTo(Math.cos(a) * (b.r + len), Math.sin(a) * (b.r + len)); ctx.stroke();
        }
        ctx.restore();
        ctx.globalCompositeOperation = 'source-over';
      } else {
        const pal = PALETTES[b.style] || PALETTES.rock;
        ctx.globalCompositeOperation = 'lighter';
        drawGlow(x, y, b.r * 1.9, hslToRgbStr(pal.base[0], pal.base[1], 55), 0.22);
        ctx.globalCompositeOperation = 'source-over';
        // champ d'influence : anneau très discret proportionnel à la masse
        ctx.strokeStyle = hsl(pal.base[0], 50, 70, 0.05);
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(x, y, b.r + Math.sqrt(b.m) * 0.9, 0, TAU); ctx.stroke();
      }
      if (sp && sp.ring) drawRing(b, x, y, sp, true);
      if (sp) ctx.drawImage(sp.c, x - sp.size / 2, y - sp.size / 2, sp.size, sp.size);
      if (sp && sp.ring) drawRing(b, x, y, sp, false);
    });
  }

  function drawRing(b, x, y, sp, back) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(sp.ringAng); ctx.scale(1, sp.ringTilt);
    ctx.beginPath();
    if (back) ctx.arc(0, 0, b.r * 1.75, Math.PI, TAU); else ctx.arc(0, 0, b.r * 1.75, 0, Math.PI);
    ctx.strokeStyle = 'rgba(230,200,160,0.45)'; ctx.lineWidth = b.r * 0.35 / sp.ringTilt * 0.5; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,235,200,0.35)'; ctx.lineWidth = 2 / sp.ringTilt; ctx.stroke();
    ctx.restore();
  }

  function hslToRgbStr(h, s, l) {
    s /= 100; l /= 100;
    const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
    const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return `${Math.round(f(0) * 255)},${Math.round(f(8) * 255)},${Math.round(f(4) * 255)}`;
  }

  function drawBlackhole(b, x, y, time, i) {
    const R0 = b.r;
    ctx.globalCompositeOperation = 'lighter';
    drawGlow(x, y, R0 * 9, '255,120,60', 0.25);
    drawGlow(x, y, R0 * 4, '255,180,120', 0.35);
    ctx.globalCompositeOperation = 'source-over';
    // disque d'accrétion
    ctx.save();
    ctx.translate(x, y); ctx.rotate(-0.35 + i);
    ctx.scale(1, 0.38);
    for (let k = 0; k < 26; k++) {
      const rr = R0 * (1.6 + k * 0.13);
      const a0 = time * (2.6 - k * 0.06) + k * 1.3;
      ctx.strokeStyle = `rgba(255,${150 + k * 3},${80 + k * 4},${0.28 - k * 0.009})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, rr, a0, a0 + Math.PI * (0.6 + (k % 3) * 0.3)); ctx.stroke();
    }
    ctx.restore();
    // horizon
    ctx.fillStyle = '#000';
    ctx.beginPath(); ctx.arc(x, y, R0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,220,180,0.9)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x, y, R0 + 1.5, 0, TAU); ctx.stroke();
    // anneau de photons (devant)
    ctx.save();
    ctx.translate(x, y); ctx.rotate(-0.35 + i); ctx.scale(1, 0.38);
    ctx.strokeStyle = 'rgba(255,200,150,0.55)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, R0 * 1.7, 0, Math.PI); ctx.stroke();
    ctx.restore();
  }

  function drawRepulsor(b, x, y, time) {
    ctx.globalCompositeOperation = 'lighter';
    drawGlow(x, y, b.r * 3.2, '255,90,200', 0.35);
    ctx.globalCompositeOperation = 'source-over';
    // ondes vers l'extérieur
    for (let k = 0; k < 4; k++) {
      const ph = ((time * 0.6 + k / 4) % 1);
      const rr = b.r + ph * (Math.sqrt(-b.m) * 1.1);
      ctx.strokeStyle = `rgba(255,140,230,${0.35 * (1 - ph)})`;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, rr, 0, TAU); ctx.stroke();
    }
    const g = ctx.createRadialGradient(x - b.r * 0.3, y - b.r * 0.3, 1, x, y, b.r);
    g.addColorStop(0, '#fff'); g.addColorStop(0.35, '#ffb0ee'); g.addColorStop(1, '#a0207a');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, b.r, 0, TAU); ctx.fill();
    // motif hexagonal
    ctx.save(); ctx.translate(x, y); ctx.rotate(time * 0.4);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let k = 0; k <= 6; k++) { const a = k / 6 * TAU; const rr = b.r * 0.55; k ? ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    ctx.stroke(); ctx.restore();
  }

  function drawWalls(lv, t, time) {
    lv.walls.forEach((w, i) => {
      P.wallPts(w, t, wp);
      const cx = (wp[0] + wp[2]) / 2, cy = (wp[1] + wp[3]) / 2;
      const ang = Math.atan2(wp[3] - wp[1], wp[2] - wp[0]);
      if (w.bounce) {
        const f = wallFlash[i] || 0;
        ctx.lineCap = 'round';
        ctx.strokeStyle = `rgba(80,220,255,${0.18 + f * 0.4})`; ctx.lineWidth = P.WALL_T * 2 + 8 + f * 10;
        ctx.beginPath(); ctx.moveTo(wp[0], wp[1]); ctx.lineTo(wp[2], wp[3]); ctx.stroke();
        ctx.strokeStyle = `rgba(120,235,255,${0.75 + f * 0.25})`; ctx.lineWidth = P.WALL_T * 2 - 4;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(235,255,255,0.95)'; ctx.lineWidth = 2;
        ctx.stroke();
        // stries
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang);
        const L = Math.hypot(wp[2] - wp[0], wp[3] - wp[1]);
        ctx.strokeStyle = 'rgba(0,60,90,0.45)'; ctx.lineWidth = 2;
        for (let u = -L / 2 + 8; u < L / 2 - 4; u += 12) { ctx.beginPath(); ctx.moveTo(u, -P.WALL_T + 3); ctx.lineTo(u + 5, P.WALL_T - 3); ctx.stroke(); }
        ctx.restore();
      } else {
        const bl = belts[i];
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang);
        // poussière
        ctx.strokeStyle = 'rgba(180,140,110,0.08)'; ctx.lineWidth = P.WALL_T * 2 + 14; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-bl.L / 2, 0); ctx.lineTo(bl.L / 2, 0); ctx.stroke();
        for (const r of bl.rocks) {
          ctx.save(); ctx.translate(r.u, r.v); ctx.rotate(r.rot + time * r.spin * 0.3);
          ctx.fillStyle = `hsl(25,15%,${r.l}%)`;
          ctx.beginPath();
          r.pts.forEach((rr, k) => { const a = k / r.pts.length * TAU; k ? ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); });
          ctx.closePath(); ctx.fill();
          ctx.fillStyle = 'rgba(255,230,200,0.12)';
          ctx.beginPath(); ctx.arc(-r.r * 0.3, -r.r * 0.3, r.r * 0.45, 0, TAU); ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }
      if (w.spin) { // pivot
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.beginPath(); ctx.arc(cx, cy, 4, 0, TAU); ctx.fill();
      }
    });
  }

  const PORTAL_HUES = [160, 285, 40, 200];
  function drawPortals(lv, time) {
    lv.portals.forEach((p, i) => {
      const h = PORTAL_HUES[i % PORTAL_HUES.length];
      const rgb = hslToRgbStr(h, 90, 60);
      // lien
      ctx.strokeStyle = hsl(h, 80, 60, 0.07); ctx.setLineDash([2, 10]); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(p.ax, p.ay); ctx.lineTo(p.bx, p.by); ctx.stroke(); ctx.setLineDash([]);
      for (const [x, y, dir] of [[p.ax, p.ay, 1], [p.bx, p.by, -1]]) {
        ctx.globalCompositeOperation = 'lighter';
        drawGlow(x, y, p.r * 2.6, rgb, 0.45);
        ctx.globalCompositeOperation = 'source-over';
        const g = ctx.createRadialGradient(x, y, 0, x, y, p.r);
        g.addColorStop(0, '#000'); g.addColorStop(0.7, hsl(h, 80, 12)); g.addColorStop(1, hsl(h, 90, 55));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, p.r, 0, TAU); ctx.fill();
        ctx.save(); ctx.translate(x, y);
        for (let k = 0; k < 3; k++) {
          ctx.rotate(dir * time * (1.2 + k * 0.5) + k);
          ctx.strokeStyle = hsl(h, 90, 75, 0.7 - k * 0.18); ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(0, 0, p.r * (0.45 + k * 0.2), 0, Math.PI * 1.1); ctx.stroke();
          ctx.rotate(-(dir * time * (1.2 + k * 0.5) + k));
        }
        ctx.restore();
        ctx.strokeStyle = hsl(h, 90, 80, 0.9); ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(x, y, p.r, 0, TAU); ctx.stroke();
      }
    });
  }

  function drawStar4(x, y, r, rot) {
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const a = rot + k * Math.PI / 4, rr = k % 2 ? r * 0.38 : r;
      k ? ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
  }
  R.drawStar4 = drawStar4;

  function drawShards(lv, mask, time) {
    lv.shards.forEach((s, i) => {
      if (mask & (1 << i)) return;
      const bob = Math.sin(time * 2 + i * 2) * 2.5;
      ctx.globalCompositeOperation = 'lighter';
      drawGlow(s.x, s.y + bob, 34, '255,220,120', 0.55 + 0.15 * Math.sin(time * 3 + i));
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#fff4c8';
      drawStar4(s.x, s.y + bob, 11, time * 0.8 + i);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,200,80,0.9)'; ctx.lineWidth = 1.2; ctx.stroke();
    });
  }

  function drawTarget(lv, time, won) {
    const { x, y, r } = lv.target;
    ctx.globalCompositeOperation = 'lighter';
    drawGlow(x, y, r * 3.2, '90,255,190', 0.45 + 0.1 * Math.sin(time * 2.5));
    ctx.globalCompositeOperation = 'source-over';
    for (let k = 0; k < 3; k++) {
      const ph = (time * 0.5 + k / 3) % 1;
      ctx.strokeStyle = `rgba(120,255,200,${0.5 * (1 - ph)})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, r * (0.4 + ph * 1.4), 0, TAU); ctx.stroke();
    }
    ctx.save(); ctx.translate(x, y); ctx.rotate(time * 0.5);
    ctx.strokeStyle = 'rgba(180,255,225,0.9)'; ctx.lineWidth = 2;
    for (let k = 0; k < 4; k++) {
      ctx.beginPath(); ctx.arc(0, 0, r, k * Math.PI / 2 + 0.25, k * Math.PI / 2 + Math.PI / 2 - 0.25); ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = won ? '#fff' : '#bfffe6';
    ctx.beginPath(); ctx.arc(x, y, 5 + Math.sin(time * 5) * 1, 0, TAU); ctx.fill();
  }

  function drawStart(lv, aim, time) {
    const { x, y } = lv.start;
    ctx.strokeStyle = 'rgba(160,200,255,0.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, 16, 0, TAU); ctx.stroke();
    ctx.save(); ctx.translate(x, y); ctx.rotate(-time * 0.3);
    ctx.setLineDash([4, 6]); ctx.strokeStyle = 'rgba(160,200,255,0.3)';
    ctx.beginPath(); ctx.arc(0, 0, 24, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    ctx.restore();
    if (aim) {
      const f = aim.power / level.maxPower;
      // jauge de puissance
      ctx.strokeStyle = `hsla(${120 - f * 120},90%,60%,0.9)`; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(x, y, 30, -Math.PI / 2, -Math.PI / 2 + f * TAU); ctx.stroke();
      // flèche
      const L = 40 + f * 70;
      const ex = x + Math.cos(aim.angle) * L, ey = y + Math.sin(aim.angle) * L;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(x + Math.cos(aim.angle) * 20, y + Math.sin(aim.angle) * 20); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.save(); ctx.translate(ex, ey); ctx.rotate(aim.angle);
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-6, -6); ctx.lineTo(-6, 6); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  function drawPath(pts, color, width, dash) {
    if (!pts || pts.length < 4) return;
    ctx.strokeStyle = color; ctx.lineWidth = width;
    if (dash) ctx.setLineDash(dash);
    ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) {
      // couper les segments de téléportation
      const dx = pts[i] - pts[i - 2], dy = pts[i + 1] - pts[i - 1];
      if (dx * dx + dy * dy > 3600) ctx.moveTo(pts[i], pts[i + 1]); else ctx.lineTo(pts[i], pts[i + 1]);
    }
    ctx.stroke();
    if (dash) ctx.setLineDash([]);
  }

  function drawTrail(trail) {
    const n = trail.length / 2;
    if (n < 2) return;
    ctx.lineCap = 'round';
    const seg = 8;
    for (let s = 0; s < n - 1; s += seg) {
      const e = Math.min(n - 1, s + seg);
      const f = e / n;
      ctx.strokeStyle = `rgba(150,220,255,${0.05 + f * 0.7})`;
      ctx.lineWidth = 1 + f * 2.5;
      ctx.beginPath(); ctx.moveTo(trail[s * 2], trail[s * 2 + 1]);
      for (let k = s + 1; k <= e; k++) {
        const dx = trail[k * 2] - trail[k * 2 - 2], dy = trail[k * 2 + 1] - trail[k * 2 - 1];
        if (dx * dx + dy * dy > 3600) ctx.moveTo(trail[k * 2], trail[k * 2 + 1]); else ctx.lineTo(trail[k * 2], trail[k * 2 + 1]);
      }
      ctx.stroke();
    }
  }

  function drawPreview(pv) {
    if (!pv) return;
    const n = pv.length / 2;
    for (let i = 1; i < n; i++) {
      const f = 1 - i / n;
      ctx.fillStyle = `rgba(255,255,255,${0.85 * f})`;
      ctx.beginPath(); ctx.arc(pv[i * 2], pv[i * 2 + 1], 1.2 + 1.8 * f, 0, TAU); ctx.fill();
    }
  }

  function drawProbe(p, time) {
    ctx.globalCompositeOperation = 'lighter';
    drawGlow(p.x, p.y, 26, '140,210,255', 0.9);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(p.x, p.y, P.PROBE_R, 0, TAU); ctx.fill();
  }

  function drawParticles() {
    ctx.globalCompositeOperation = 'lighter';
    for (const p of particles) {
      const f = p.life / p.max;
      ctx.globalAlpha = f;
      ctx.fillStyle = `rgb(${p.color})`;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  // ---------- image complète ----------
  /** view : { lv, time, simT, probe, trail, ghosts, aim, preview, shardMask, won, dim } */
  R.draw = function (view) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (bg) ctx.drawImage(bg, 0, 0); else { ctx.fillStyle = '#05060c'; ctx.fillRect(0, 0, cv.width, cv.height); }
    const time = view.time || 0;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // étoiles qui scintillent (espace écran, légère parallaxe)
    for (const s of stars) {
      const a = 0.35 + 0.35 * Math.sin(time * s.f + s.p);
      ctx.fillStyle = `rgba(220,235,255,${a})`;
      ctx.fillRect(s.x, s.y, s.s, s.s);
    }
    const lv = view.lv;
    if (!lv) return;
    const sx = shake ? (Math.random() - 0.5) * shake : 0, sy = shake ? (Math.random() - 0.5) * shake : 0;
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * (ox + sx), dpr * (oy + sy));
    const t = view.simT || 0;

    drawGrid(lv, t, time);
    drawCurrents(lv, time);
    drawOrbits(lv);
    if (view.help) drawPath(view.help, 'rgba(255,210,110,0.75)', 2.5, [2, 7]);
    if (view.ghosts) view.ghosts.forEach((g, k) => drawPath(g, `rgba(150,190,255,${0.10 + 0.06 * k})`, 1.5, [2, 6]));
    drawPortals(lv, time);
    drawWalls(lv, t, time);
    drawTarget(lv, time, view.won);
    drawShards(lv, view.shardMask || 0, time);
    drawBodies(lv, t, time);
    drawStart(lv, view.aim, time);
    drawPreview(view.preview);
    if (view.trail) drawTrail(view.trail);
    if (view.probe && view.probe.state === 'flying') drawProbe(view.probe, time);
    drawParticles();

    if (flash > 0.01) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = `rgba(${flashColor},${flash * 0.5})`;
      ctx.fillRect(0, 0, cv.width, cv.height);
    }
  };

  /** Exécute fn(ctx) dans le repère du monde (pour les surcouches de l'éditeur). */
  R.withWorld = function (fn) {
    ctx.save();
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * oy);
    fn(ctx, scale);
    ctx.restore();
  };

  /** Rendu d'une vignette d'un niveau (sélecteur). */
  R.thumbnail = function (lv, w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d');
    const s = Math.min(w / P.W, h / P.H);
    x.scale(s, s);
    x.fillStyle = 'rgba(255,255,255,0.03)'; x.fillRect(0, 0, P.W, P.H);
    for (const cu of lv.currents || []) { x.fillStyle = 'rgba(255,200,90,0.18)'; x.fillRect(cu.x, cu.y, cu.w, cu.h); }
    for (const w2 of lv.walls || []) {
      x.strokeStyle = w2.bounce ? '#7ce8ff' : '#a08a78'; x.lineWidth = 22; x.lineCap = 'round';
      x.beginPath(); x.moveTo(w2.x1, w2.y1); x.lineTo(w2.x2, w2.y2); x.stroke();
    }
    for (const p of lv.portals || []) {
      x.fillStyle = '#40e0b0';
      x.beginPath(); x.arc(p.ax, p.ay, 30, 0, TAU); x.fill();
      x.beginPath(); x.arc(p.bx, p.by, 30, 0, TAU); x.fill();
    }
    for (const b of lv.bodies || []) {
      const pos = P.bodyPos(b, 0);
      const st = b.type === 'blackhole' ? 'bh' : b.type === 'repulsor' ? 'rep' : b.style;
      x.fillStyle = { bh: '#ff9050', rep: '#ff70d0', sun: '#ffd060', ice: '#a8e8ff', gas: '#e0a060', lava: '#c04020', ocean: '#3080e0', moon: '#a0a0b0', rock: '#a08070' }[st] || '#a08070';
      x.beginPath(); x.arc(pos[0], pos[1], Math.max(b.r, 14) * (b.type === 'blackhole' ? 1.6 : 1), 0, TAU); x.fill();
    }
    x.fillStyle = '#70ffc0'; x.beginPath(); x.arc(lv.target.x, lv.target.y, 34, 0, TAU); x.fill();
    x.fillStyle = '#c0d8ff'; x.beginPath(); x.arc(lv.start.x, lv.start.y, 22, 0, TAU); x.fill();
    return c;
  };

  root.PERI.Render = R;
})(window);
