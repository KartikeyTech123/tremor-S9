// Animated background for the 404 page: silk ribbons, digital rain, horizon glow,
// an orbit ring around "404", and a glowing butterfly that orbits the text.
// startNotFoundScene() starts it and returns a function that stops it.

const TAU = Math.PI * 2;
const rand = (a = 1, c) => (c === undefined ? Math.random() * a : a + Math.random() * (c - a));
const clamp = (v, a, c) => Math.max(a, Math.min(c, v));
const lerp = (a, c, t) => a + (c - a) * t;
const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };

function sprite(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  return c;
}

// ---------- Pre-rendered sprites (glows, stars, glyphs, wings), built once ----------
let SPRITES = null;
const GLYPHS = '0123456789010110<>/\\|()=+-^~:'.split('');
const CELL = 48;
const UNIT = 120, OX = 26, OY = 150; // butterfly wing: body at (OX, OY), head points to -y

function buildSprites() {
  const DOT = sprite(64, 64, (g, s) => {
    const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.16, 'rgba(200,250,255,.9)');
    gr.addColorStop(0.42, 'rgba(70,205,255,.25)');
    gr.addColorStop(1, 'rgba(20,120,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  });

  const SOFT = sprite(128, 128, (g, s) => {
    const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    gr.addColorStop(0, 'rgba(140,220,255,.55)');
    gr.addColorStop(0.35, 'rgba(60,150,255,.18)');
    gr.addColorStop(1, 'rgba(20,80,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  });

  const STAR = sprite(96, 96, (g, s) => {
    const c = s / 2;
    const gr = g.createRadialGradient(c, c, 0, c, c, c * 0.45);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.3, 'rgba(170,240,255,.55)');
    gr.addColorStop(1, 'rgba(40,160,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(c, c, c * 0.45, 0, TAU); g.fill();
    const spike = (a, len, wid, al) => {
      g.save(); g.translate(c, c); g.rotate(a); g.globalAlpha = al;
      g.fillStyle = 'rgba(235,255,255,1)';
      g.beginPath(); g.moveTo(-len, 0);
      g.quadraticCurveTo(0, -wid, len, 0); g.quadraticCurveTo(0, wid, -len, 0); g.fill();
      g.restore();
    };
    spike(0, c * 0.96, c * 0.075, 1); spike(Math.PI / 2, c * 0.96, c * 0.075, 1);
    spike(Math.PI / 4, c * 0.42, c * 0.05, 0.55); spike(-Math.PI / 4, c * 0.42, c * 0.05, 0.55);
  });

  // Digital-rain glyph atlas: row 0 = body colour, row 1 = bright head
  const ATLAS = sprite(CELL * GLYPHS.length, CELL * 2, (g) => {
    g.font = `500 ${CELL * 0.62}px ui-monospace, "SFMono-Regular", Menlo, Consolas, "Liberation Mono", monospace`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    GLYPHS.forEach((ch, i) => {
      const x = i * CELL + CELL / 2;
      g.shadowColor = 'rgba(30,200,210,.9)'; g.shadowBlur = 6;
      g.fillStyle = '#4ff2da'; g.fillText(ch, x, CELL / 2);
      g.shadowColor = 'rgba(90,255,240,1)'; g.shadowBlur = 12;
      g.fillStyle = '#e4fffa'; g.fillText(ch, x, CELL * 1.5);
      g.fillText(ch, x, CELL * 1.5);
    });
  });

  // One butterfly side (fore + hind wing)
  const WING = sprite(200, 290, (g) => {
    g.translate(OX, OY); g.scale(UNIT, UNIT);

    const fore = new Path2D();
    fore.moveTo(0.03, -0.10);
    fore.bezierCurveTo(0.22, -0.58, 0.60, -0.98, 0.97, -0.93);
    fore.bezierCurveTo(1.07, -0.72, 1.00, -0.44, 0.82, -0.29);
    fore.bezierCurveTo(0.58, -0.12, 0.27, -0.02, 0.04, 0.02);
    fore.closePath();

    const hind = new Path2D();
    hind.moveTo(0.04, -0.01);
    hind.bezierCurveTo(0.40, -0.07, 0.80, 0.03, 0.82, 0.31);
    hind.bezierCurveTo(0.84, 0.58, 0.57, 0.80, 0.33, 0.78);
    hind.bezierCurveTo(0.18, 0.76, 0.07, 0.46, 0.02, 0.12);
    hind.closePath();

    const fill = (p, cx, cy, r) => {
      const gr = g.createRadialGradient(0, 0, 0, cx, cy, r);
      gr.addColorStop(0, 'rgba(225,247,255,.9)');
      gr.addColorStop(0.22, 'rgba(150,215,255,.8)');
      gr.addColorStop(0.62, 'rgba(70,150,255,.60)');
      gr.addColorStop(1, 'rgba(45,105,255,.38)');
      g.fillStyle = gr; g.fill(p);
    };

    // outer glow
    g.save();
    g.shadowColor = 'rgba(70,170,255,.95)'; g.shadowBlur = 16;
    fill(hind, 0.3, 0.3, 0.95); fill(fore, 0.35, -0.4, 1.15);
    g.restore();

    // bright rims
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(190,240,255,.95)'; g.lineWidth = 0.022;
    g.stroke(fore); g.stroke(hind);

    // veins
    g.save(); g.clip(fore);
    g.strokeStyle = 'rgba(215,245,255,.55)'; g.lineWidth = 0.012;
    [[0.97, -0.92], [0.99, -0.70], [0.93, -0.50], [0.80, -0.32], [0.55, -0.17]].forEach(([x, y]) => {
      g.beginPath(); g.moveTo(0.05, -0.03);
      g.quadraticCurveTo(x * 0.45, y * 0.62, x, y); g.stroke();
    });
    g.restore();
    g.save(); g.clip(hind);
    g.strokeStyle = 'rgba(215,245,255,.5)'; g.lineWidth = 0.012;
    [[0.82, 0.25], [0.78, 0.50], [0.58, 0.74], [0.35, 0.80], [0.15, 0.62]].forEach(([x, y]) => {
      g.beginPath(); g.moveTo(0.05, 0.02);
      g.quadraticCurveTo(x * 0.5, y * 0.4, x, y); g.stroke();
    });
    g.restore();

    // soft inner luminance near the body
    const core = g.createRadialGradient(0.05, 0, 0, 0.05, 0, 0.45);
    core.addColorStop(0, 'rgba(255,255,255,.3)'); core.addColorStop(1, 'rgba(255,255,255,0)');
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = core; g.fill(fore); g.fill(hind);
  });

  return { DOT, SOFT, STAR, ATLAS, WING };
}

export function startNotFoundScene({ bg, fx, codeEl, stackEl }) {
  SPRITES ??= buildSprites();
  const { DOT, SOFT, STAR, ATLAS, WING } = SPRITES;
  const b = bg.getContext('2d');
  const f = fx.getContext('2d');
  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let W = 0, H = 0, DPR = 1;
  let stopped = false, rafId = 0;
  const L = { cx: 0, cy: 0, w: 0, F: 100, top: 0, right: 0, left: 0, bottom: 0, rx: 0, ry: 0 };

  function measure() {
    const r = codeEl.getBoundingClientRect();
    const rs = stackEl.getBoundingClientRect();
    L.F = parseFloat(getComputedStyle(codeEl).fontSize) || 120;
    L.w = r.width; L.top = r.top; L.right = r.right; L.left = r.left; L.bottom = r.bottom;
    L.cx = rs.left + rs.width / 2;
    L.cy = rs.top + rs.height * 0.5;
    L.rx = Math.min(L.w * 1.28, W * 0.4);
    L.ry = Math.min(Math.max(L.w * 0.74, L.rx * 0.7), H * 0.38);
  }

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    for (const c of [bg, fx]) { c.width = Math.round(W * DPR); c.height = Math.round(H * DPR); }
    b.setTransform(DPR, 0, 0, DPR, 0, 0);
    f.setTransform(DPR, 0, 0, DPR, 0, 0);
    measure();
    buildRain();
  }

  // ---------- Background: silk ribbons, digital rain, horizon glow, orbit ring ----------
  let drops = [];
  function newDrop(initial) {
    const z = Math.pow(Math.random(), 1.4); // depth: 0 far … 1 near
    const scale = clamp(W / 1400, 0.72, 1.3);
    const size = (9 + z * 15) * scale;
    const len = Math.round(rand(5, 26));
    const chars = Array.from({ length: len }, () => (Math.random() < 0.14 ? -1 : (Math.random() * GLYPHS.length) | 0));
    const grid = 13 * scale;
    return {
      x: Math.round((rand(-0.01, 1.01) * W) / grid) * grid,
      y: initial ? (REDUCED ? rand(-H * 0.2, H * 1.1) : rand(-H * 0.95, H * 0.35)) : -rand(0, H * 0.25),
      z, size, len, chars,
      gap: size * 1.12,
      speed: (34 + z * 120 + rand(0, 30)) * (REDUCED ? 0.2 : 1),
      alpha: 0.3 + z * 0.7,
      flick: rand(0, 1)
    };
  }
  function buildRain() {
    const n = Math.round(clamp(W / 11, 30, 200));
    drops = Array.from({ length: n }, () => newDrop(true));
  }

  // Silk ribbons hugging the top-left and bottom-right corners
  function ribbons(t) {
    const S = Math.min(W, H);
    b.lineCap = 'round';
    const group = (sx, sy, ox, oy, k) => {
      const strands = 9;
      for (let i = 0; i < strands; i++) {
        const u = i / (strands - 1);
        const w1 = Math.sin(t * 0.23 + i * 0.55 + k) * 0.035, w2 = Math.cos(t * 0.19 + i * 0.7 + k) * 0.035;
        const p0x = ox + sx * (-0.02 * W), p0y = oy + sy * (H * (0.17 + u * 0.18));
        const p3x = ox + sx * (W * (0.13 + u * 0.17)), p3y = oy + sy * (-0.02 * H);
        const c1x = ox + sx * (W * (0.06 + u * 0.07 + w1)), c1y = oy + sy * (H * (0.13 + u * 0.09 + w2));
        const c2x = ox + sx * (W * (0.10 + u * 0.08 - w2)), c2y = oy + sy * (H * (0.06 + u * 0.05 + w1));
        const bright = i === 2 || i === 6;
        const a = (bright ? 0.8 : 0.16 + 0.14 * Math.sin(i * 1.7 + t * 0.4)) * (0.85 + 0.15 * Math.sin(t * 0.6 + i));
        const gr = b.createLinearGradient(p0x, p0y, p3x, p3y);
        gr.addColorStop(0, 'rgba(40,110,255,0)');
        gr.addColorStop(0.35, `rgba(60,140,255,${a})`);
        gr.addColorStop(0.7, `rgba(80,160,255,${a * 0.8})`);
        gr.addColorStop(1, 'rgba(40,110,255,0)');
        b.strokeStyle = gr;
        b.beginPath(); b.moveTo(p0x, p0y); b.bezierCurveTo(c1x, c1y, c2x, c2y, p3x, p3y);
        if (bright) {
          b.globalAlpha = 0.12; b.lineWidth = S * 0.01; b.stroke();
          b.globalAlpha = 0.25; b.lineWidth = S * 0.003; b.stroke();
        }
        b.globalAlpha = 1; b.lineWidth = bright ? 1.4 : 0.9; b.stroke();
      }
      // translucent silk sheet behind the strands
      const wv = Math.sin(t * 0.2 + k) * 0.03;
      b.beginPath();
      b.moveTo(ox + sx * (-0.02 * W), oy + sy * (H * 0.24));
      b.bezierCurveTo(ox + sx * W * (0.09 + wv), oy + sy * H * 0.2, ox + sx * W * 0.13, oy + sy * H * (0.1 - wv), ox + sx * W * 0.2, oy + sy * (-0.02 * H));
      b.lineTo(ox + sx * W * 0.34, oy + sy * (-0.02 * H));
      b.bezierCurveTo(ox + sx * W * 0.2, oy + sy * H * (0.2 + wv), ox + sx * W * (0.16 - wv), oy + sy * H * 0.3, ox + sx * (-0.02 * W), oy + sy * H * 0.44);
      b.closePath();
      const sg = b.createRadialGradient(ox, oy, 0, ox, oy, Math.max(W, H) * 0.45);
      sg.addColorStop(0, 'rgba(30,80,220,0)');
      sg.addColorStop(0.35, 'rgba(40,100,240,.05)');
      sg.addColorStop(1, 'rgba(30,80,220,0)');
      b.fillStyle = sg; b.fill();
    };
    group(1, 1, 0, 0, 0);
    group(-1, -1, W, H, 2.1);
  }

  function horizon(t) {
    const pulse = 0.85 + 0.15 * Math.sin(t * 0.9);
    const y = H * 0.915;
    b.save(); b.translate(W / 2, y); b.scale(W * 0.42, H * 0.11);
    b.globalAlpha = 0.32 * pulse; b.drawImage(SOFT, -1, -1, 2, 2);
    b.restore();
    b.save(); b.translate(W / 2, y); b.scale(W * 0.22, H * 0.018);
    b.globalAlpha = 0.9 * pulse; b.drawImage(DOT, -1, -1, 2, 2);
    b.restore();
    const lg = b.createLinearGradient(W * 0.3, 0, W * 0.7, 0);
    lg.addColorStop(0, 'rgba(80,160,255,0)');
    lg.addColorStop(0.5, `rgba(150,205,255,${0.85 * pulse})`);
    lg.addColorStop(1, 'rgba(80,160,255,0)');
    b.fillStyle = lg; b.fillRect(W * 0.3, y - 0.75, W * 0.4, 1.5);
  }

  function ring(t) {
    const cx = (L.left + L.right) / 2 - L.w * 0.02, cy = L.top + (L.bottom - L.top) * 0.58;
    const rx = L.w * 1.04, ry = L.w * 0.2, rot = -0.29;
    const cr = Math.cos(rot), sr = Math.sin(rot);
    const pt = (a) => { const x = rx * Math.cos(a), y = ry * Math.sin(a); return [cx + x * cr - y * sr, cy + x * sr + y * cr]; };
    const N = 90;
    b.lineWidth = 1;
    for (let i = 0; i < N; i++) {
      const a0 = (i / N) * TAU, a1 = ((i + 1) / N) * TAU;
      // brightest at the left and right tips, fading through the middle
      const v = Math.abs(Math.cos(a0));
      const alpha = 0.05 + 0.4 * Math.pow(v, 2.2) * (Math.sin(a0) > 0 ? 1 : 0.7);
      const [x0, y0] = pt(a0), [x1, y1] = pt(a1);
      b.strokeStyle = `rgba(150,195,255,${alpha})`;
      b.beginPath(); b.moveTo(x0, y0); b.lineTo(x1, y1); b.stroke();
    }
    // a glint gliding along the ring
    const a = Math.PI * 0.9 + t * 0.32;
    const [gx, gy] = pt(a);
    const s = L.F * (0.16 + 0.06 * Math.sin(t * 3)) * (0.5 + 0.5 * Math.abs(Math.cos(a)));
    b.globalAlpha = 0.85; b.drawImage(STAR, gx - s / 2, gy - s / 2, s, s); b.globalAlpha = 1;
  }

  function rain(dt, intro) {
    const rx = L.rx * 0.75, ry = L.ry * 0.7;
    for (let d = 0; d < drops.length; d++) {
      const p = drops[d];
      p.y += p.speed * dt;
      if (p.y - p.len * p.gap > H + 20) { drops[d] = newDrop(false); continue; }
      // glyphs keep flickering
      p.flick += dt * (2 + p.z * 4);
      if (p.flick > 1) {
        p.flick = 0;
        const k = (Math.random() * p.len) | 0;
        p.chars[k] = Math.random() < 0.12 ? -1 : (Math.random() * GLYPHS.length) | 0;
      }
      if (Math.random() < dt * 8) p.chars[0] = (Math.random() * GLYPHS.length) | 0;

      const sz = p.size;
      for (let k = 0; k < p.len; k++) {
        const ci = p.chars[k];
        if (ci < 0) continue;
        const y = p.y - k * p.gap;
        if (y < -sz || y > H + sz) continue;
        // keep the area behind the text a little calmer
        const dx = (p.x - L.cx) / rx, dy = (y - L.cy) / ry;
        const calm = 0.5 + 0.5 * smooth(0.2, 1.15, Math.sqrt(dx * dx + dy * dy));
        const fade = Math.pow(1 - k / p.len, 1.25);
        const head = k === 0;
        b.globalAlpha = clamp((head ? p.alpha * 1.15 : p.alpha * fade) * calm * intro, 0, 1);
        const s = head ? sz * 1.08 : sz;
        b.drawImage(ATLAS, ci * CELL, head ? CELL : 0, CELL, CELL, p.x - s * 0.8, y - s * 0.8, s * 1.6, s * 1.6);
      }
    }
    b.globalAlpha = 1;
  }

  function drawBackground(t, dt) {
    b.globalCompositeOperation = 'source-over';
    const g = b.createRadialGradient(W * 0.5, H * 0.62, 0, W * 0.5, H * 0.55, Math.hypot(W, H) * 0.62);
    g.addColorStop(0, '#06194a');
    g.addColorStop(0.42, '#030d2c');
    g.addColorStop(1, '#000514');
    b.fillStyle = g; b.fillRect(0, 0, W, H);

    b.globalCompositeOperation = 'lighter';
    ribbons(t);
    horizon(t);
    rain(dt, REDUCED ? 1 : smooth(0.5, 3.6, t));
    ring(t);
    b.globalCompositeOperation = 'source-over';
  }

  // ---------- Butterfly: perch → orbit the text a few times → perch again (loops) ----------
  const FIRST_HOVER = 1.5, HOVER = 4.2, FLY = 9.6, LOOPS = 3, RAMP = 1.5;
  const BF = {
    state: 'hover', t: 0, dur: FIRST_HOVER, first: true,
    x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0,
    rot: -0.35, span: 0, flap: 0, alpha: 0, sn: 0
  };

  function perch(t) {
    const F = L.F;
    return [
      L.right + F * 0.1 + Math.sin(t * 1.3) * F * 0.045 + Math.sin(t * 2.9) * F * 0.015,
      L.top - F * 0.1 + Math.sin(t * 1.7) * F * 0.05 + Math.cos(t * 3.3) * F * 0.012
    ];
  }

  // a wobbly ellipse around the text; each loop is slightly different
  function orbit(th, t) {
    const wob = 1 + 0.1 * Math.sin(3 * th + 0.6) + 0.06 * Math.sin(1.5 * th + t * 0.4);
    return [
      L.cx + L.rx * Math.cos(th) * wob + L.rx * 0.07 * Math.sin(2 * th),
      L.cy + L.ry * Math.sin(th) * wob + L.ry * 0.1 * Math.cos(2.5 * th + 1)
    ];
  }

  // distance travelled along the orbit with smooth take-off / landing
  function travelled(tt) {
    const total = TAU * LOOPS, v = total / (FLY - RAMP);
    const ramp = (x) => v * (x / 2 - (RAMP / (2 * Math.PI)) * Math.sin((Math.PI * x) / RAMP));
    if (tt <= 0) return 0;
    if (tt < RAMP) return ramp(tt);
    if (tt < FLY - RAMP) return (v * RAMP) / 2 + v * (tt - RAMP);
    if (tt < FLY) return total - ramp(FLY - tt);
    return total;
  }

  function updateButterfly(t, dt) {
    BF.t += dt;
    if (BF.t >= BF.dur && !REDUCED) {
      BF.t = 0;
      if (BF.state === 'hover') { BF.state = 'fly'; BF.dur = FLY; BF.first = false; }
      else { BF.state = 'hover'; BF.dur = HOVER; }
    }

    const [hx, hy] = perch(t);
    const th0 = Math.atan2((hy - L.cy) / L.ry, (hx - L.cx) / L.rx);
    let x = hx, y = hy, k = 1, th = th0;

    if (BF.state === 'fly') {
      th = th0 - travelled(BF.t); // counter-clockwise on screen
      const [ox, oy] = orbit(th, t);
      k = Math.max(1 - smooth(0, RAMP * 0.95, BF.t), smooth(FLY - RAMP * 0.95, FLY, BF.t));
      x = lerp(ox, hx, k); y = lerp(oy, hy, k);
    }

    // smaller when "far" (top of the loop), larger when it swoops in front
    const depth = (Math.sin(th) + 1) / 2;
    const hoverSpan = L.F * (BF.first ? 0.34 : 0.46);
    const flySpan = L.F * (0.5 + 0.5 * depth);
    const target = lerp(flySpan, hoverSpan, k);
    BF.span = BF.span ? lerp(BF.span, target, Math.min(1, dt * 4)) : target;

    BF.px = BF.x; BF.py = BF.y; BF.x = x; BF.y = y;
    if (dt > 0) {
      const vx = (BF.x - BF.px) / dt, vy = (BF.y - BF.py) / dt;
      BF.vx = lerp(BF.vx, vx, Math.min(1, dt * 10)); BF.vy = lerp(BF.vy, vy, Math.min(1, dt * 10));
    }
    const sn = clamp(Math.hypot(BF.vx, BF.vy) / (L.F * 3), 0, 1);

    // stays upright, banking toward its horizontal travel
    const bank = clamp(BF.vx / (L.F * 2.4), -1, 1) * 0.85;
    const tilt = -0.35 + Math.sin(t * 1.1) * 0.12;
    const targetRot = lerp(tilt, bank, smooth(0.03, 0.15, sn));
    BF.rot += (targetRot - BF.rot) * Math.min(1, dt * 4);

    BF.flap += TAU * lerp(1.5, 3.8, sn) * dt;
    BF.alpha = Math.min(1, BF.alpha + dt * 1.2);
    BF.sn = sn;
  }

  function drawButterfly() {
    const span = BF.span, k = span / 2 / UNIT;
    const open = 0.5 + 0.5 * Math.cos(BF.flap);
    const spread = 0.14 + 0.86 * Math.pow(open, 0.9); // fake 3-D flap
    const bob = -Math.sin(BF.flap) * span * 0.035;

    f.save();
    f.translate(BF.x, BF.y + bob);
    f.rotate(BF.rot);

    // halo
    f.globalAlpha = BF.alpha * (0.35 + 0.15 * open);
    f.drawImage(SOFT, -span * 0.9, -span * 0.9, span * 1.8, span * 1.8);
    f.globalAlpha = BF.alpha;

    for (const side of [1, -1]) {
      f.save(); f.scale(side * spread * k, k * (0.96 + 0.04 * open));
      f.drawImage(WING, -OX, -OY);
      f.restore();
    }

    // body + antennae
    const u = span / 2;
    f.fillStyle = 'rgba(225,250,255,.95)';
    f.shadowColor = 'rgba(120,220,255,1)'; f.shadowBlur = span * 0.12;
    f.beginPath(); f.ellipse(0, -u * 0.06, u * 0.045, u * 0.14, 0, 0, TAU); f.fill();
    f.beginPath(); f.ellipse(0, u * 0.2, u * 0.03, u * 0.22, 0, 0, TAU); f.fill();
    f.beginPath(); f.arc(0, -u * 0.22, u * 0.04, 0, TAU); f.fill();
    f.shadowBlur = span * 0.06;
    f.strokeStyle = 'rgba(200,240,255,.85)'; f.lineWidth = Math.max(0.6, u * 0.012);
    for (const s of [1, -1]) {
      f.beginPath(); f.moveTo(s * u * 0.015, -u * 0.25);
      f.quadraticCurveTo(s * u * 0.08, -u * 0.5, s * u * 0.2, -u * 0.62); f.stroke();
      f.beginPath(); f.arc(s * u * 0.2, -u * 0.62, u * 0.018, 0, TAU); f.fill();
    }
    f.shadowBlur = 0;
    // bright thorax core
    f.globalAlpha = BF.alpha * 0.45;
    f.drawImage(DOT, -u * 0.28, -u * 0.32, u * 0.56, u * 0.56);
    f.restore();
  }

  // ---------- Glowing trail + sparkles ----------
  const TRAIL_LIFE = 1.55;
  const trail = [];
  const sparks = [];
  let emit = 0;

  function updateTrail(t, dt) {
    const last = trail[trail.length - 1];
    if (!last) trail.push({ x: BF.x, y: BF.y, t, s: BF.span });
    else {
      const d = Math.hypot(BF.x - last.x, BF.y - last.y);
      if (d > 1.5) { // fill gaps so the ribbon stays smooth at any frame rate
        const steps = Math.min(12, Math.ceil(d / 7));
        for (let k = 1; k <= steps; k++) {
          const u = k / steps;
          trail.push({ x: lerp(last.x, BF.x, u), y: lerp(last.y, BF.y, u), t: lerp(last.t, t, u), s: lerp(last.s, BF.span, u) });
        }
      }
    }
    if (trail.length > 900) trail.splice(0, trail.length - 900);
    while (trail.length && t - trail[0].t > TRAIL_LIFE) trail.shift();

    emit += dt * (8 + 150 * BF.sn);
    while (emit >= 1) {
      emit--;
      if (sparks.length > 700) break;
      const r = BF.span * 0.42, a = rand(TAU), d = Math.sqrt(Math.random()) * r;
      const star = Math.random() < 0.3;
      sparks.push({
        x: BF.x + Math.cos(a) * d, y: BF.y + Math.sin(a) * d,
        vx: rand(-14, 14) - BF.vx * 0.04, vy: rand(-14, 10) - BF.vy * 0.04 - 5,
        life: rand(0.9, 2.6), age: 0,
        size: star ? rand(L.F * 0.045, L.F * 0.11) : rand(1, 3.2),
        star, tw: rand(5, 14), ph: rand(TAU)
      });
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      p.age += dt;
      if (p.age > p.life) { sparks.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 1 - dt * 0.8; p.vy *= 1 - dt * 0.8;
    }
  }

  const PASSES = [
    [6.4, 0.04, '60,165,255'],
    [3.8, 0.075, '70,195,255'],
    [2.1, 0.15, '90,225,255'],
    [1.1, 0.34, '150,240,255'],
    [0.42, 0.95, '235,255,255']
  ];

  function drawTrail(t) {
    const n = trail.length;
    if (n < 3) return;
    // per-point normals + remaining life
    const NX = new Float32Array(n), NY = new Float32Array(n), LF = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = trail[Math.max(0, i - 1)], c = trail[Math.min(n - 1, i + 1)];
      const dx = c.x - a.x, dy = c.y - a.y, len = Math.hypot(dx, dy) || 1;
      NX[i] = -dy / len; NY[i] = dx / len;
      LF[i] = Math.max(0, 1 - (t - trail[i].t) / TRAIL_LIFE);
    }
    // soft ribbon built from stacked quads (shared edges, so no seams)
    for (const [wm, am, col] of PASSES) {
      for (let i = 1; i < n; i++) {
        const l0 = LF[i - 1], l1 = LF[i];
        if (l1 <= 0) continue;
        const p0 = trail[i - 1], p1 = trail[i];
        const w0 = (0.6 + p0.s * 0.055 * Math.pow(l0, 1.4)) * wm * 0.5;
        const w1 = (0.6 + p1.s * 0.055 * Math.pow(l1, 1.4)) * wm * 0.5;
        f.fillStyle = `rgba(${col},${am * Math.pow((l0 + l1) * 0.5, 1.3)})`;
        f.beginPath();
        f.moveTo(p0.x + NX[i - 1] * w0, p0.y + NY[i - 1] * w0);
        f.lineTo(p1.x + NX[i] * w1, p1.y + NY[i] * w1);
        f.lineTo(p1.x - NX[i] * w1, p1.y - NY[i] * w1);
        f.lineTo(p0.x - NX[i - 1] * w0, p0.y - NY[i - 1] * w0);
        f.fill();
      }
    }
    f.lineCap = 'butt';
    // a second, twisting strand for a smoky braid
    for (let i = 2; i < n; i++) {
      const p0 = trail[i - 1], p1 = trail[i], pp = trail[i - 2];
      const life = 1 - (t - p1.t) / TRAIL_LIFE;
      if (life <= 0) continue;
      const dx = p1.x - pp.x, dy = p1.y - pp.y, len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len;
      const amp = p1.s * 0.12 * life;
      const o0 = Math.sin(i * 0.32 + t * 3) * amp, o1 = Math.sin((i + 1) * 0.32 + t * 3) * amp;
      f.strokeStyle = `rgba(140,240,255,${0.4 * life})`;
      f.lineWidth = 0.5 + 1.4 * life;
      f.beginPath(); f.moveTo(p0.x + nx * o0, p0.y + ny * o0); f.lineTo(p1.x + nx * o1, p1.y + ny * o1); f.stroke();
    }
  }

  function drawSparks(t) {
    for (const p of sparks) {
      const k = p.age / p.life;
      const env = Math.min(1, p.age * 6) * (1 - k * k);
      const tw = 0.55 + 0.45 * Math.sin(t * p.tw + p.ph);
      f.globalAlpha = clamp(env * tw, 0, 1);
      if (p.star) {
        const s = p.size * (0.7 + 0.3 * tw);
        f.drawImage(STAR, p.x - s / 2, p.y - s / 2, s, s);
      } else {
        const s = p.size * 5;
        f.drawImage(DOT, p.x - s / 2, p.y - s / 2, s, s);
      }
    }
    f.globalAlpha = 1;
  }

  // ---------- Main loop ----------
  let start = 0, prev = 0, lastMeasure = 0;
  function frame(now) {
    if (stopped) return;
    if (!start) { start = prev = now; }
    const dt = Math.min(0.05, (now - prev) / 1000);
    const t = (now - start) / 1000;
    prev = now;

    if (now - lastMeasure > 500) { measure(); lastMeasure = now; }

    drawBackground(t, dt);
    updateButterfly(t, dt);
    updateTrail(t, dt);

    f.clearRect(0, 0, W, H);
    f.globalCompositeOperation = 'lighter';
    drawTrail(t);
    drawSparks(t);
    drawButterfly();
    f.globalCompositeOperation = 'source-over';

    rafId = requestAnimationFrame(frame);
  }

  window.addEventListener('resize', resize);
  document.fonts?.ready.then(() => { if (!stopped) measure(); });
  resize();
  [BF.x, BF.y] = perch(0);
  BF.px = BF.x; BF.py = BF.y;
  rafId = requestAnimationFrame(frame);

  return () => {
    stopped = true;
    cancelAnimationFrame(rafId);
    window.removeEventListener('resize', resize);
  };
}
