/*
  Tremor backgrounds
  <tremor-bg scene="archive"></tremor-bg>    a mirror ball made of each season's photos, inside a dial that turns as the page scrolls
  <tremor-bg scene="sponsors"></tremor-bg>   one push starts a tremor: a run of giant dominoes, each carrying a sponsor, falls as the page scrolls

  Archive page:
    data-tremor-season="1" … "8"      on each season's section. The ball and the dial follow them. "9" triggers the eclipse.
    data-tremor-photos="/photos/1/"   on the same section: the folder with sheet.jpg and 01.jpg, 02.jpg, …
    data-tremor-count="24"            on the same section: how many photos are in that folder

  Sponsors page:
    data-tremor-group="1" "2" …       on each group's section, biggest sponsor first. A group with one sponsor gets a giant slab.
                                      One more section after the last group shows the blank slab that is still standing.
    data-tremor-photos="/sponsors/1/" on the same section: the folder with sheet.jpg and 01.jpg, 02.jpg, …
    data-tremor-name="Brand"          on each sponsor inside the section, in the same order as the pictures. Tapping it opens the sponsor.
    data-tremor-line="What they do"   on the same element, optional
    data-tremor-link="https://…"      on the same element, optional
    data-tremor-each="2"              on the section, if every sponsor has a logo and then a picture. Without it the lower half shows pips.

  Both:
    data-tremor-list="/a.jpg /b.jpg"  on a section, instead of data-tremor-photos: each picture's own address, separated by spaces.
                                      (Added for the Tremor site, together with the lines marked "Tremor site": keep them when this file is replaced.)
    data-tremor-open="1"              on a button: opens that season's album, or that group's logos
    data-tremor-header                on the page's heading block. The scene keeps clear of it.

  Plain WebGL, no libraries.
*/
(() => {
  if (typeof window === 'undefined' || customElements.get('tremor-bg')) return;

  const here = document.currentScript && document.currentScript.src;
  const ASSETS = here ? here.replace(/[^/]*$/, '') + 'assets/' : '/tremor-bg/assets/';
  const TAU = Math.PI * 2;
  const STEP = TAU / 9;                    // nine seasons share one full turn of the dial, 40 degrees each
  const RING = [1.12, 1.38];               // the dial's inner and outer edge, in ball radii
  const ROWS = [6, 10, 12, 10, 6];         // photo tiles in each ring of the ball, bottom to top
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
  const MARKS = '[data-tremor-season],[data-tremor-group]';
  const number = (el) => +(el.getAttribute('data-tremor-season') || el.getAttribute('data-tremor-group')) || 0;

  /* ---------- shaders ---------- */

  const QUAD = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';

  const SCENE = `
precision highp float;
uniform vec2 uRes, uPar;
uniform vec4 uMoon;                 // centre x, centre y, radius (device px), star rotation
uniform mat3 uBody;                 // turns the view into the moon's own frame
uniform vec3 uSun, uSunB, uEyeB;    // light direction in view, then light and eye in the moon's frame
uniform vec4 uRip;                  // touch ripple: x, y, radius, strength
uniform vec4 uDial;                 // opacity, rotation, pointer angle, portrait
uniform vec4 uGlow;                 // corona, bead angle, bead strength, exposure
uniform float uT, uScene;
uniform sampler2D tMoon, tCorona, tNebula, tDial;
uniform mat3 uSpin;                 // turns the view into the photo ball's frame
uniform vec4 uBall;                 // tiles on, flip from set A to set B, A loaded, B loaded
uniform vec4 uPick;                 // touched tile: column, row, strength; then light spots on the sky
uniform vec2 uRows;                 // rows of pictures in each sheet
uniform sampler2D tA, tB, tMap;
const float TAU = 6.2831853, RI = ${RING[0].toFixed(3)}, RO = ${RING[1].toFixed(3)}, ROW = .5235988;

float band(float x, float c, float w){ return 1. - smoothstep(0., w, abs(x - c)); }
float perRow(float row){ row = abs(row); return row < .5 ? 12. : row < 1.5 ? 10. : 6.; }

// the tile a direction falls on: its column and row, the place inside it (-.5 to .5) and the way it faces
void tileAt(vec3 d, out vec2 id, out vec2 at, out vec3 c){
  float v = asin(clamp(d.y, -1., 1.)) / ROW, row = clamp(floor(v + .5), -2., 2.), n = perRow(row);
  float off = n == 10. ? .5 : 0., u = atan(d.x, d.z) / TAU * n + off, col = floor(u + .5);
  float lon = (col - off) / n * TAU, lat = row * ROW;
  at = vec2(u - col, v - row); id = vec2(mod(col + .5, n) - .5, row + 2.);
  c = vec3(sin(lon) * cos(lat), sin(lat), cos(lon) * cos(lat));
}
vec3 photo(sampler2D t, float i, float rows, vec2 at){
  vec2 cell = vec2(mod(i + .5, 8.) - .5, floor((i + .5) / 8.));
  return pow(texture2D(t, (cell + .5 + vec2(at.x, -at.y) * .985) / vec2(8., rows)).rgb, vec3(2.2));
}

void main(){
  vec2 p = gl_FragCoord.xy;

  // a tap sends a tremor through everything
  vec2 rv = p - uRip.xy; float rd = length(rv) + 1e-3, rw = .042 * max(uRes.x, uRes.y);
  float wave = uRip.w * exp(-pow((rd - uRip.z) / rw, 2.));
  p -= rv / rd * wave * sin((rd - uRip.z) / rw * 3.) * rw * .16;

  vec2 q = (p - uMoon.xy) / uMoon.z;
  float r = length(q), a = atan(q.y, q.x), px = 1. / uMoon.z;
  vec2 rad = q / max(r, 1e-4);
  vec2 l2 = normalize(uSun.xy + vec2(0., 1e-3));
  float toward = dot(rad, l2), behind = smoothstep(.1, 1., -uSun.z);

  /* sky */
  float L = max(uRes.x, uRes.y);
  vec2 c = (p - .5 * uRes) / L, uv = c * .90 + vec2(.5 + .10 * uDial.w, .5) + uPar;
  float n = texture2D(tNebula, vec2(uv.x, 1. - uv.y)).r; n *= n;
  vec2 e = p / uRes;
  float edge = smoothstep(.16, .78, length((e - vec2(.5, .46)) * vec2(1.15, .95)));
  n *= mix(.10, 1., edge) * mix(1., .38, uScene);
  vec3 col = vec3(.00002, .00011, .00048) + vec3(.00002, .00012, .00058) * e.y;
  col += n * vec3(.004, .020, .060) + n * n * vec3(.05, .15, .30);

  /* light spots thrown on the sky by the turning ball */
  float out1 = max(r - 1., 0.), side = .5 + .5 * toward;
  if (uPick.w > .002 && r > 1.) {
    vec3 d = uSpin * normalize(vec3(q, -1.5));
    float v = asin(clamp(d.y, -1., 1.)) / .15, row = floor(v), n = max(4., floor(42. * cos((row + .5) * .15))), u = atan(d.x, d.z) / TAU * n, cell = floor(u);
    float rnd = texture2D(tMap, (vec2(mod(cell * 3. + row * 5. + 800., 6.), mod(row + 40., 2.) + 1.) + .5) / vec2(16., 8.)).b;
    vec2 g = abs(vec2(u - cell, v - row) - .5);
    col += (1. - smoothstep(.10, .24, max(g.x, g.y) * .6 + length(g) * .4)) * smoothstep(.45, 1., rnd) * exp(-out1 * .55) * uPick.w * vec3(.008, .031, .078);
  }

  /* halo around the moon */
  float halo = exp(-out1 * 26.) * .42 * pow(side, 4.) + exp(-out1 * 8.) * .13 * pow(side, 3.) + exp(-out1 * 2.6) * .012 * side * side;
  col += halo * mix(.20, 1.5, behind) * (1. - uGlow.x) * vec3(.26, .60, 1.10);
  col += exp(-out1 * 1.5) * vec3(.00012, .0011, .0040) * (1. - .5 * uScene);

  /* the dial: a brushed steel ring, engraved with the nine seasons */
  if (uDial.x > .002 && r > RI - .03 && r < RO + .03) {
    float m = smoothstep(RI - px, RI + px, r) * (1. - smoothstep(RO - px, RO + px, r));
    float v = (r - RI) / (RO - RI), u = (uDial.y - a) / TAU + .5 / 9.;
    float dv = 1.1 * px / (RO - RI), du = 1.1 * px / (r * TAU);
    float h = texture2D(tDial, vec2(u, v)).r;
    float hv = texture2D(tDial, vec2(u, v + dv)).r - texture2D(tDial, vec2(u, v - dv)).r;
    float hu = texture2D(tDial, vec2(u + du, v)).r - texture2D(tDial, vec2(u - du, v)).r;
    vec2 slope = rad * hv + vec2(rad.y, -rad.x) * hu;
    float sheen = pow(max(toward, 0.), 10.) + .42 * pow(max(-toward, 0.), 14.) + .20 * pow(side, 2.);
    // the moon's own shadow falls across the ring
    vec3 X = vec3(q, -.34); float t = max(0., -dot(X, uSun));
    float lit = mix(1., smoothstep(.90, 1.22, length(X + uSun * t)), step(1e-4, t));
    float power = mix(.42, 1., smoothstep(-.95, .1, uSun.z)) * mix(.30, 1., lit);
    sheen *= .72 + .56 * texture2D(tCorona, vec2(fract(v * 2.7 + .13), .35)).r;      // fine brushing
    vec3 steel = vec3(.0005, .0013, .0028) + sheen * power * vec3(.009, .024, .048);
    vec3 silver = vec3(.016, .030, .050) + sheen * power * vec3(.52, .68, .84);
    vec3 ring = mix(steel, silver, h * .92);
    float bevel = dot(slope, l2);
    ring += max(bevel, 0.) * (.05 + sheen * power) * vec3(.55, .74, .95);
    ring *= 1. - .55 * max(-bevel, 0.);
    float ch = band(r, RO - .008, .007 + px), ci = band(r, RI + .008, .007 + px);
    ring += ch * (.035 + 1.0 * power * pow(max(toward, 0.), 3.)) * vec3(.62, .82, 1.);
    ring += ci * (.030 + .62 * power * pow(max(-toward, 0.), 3.) + .10 * power * side) * vec3(.62, .82, 1.);
    float da = mod(a - uDial.z + TAU * 1.5, TAU) - TAU * .5, on = exp(-pow(da / .17, 2.));
    ring += on * (h * vec3(.42, .92, 1.15) * .95 + vec3(.004, .016, .028));
    col = mix(col, ring, m * uDial.x);
  }

  /* corona */
  if (uGlow.x > .002 && r > .985) {
    float R = max(r, 1.), v = pow(clamp((R - 1.) / 3., 0., 1.), .6667);
    float u = fract(a / TAU) * (1536. / 1537.) + .5 / 1537.;
    float s = texture2D(tCorona, vec2(u, v)).r;
    float s2 = texture2D(tCorona, vec2(u, clamp(v * (1. + .022 * sin(uT * .21 + a * 3.)), 0., 1.))).r;
    s = mix(s, s2, .5); s *= s * 1.35;
    float breathe = 1. + .07 * sin(uT * .5 + a * 2.) + .05 * sin(uT * .31 - a * 5. + R * 2.);
    float I = (1.15 * pow(R, -8.) + .58 * pow(R, -2.75)) * pow(s, 1.45) * breathe * smoothstep(4., 1.9, R);
    I += exp(-out1 * 34.) * .9 + exp(-out1 * 5.) * .05;
    I *= smoothstep(.985, 1.004, r);
    col += uGlow.x * I * vec3(.17, .52, 1.18);
    col += uGlow.x * I * I * vec3(.66, .74, .62);
  }

  /* moon, or the photo ball in its place */
  if (r < 1. + 2. * px) {
    float z = sqrt(max(0., 1. - r * r)); vec3 V = vec3(q / max(1., r), z), face = vec3(0.);
    if (min(uBall.x, min(uBall.z, uBall.w)) < .999) {
      vec3 P = uBody * V;
      float kz = 1. / (1. + max(P.z, -.6)), k = sqrt(2. * kz);
      vec3 t = texture2D(tMoon, vec2(P.x, -P.y) * k * .3263570 + .5).rgb;
      vec2 g = (t.rg * 255. - 127.5) / 127.5; g *= abs(g) * .7 * 1.55;
      vec3 N = normalize(P - g.x * vec3(1. - P.x * P.x * kz, -P.x * P.y * kz, -P.x) - g.y * vec3(-P.x * P.y * kz, 1. - P.y * P.y * kz, -P.y));
      float m0 = max(dot(N, uSunB), 0.), mg = dot(P, uSunB), mu = max(dot(N, uEyeB), .06);
      float al = pow(t.b * 1.02 + .02, 1.55), day = smoothstep(-.03, .10, mg);
      face = al * (.62 * 2. * m0 / (m0 + mu) + .62 * m0) * day * vec3(.80, .90, 1.) * .80;
      face += (.30 + .70 * z) * al * mix(.26, 1., behind) * (1. - day * .9) * vec3(.010, .034, .076) * mix(1., .30, uGlow.x);
      face += pow(1. - z, 5.) * pow(side, 3.) * behind * (1. - uGlow.x) * vec3(.16, .34, .55);
    }
    if (uBall.x > .002) {
      vec2 id, at; vec3 c1, d = uSpin * V; tileAt(d, id, at, c1);
      vec3 nf = c1 * uSpin; vec4 m = texture2D(tMap, (id + .5) / vec2(16., 8.));
      float ia = floor(m.r * 255. + .5), ib = floor(m.g * 255. + .5), wait = .74 * (.5 - .5 * nf.y) + .26 * m.b;
      // between two seasons every tile turns over, top of the ball first
      float f = clamp(uBall.y * 1.9 - wait * .9, 0., 1.); f = f * f * (3. - 2. * f);
      float open = max(abs(cos(3.14159 * f)), .03), second = step(.5, f), wide = TAU / perRow(id.y - 2.) * cos(asin(clamp(d.y, -1., 1.)));
      vec2 pt = vec2(at.x / open, at.y), hs = vec2(.5 * wide, .5 * ROW), w = vec2(pt.x * wide, at.y * ROW), k = abs(w) - hs + .054;
      float sd = length(max(k, 0.)) + min(max(k.x, k.y), 0.) - .036, aa = 1.3 * px / max(z, .12), tile = 1. - smoothstep(-aa, aa, sd);
      float idx = mix(ia, ib, second), got = clamp(mix(uBall.z, uBall.w, second) * 1.9 - wait * .9, 0., 1.);
      vec3 pic = face;
      if (idx < 254.5 && got > .001) pic = mix(face, second > .5 ? photo(tB, ib, uRows.y, pt) : photo(tA, ia, uRows.x, pt), got);
      float on = uPick.z * step(abs(id.x - uPick.x) + abs(id.y - uPick.y), .4);
      vec3 ball = pic * (.13 + 1.02 * pow(z, .62)) * (1. + .45 * on);
      ball = mix(ball, dot(ball, vec3(.25, .60, .15)) * vec3(.50, .84, 1.30), .42 * (1. - smoothstep(.1, .8, z)));          // edges cool down into the scene
      vec3 nm = normalize(mix(nf, V, .24));
      ball += pow(max(dot(nm, vec3(-.214, .371, .904)), 0.), 240.) * smoothstep(.9, -.2, pt.x + .5 - pt.y) * vec3(.10, .17, .24) * got;      // a glint slides over each tile as it catches the light
      ball += (.5 + pt.y) * (.5 - pt.x) * vec3(.010, .015, .022) * got;
      float rimT = smoothstep(aa * 2. + .007, 0., abs(sd + .007));
      ball += rimT * (.22 + .78 * max(dot(normalize(w + 1e-4), vec2(-.42, .91)), 0.)) * mix(vec3(.050, .100, .150), vec3(.5, 1., 1.2), on);
      vec3 gap = vec3(.0010, .0026, .0058) + pow(side, 3.) * pow(1. - z, 2.) * vec3(.05, .13, .24);
      ball = mix(gap, ball, tile);
      ball += pow(1. - z, 3.6) * pow(side, 2.4) * (1. - uGlow.x) * vec3(.16, .42, .78);
      face = mix(face, ball, uBall.x);
    }
    col = mix(col, face, 1. - smoothstep(1. - px, 1. + px, r));
  }

  /* diamond ring */
  if (uGlow.z > .002) {
    vec2 b = q - 1.004 * vec2(cos(uGlow.y), sin(uGlow.y)); float d = length(b);
    float f = 2.4 * exp(-d * 24.) + .34 * exp(-d * 7.5) + .035 * exp(-d * 2.4) * step(1., r);
    f += .50 * exp(-abs(b.y) * 120.) * exp(-abs(b.x) * 6.5) + .30 * exp(-abs(b.x) * 130.) * exp(-abs(b.y) * 6.5);
    col += uGlow.z * f * vec3(.50, .82, 1.15);
  }

  col += wave * vec3(.002, .013, .034);
  col = 1. - exp(-col * uGlow.w * 1.55);
  col = pow(col, vec3(1. / 2.2));
  float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  gl_FragColor = vec4(col + (noise - .5) * 1.6 / 255., 1.);
}`;

  const STAR_V = `
attribute vec4 s;                   // x, y (0..1 across the sky), size, twinkle phase
uniform vec2 uRes, uPar; uniform vec4 uMoon, uRip, uDial, uGlow; uniform float uT, uPx, uScene;
varying float vB, vF;
void main(){
  float L = max(uRes.x, uRes.y) * 1.5, a = uMoon.w, depth = .4 + s.z;
  vec2 v = (s.xy - .5) * L; v = vec2(cos(a) * v.x - sin(a) * v.y, sin(a) * v.x + cos(a) * v.y);
  vec2 p = v + .5 * uRes - uPar * L * depth * 1.6;
  vec2 rv = p - uRip.xy; float rd = length(rv) + 1., rw = .042 * max(uRes.x, uRes.y);
  p += rv / rd * uRip.w * exp(-pow((rd - uRip.z) / rw, 2.)) * rw * .35;
  float r = length(p - uMoon.xy) / uMoon.z;
  float hide = step(r, 1.02) + step(${(RING[0] - .01).toFixed(3)}, r) * step(r, ${(RING[1] + .01).toFixed(3)}) * step(.5, uDial.x);
  hide += uGlow.x * smoothstep(3.2, 1.4, r);
  vF = step(.93, s.z);
  vB = (vF > .5 ? .95 : .16 + .72 * s.z * s.z) * (.80 + .20 * sin(uT * (.5 + s.z) + s.w)) * clamp(1. - hide, 0., 1.) * mix(1., .7, uScene);
  gl_PointSize = uPx * (vF > .5 ? 13. : 1.5 + 1.5 * s.z * s.z);
  gl_Position = vec4(p / uRes * 2. - 1., 0., 1.);
}`;

  const STAR_F = `
precision mediump float; varying float vB, vF;
void main(){
  vec2 d = gl_PointCoord * 2. - 1.; float r = length(d), f;
  if (vF > .5) f = exp(-r * 13.) * 1.5 + exp(-abs(d.x) * 34.) * exp(-abs(d.y) * 4.5) * .55 + exp(-abs(d.y) * 34.) * exp(-abs(d.x) * 4.5) * .55;
  else f = exp(-r * r * 2.6);
  f *= smoothstep(1., .75, max(abs(d.x), abs(d.y)));
  gl_FragColor = vec4(vec3(.74, .90, 1.) * f * vB, 1.);
}`;

  /* ---------- the dial's engraving, drawn once at the size the screen needs ---------- */

  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'];
  const ADV = { I: .40, V: .86, X: .84 };

  function poly(g, pts) { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); }
  function glyph(g, ch) {                  // capitals one unit tall, baseline at 0, centred on x
    const serif = (x, y, w) => poly(g, [[x - w, y - .035], [x + w, y - .035], [x + w, y + .035], [x - w, y + .035]]);
    if (ch === 'I') { poly(g, [[-.09, .02], [.09, .02], [.09, .98], [-.09, .98]]); serif(0, .035, .18); serif(0, .965, .18); }
    if (ch === 'V') { poly(g, [[-.40, .97], [-.19, .97], [.07, .20], [0, 0]]); poly(g, [[.24, .97], [.34, .97], [.05, 0], [-.05, 0], [-.02, .17]]); serif(-.29, .965, .17); serif(.29, .965, .14); }
    if (ch === 'X') { poly(g, [[-.36, .97], [-.14, .97], [.37, .03], [.15, .03]]); poly(g, [[.22, .97], [.32, .97], [-.24, .03], [-.34, .03]]); serif(-.25, .965, .17); serif(.27, .965, .13); serif(-.29, .035, .13); serif(.26, .035, .17); }
  }

  function drawDial(width) {
    const W = width, H = 256, [RI, RO] = RING, c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff';
    const at = (theta, v, draw) => {       // draw in moon-radius units, clockwise along the ring, y pointing outwards
      const r = RI + v * (RO - RI), x = (theta / TAU + .5 / 9) % 1 * W;
      for (const o of [-W, 0, W]) { g.save(); g.translate(x + o, v * H); g.scale(W / (TAU * r), H / (RO - RI)); draw(); g.restore(); }
    };
    const line = (v, w, alpha) => { g.globalAlpha = alpha; g.fillRect(0, (v - w / 2) * H, W, w * H); g.globalAlpha = 1; };
    line(.095, .010, .75); line(.665, .010, .75); line(.930, .008, .55);

    for (let i = 0; i < 180; i++) {        // fine scale, 20 marks to a season
      const k = i % 20, major = k % 5 === 0;
      if (k <= 1 || k >= 19) continue;     // room for the phase medallion
      g.globalAlpha = major ? .95 : .55;
      at(i * TAU / 180, major ? .765 : .735, () => g.fillRect(major ? -.0026 : -.0016, major ? -.026 : -.017, major ? .0052 : .0032, major ? .052 : .034));
    }
    g.globalAlpha = 1;

    ROMAN.forEach((word, i) => {
      const theta = (i + 1) * STEP, size = .108;
      at(theta, .38, () => {
        const total = [...word].reduce((s, ch) => s + ADV[ch], 0); let x = -total / 2;
        g.scale(size, size); g.translate(0, -.5);
        for (const ch of word) { g.save(); g.translate(x + ADV[ch] / 2, 0); glyph(g, ch); g.restore(); x += ADV[ch]; }
      });
      at(theta + STEP / 2, .38, () => {    // four-point star between seasons, as in the Tremor mark
        g.globalAlpha = .8; const s = .036, t = .0065;
        poly(g, [[0, s], [t, t], [s, 0], [t, -t], [0, -s], [-t, -t], [-s, 0], [-t, t]]); g.globalAlpha = 1;
      });
      at(theta, .80, () => {               // each season's moon, in small
        const R = .030, f = (i + 1) * STEP, k = Math.cos(f), right = Math.sin(f) >= 0 ? 1 : -1;
        g.globalAlpha = .30; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill(); g.globalAlpha = 1;
        g.lineWidth = .0042; g.strokeStyle = '#fff'; g.beginPath(); g.arc(0, 0, R + .0045, 0, TAU); g.stroke();
        if (i === 8) return;
        g.beginPath();
        for (let j = 0; j <= 24; j++) { const y = -1 + j / 12; g.lineTo(right * Math.sqrt(1 - y * y) * R, y * R); }
        for (let j = 24; j >= 0; j--) { const y = -1 + j / 12; g.lineTo(right * k * Math.sqrt(1 - y * y) * R, y * R); }
        g.fill();
      });
    });
    return c;
  }

  /* ---------- where each photo sits on the ball ---------- */

  const TILES = [];
  ROWS.forEach((n, j) => {
    for (let i = 0; i < n; i++) {
      const lat = (j - 2) * Math.PI / 6, lon = (i - (n === 10 ? .5 : 0)) / n * TAU;
      TILES.push({ i, j, v: [Math.sin(lon) * Math.cos(lat), Math.sin(lat), Math.cos(lon) * Math.cos(lat)] });
    }
  });
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  // every photo gets a tile near the middle rings first; repeats never sit next to their twin if that can be avoided
  function arrange(count, seed) {
    let s = seed * 7919 + 17; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const used = Array.from({ length: count }, () => []), out = new Map();
    const order = TILES.map((t) => [(t.j % 4 === 0 ? 10 : 0) + rnd(), t]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    for (const t of order) {
      let best = 0, top = -1e9;
      for (let p = 0; p < count; p++) {
        const far = used[p].length ? Math.min(...used[p].map((v) => 1 - dot(v, t.v))) : 2, k = Math.min(far, 1.1) * 4 - used[p].length + rnd() * .15;
        if (k > top) { top = k; best = p; }
      }
      used[best].push(t.v); out.set(t.j * 16 + t.i, best);
    }
    return out;
  }

  /* ---------- the album: all photos of a season, then one at a time ---------- */

  const Album = {
    build() {
      const host = document.createElement('div'); this.host = host; const root = host.attachShadow({ mode: 'open' });
      root.innerHTML = `<style>
        dialog{width:100vw;height:100vh;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;background:rgba(1,4,10,.97);color:#f4faff;font:inherit;overflow:hidden}
        dialog[open]{display:grid;grid-template-rows:auto minmax(0,1fr)}
        dialog::backdrop{background:rgba(0,3,10,.7)}
        .bar{display:flex;align-items:center;gap:12px;padding:calc(10px + env(safe-area-inset-top,0px)) 14px 10px}
        h2{margin:0;font-size:21px;line-height:1.2}p{margin:0;color:#c9dbe4;font-size:16px;font-variant-numeric:tabular-nums}
        button{font:inherit;color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}
        button:focus-visible{outline:2px solid #9de9fe;outline-offset:2px}
        .bar div{flex:1;min-width:0;display:flex;flex-wrap:wrap;align-items:baseline;gap:0 12px}.all,.x{flex:none;min-height:44px;padding:0 16px;border-radius:999px;border:1px solid rgba(157,233,254,.42);background:none;font-size:16px}
        .x{width:44px;padding:0;display:grid;place-items:center}
        .wall{display:grid;gap:6px;align-content:start;grid-template-columns:repeat(auto-fill,minmax(min(30%,172px),1fr));padding:4px 14px 32px;overflow-y:auto;overscroll-behavior:contain}
        .wall button{aspect-ratio:1;padding:0;border:0;border-radius:10px;background:#06101c no-repeat}
        .wall.named{gap:18px 12px;grid-template-columns:repeat(auto-fill,minmax(min(42%,190px),1fr))}.wall.named button{aspect-ratio:auto;background:none;text-align:left}
        .wall i{display:block;aspect-ratio:1;border-radius:16px;background:#06101c no-repeat}.wall b{display:block;margin-top:9px;font-weight:600;font-size:16px;line-height:1.3}.wall small{display:block;color:#c9dbe4;font-size:15px;line-height:1.35}
        .reel{display:flex;overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;overscroll-behavior:contain;scrollbar-width:none}
        .reel::-webkit-scrollbar{display:none}
        figure{flex:0 0 100%;min-width:0;height:100%;margin:0;padding:4px 12px calc(20px + env(safe-area-inset-bottom,0px));box-sizing:border-box;display:grid;grid-template:minmax(0,1fr)/minmax(0,1fr);place-items:center;scroll-snap-align:center;scroll-snap-stop:always}
        img{max-width:100%;max-height:100%;border-radius:14px;opacity:0;transition:opacity .25s}img.on{opacity:1}
        figure.named{grid-template-rows:auto auto;align-content:center;gap:18px}figure.named img{max-height:calc(100vh - 200px);max-height:calc(100dvh - 200px)}figure a{display:grid;place-items:center;min-height:50px;padding:0 26px;border-radius:999px;background:linear-gradient(100deg,#fff,#bbeafe 52%,#43c5fc);color:#03101d;font-size:16px;font-weight:600;text-decoration:none}figure a:focus-visible{outline:2px solid #fff;outline-offset:3px}
        .go{position:absolute;top:50%;width:52px;height:52px;border-radius:50%;border:1px solid rgba(157,233,254,.42);background:rgba(2,7,15,.8);display:none;place-items:center}
        .prev{left:18px}.next{right:18px}
        [data-mode=wall] .reel,[data-mode=reel] .wall,[data-mode=wall] .all,.all[hidden]{display:none}
        @media (hover:hover){[data-mode=reel] .go{display:grid}}
        @media (prefers-reduced-motion:reduce){img{transition:none}}
      </style><dialog aria-labelledby="t"><div class="bar"><div><h2 id="t"></h2><p aria-live="polite"></p></div><button class="all"></button><button class="x" aria-label="Close"><svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 3l12 12M15 3L3 15"/></svg></button></div>
        <div class="wall"></div><div class="reel"></div>
        <button class="go prev" aria-label="Previous photo"><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12.5 4L6.5 10l6 6"/></svg></button><button class="go next" aria-label="Next photo"><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7.5 4l6 6-6 6"/></svg></button></dialog>`;
      document.body.append(host);
      const $ = (q) => root.querySelector(q); Object.assign(this, { box: $('dialog'), title: $('h2'), note: $('p'), wall: $('.wall'), reel: $('.reel'), all: $('.all') });
      $('.x').onclick = () => this.box.close(); $('.all').onclick = () => this.mode('wall');
      $('.prev').onclick = () => this.step(-1); $('.next').onclick = () => this.step(1);
      this.box.onkeydown = (e) => { if (this.box.dataset.mode === 'reel' && /^Arrow(Left|Right)$/.test(e.key)) { e.preventDefault(); this.step(e.key === 'ArrowRight' ? 1 : -1); } };
      this.box.onclose = () => { document.documentElement.style.overflow = this.keep || ''; this.reel.textContent = ''; if (this.done) this.done(); };
      this.wall.onclick = (e) => { const b = e.target.closest('button'); if (b) this.mode('reel', +b.dataset.i); };
      this.reel.addEventListener('scroll', () => { const i = Math.round(this.reel.scrollLeft / (this.reel.clientWidth || 1)); if (i !== this.at && this.box.dataset.mode === 'reel') this.look(i); }, { passive: true });
      new ResizeObserver(() => { if (this.box.open && this.box.dataset.mode === 'reel') this.reel.scrollLeft = this.at * this.reel.clientWidth; }).observe(this.reel);
    },
    show(set, index, origin, done) {
      if (!this.host || !this.host.isConnected) this.build();
      const named = set.items.length > 0, esc = (t) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
      this.set = set; this.done = done; this.title.textContent = set.title; this.all.textContent = named ? 'All logos' : 'All photos'; this.all.hidden = set.items.length === 1; this.wall.classList.toggle('named', named);
      const rows = Math.ceil(set.count / 8);
      this.wall.innerHTML = named ? set.items.map((x, i) => `<button data-i="${i * set.each}"><i></i><b>${esc(x.name)}</b>${x.line ? `<small>${esc(x.line)}</small>` : ''}</button>`).join('')
        : Array.from({ length: set.count }, (_, i) => `<button data-i="${i}" aria-label="Open photo ${i + 1} of ${set.count}"></button>`).join('');
      [...this.wall.children].forEach((el) => {
        const i = +el.dataset.i, b = named ? el.firstChild : el;
        b.style.backgroundImage = `url("${set.sheet ? set.dir + 'sheet.jpg' : set.url(i)}")`;
        if (set.sheet) { b.style.backgroundSize = `800% ${rows * 100}%`; b.style.backgroundPosition = `${(i % 8) / 7 * 100}% ${rows > 1 ? Math.floor(i / 8) / (rows - 1) * 100 : 0}%`; } else b.style.backgroundSize = 'cover';
      });
      this.reel.innerHTML = Array.from({ length: set.count }, (_, i) => { const x = this.item(i); return `<figure${x && x.link ? ' class="named"' : ''}><img alt="" draggable="false">${x && x.link ? `<a href="${esc(x.link)}" target="_blank" rel="noopener">Visit website</a>` : ''}</figure>`; }).join('');
      this.keep = document.documentElement.style.overflow; document.documentElement.style.overflow = 'hidden';
      this.box.showModal(); this.mode(index == null && set.items.length !== 1 ? 'wall' : 'reel', index || 0);
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        this.box.style.transformOrigin = origin ? `${origin[0]}px ${origin[1]}px` : '50% 70%';
        this.box.animate([{ transform: `scale(${origin ? .28 : .94})`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' });
      }
    },
    item(i) { return this.set.items[Math.floor(i / this.set.each)]; },
    mode(name, i = this.at) {
      this.box.dataset.mode = name; const n = this.set.count;
      if (name === 'wall') { const k = this.set.items.length; this.title.textContent = this.set.title; this.note.textContent = ''; const b = this.wall.children[Math.floor((i || 0) / (k ? this.set.each : 1))]; if (b) b.scrollIntoView({ block: 'nearest' }); return; }
      this.reel.scrollLeft = i * this.reel.clientWidth; this.look(i);
    },
    look(i) {
      const x = this.item(i); this.at = i; if (x) this.title.textContent = x.name; this.note.textContent = x ? x.line : ''; // Tremor site: no photo count shown
      for (const k of [i, i + 1, i - 1]) {
        const img = this.reel.children[k] && this.reel.children[k].firstChild; if (!img || img.src) continue;
        img.onload = () => img.classList.add('on'); const y = this.item(k); img.alt = y ? `${y.name}, ${k % this.set.each ? 'picture' : 'logo'}` : `${this.set.title}, photo ${k + 1} of ${this.set.count}`; img.src = this.set.url(k);
      }
    },
    step(d) { const i = clamp(this.at + d, 0, this.set.count - 1); this.reel.scrollTo({ left: i * this.reel.clientWidth, behavior: 'smooth' }); },
  };

  /* ---------- the sponsors page: one push starts a tremor ---------- */

  const AIR = `
precision highp float;
uniform vec3 uEye, uSun, uKey;        // camera, the eclipse, the soft light behind the camera
uniform float uT, uPx;
uniform vec4 uWave[4];                // tremors running through the floor: x, z, radius, strength
uniform sampler2D tCorona, tNebula;
const float DISC = .083;
float rnd(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// the eclipse, its light in the haze, clouds and stars; blur is for what the floor and the metal reflect
vec3 sky(vec3 d, float blur){
  vec3 side = normalize(cross(uSun, vec3(0., 1., 0.))), up = cross(side, uSun); float f = dot(d, uSun);
  float az = atan(d.x, -d.z), h = max(d.y, 0.);
  vec3 c = mix(vec3(.0014, .0044, .0104), vec3(.0003, .0008, .0022), smoothstep(0., .45, h));
  float n = texture2D(tNebula, vec2(.5 + az * .30, .96 - h * .95)).r; c += n * n * vec3(.022, .064, .126) * (.35 + .65 * smoothstep(.02, .30, h));
  float near = max(f, 0.), clear = 1.; c += (pow(near, 90.) * .10 + pow(near, 14.) * .016) * vec3(.34, .68, 1.10) + exp(-h * 16.) * pow(near, 5.) * vec3(.010, .030, .058);
  if (f > 0.) {
    vec2 q = vec2(dot(d, side), dot(d, up)) / f / DISC; float r = length(q), a = atan(q.y, q.x), R = max(r, 1.);
    clear = smoothstep(1., 1.5, r);
    if (r < 4.6) {
      float s = .56;
      if (blur < .5) { float u = fract(a / 6.2831853) * (1536. / 1537.) + .5 / 1537., v = pow(clamp((R - 1.) / 3., 0., 1.), .6667); s = texture2D(tCorona, vec2(u, v)).r; s = mix(s, texture2D(tCorona, vec2(u, clamp(v * (1. + .022 * sin(uT * .21 + a * 3.)), 0., 1.))).r, .5); s *= s * 1.35; }
      float I = (1.15 * pow(R, -8.) + .60 * pow(R, -2.5)) * pow(s, 1.45) * smoothstep(4.6, 2., R) * (1. + .06 * sin(uT * .5 + a * 2.)) + exp(-(R - 1.) * 30.) * .9 + exp(-(R - 1.) * 4.) * .06;
      float e = mix(.012, .10, blur); I *= smoothstep(1. - e, 1. + e, r);
      c = mix(c, vec3(.0006, .0012, .0026), 1. - smoothstep(1. - e, 1. + e, r)); c += I * vec3(.20, .54, 1.15) + I * I * vec3(.70, .76, .62);
      vec2 b = q - 1.004 * vec2(.62, .785); float k = length(b); c += (2.2 * exp(-k * 20.) + .30 * exp(-k * 6.) + .03 * exp(-k * 2.)) * vec3(.55, .84, 1.12) * smoothstep(.9, 1.05, max(r, blur));
    }
  }
  if (blur < .5) { vec2 g = vec2(az, asin(clamp(d.y, -1., 1.))) * 46., id = floor(g), w = fract(g) - .5; float s = rnd(id); if (s > .90) { vec2 o = vec2(rnd(id + 7.) - .5, rnd(id + 13.) - .5) * .7; float m = (s - .90) * 10.; c += exp(-dot(w - o, w - o) * mix(900., 260., m * m)) * (.15 + .85 * m * m * m) * (.8 + .2 * sin(uT * (1. + m * 2.) + s * 90.)) * vec3(.55, .72, .90) * smoothstep(.0, .10, d.y) * clear; } }
  return c;
}
// what far things fade into
vec3 haze(vec3 d){ float near = max(dot(normalize(vec3(d.x, .0, d.z)), normalize(vec3(uSun.x, 0., uSun.z))), 0.); float n = texture2D(tNebula, vec2(.5 + atan(d.x, -d.z) * .30, .96)).r; return vec3(.0014, .0044, .0104) + n * n * vec3(.0077, .0224, .0440) + pow(near, 5.) * vec3(.010, .030, .058) + (pow(near, 90.) * .05 + pow(near, 14.) * .010) * vec3(.34, .68, 1.10); }
// polished stone: pale and black squares, thin silver joints, and the light of a passing tremor
vec3 stone(vec3 p, vec3 d, float t, out float F, out vec3 N){
  vec2 u = p.xz / 2.4, e = abs(fract(u) - .5); float foot = uPx * t / max(-d.y, .02) / 2.4, w = .0045 + foot * .8;
  float sq = mod(floor(u.x) + floor(u.y), 2.), far = smoothstep(.55, .10, foot), joint = smoothstep(.5 - w, .5 - w * .15, max(e.x, e.y)) * min(1., .0075 / w);
  float vein = texture2D(tNebula, abs(fract(p.xz * .052 + sq * .23) * 2. - 1.)).r, pale = mix(.5, sq, far); N = vec3(0., 1., 0.);
  vec3 c = mix(vec3(.0003, .0006, .0012), vec3(.0036, .0056, .0088), pale) * (.55 + 1.1 * vein); float ring = 0.;
  for (int i = 0; i < 4; i++) { vec2 r = p.xz - uWave[i].xy; float l = length(r) + 1e-3, x = (l - uWave[i].z) / (.30 + .10 * uWave[i].z), k = exp(-x * x) * uWave[i].w; ring += k; N.xz += r / l * k * sin(x * 4.) * .10; }
  N = normalize(N); c += joint * vec3(.020, .036, .055) + ring * (.006 + joint * .9 + pale * .030) * vec3(.34, .78, 1.20);
  F = mix(.10, 1., pow(1. - clamp(-d.y, 0., 1.), 4.2)) * mix(.62, 1., 1. - pale * .8);
  return c;
}
vec3 film(vec3 c){ c = 1. - exp(-c * 2.1); c = pow(c, vec3(1. / 2.2)); c = mix(c, c * c * (3. - 2. * c), .62); float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); return c + (n - .5) * 1.8 / 255.; }
`;

  const ROOM_V = 'attribute vec2 p;varying vec2 v;void main(){v=p;gl_Position=vec4(p,.99999,1.);}';
  const ROOM_F = AIR + `
varying vec2 v; uniform vec3 uRt, uUp, uFw; uniform vec4 uLens;
void main(){
  vec3 d = normalize(uFw + uRt * (v.x - uLens.z) * uLens.x + uUp * (v.y - uLens.w) * uLens.y), c;
  if (d.y > -.0004) c = sky(d, 0.);
  else {
    float t = -uEye.y / d.y, F; vec3 N, p = uEye + d * t; c = stone(p, d, t, F, N); vec3 r = reflect(d, N); r.y = abs(r.y) + .001;
    c += F * sky(r, 1.) * .92; c = mix(c, haze(d), 1. - exp(-t * .0042));
  }
  gl_FragColor = vec4(film(c), 1.);
}`;

  const SLAB_V = `
attribute vec3 aP, aN; uniform vec3 uAt, uAx, uAy, uAz, uCam, uRt, uUp, uFw; uniform vec4 uLens; uniform float uSize, uMir;
varying vec3 vP, vN, vL, vM;
void main(){
  vL = aP; vM = aN; vP = uAt + (aP.x * uAx + aP.y * uAy + aP.z * uAz) * uSize; vN = aN.x * uAx + aN.y * uAy + aN.z * uAz;
  vec3 e = vec3(vP.x, vP.y * uMir, vP.z) - uCam; float z = dot(e, uFw);
  gl_Position = vec4(dot(e, uRt) / uLens.x + uLens.z * z, dot(e, uUp) / uLens.y + uLens.w * z, z * 1.0004 - .2, z);
}`;
  const SLAB_F = AIR + `
varying vec3 vP, vN, vL, vM; uniform sampler2D tFace; uniform vec3 uCam, uAx, uAy, uAz; uniform vec4 uBox[8]; uniform float uSize, uMir, uHot, uFace;
// does a neighbour stand between this point and the light
float shade(vec3 p, vec4 a, vec4 x, vec4 y, vec4 z){
  if (a.w < .5) return 1.; vec3 o = p - a.xyz; o = vec3(dot(o, x.xyz), dot(o, y.xyz), dot(o, z.xyz)) / a.w; vec3 k = vec3(dot(uKey, x.xyz), dot(uKey, y.xyz), dot(uKey, z.xyz)), i = 1. / (k + step(abs(k), vec3(1e-4)) * 1e-4);
  vec3 t0 = (vec3(-.5, 0., 0.) - o) * i, t1 = (vec3(.5, 2., .28) - o) * i, lo = min(t0, t1), hi = max(t0, t1); float n = max(max(lo.x, lo.y), max(lo.z, .02)), f = min(hi.x, min(hi.y, hi.z));
  return 1. - .86 * smoothstep(0., .05 + .10 * n, f - n);
}
void main(){
  vec3 eye = vec3(uCam.x, uCam.y * uMir, uCam.z), d = normalize(vP - eye), N = normalize(vN), r = reflect(d, N); float nv = max(dot(-d, N), 0.), F = .045 + .955 * pow(1. - nv, 5.);
  float sh = shade(vP + N * .01, uBox[0], uBox[1], uBox[2], uBox[3]) * shade(vP + N * .01, uBox[4], uBox[5], uBox[6], uBox[7]), key = max(dot(N, uKey), 0.) * sh, h = vP.y / uSize, ao = mix(.30, 1., smoothstep(0., .9, h + .25 * N.y));
  vec3 rs = vec3(r.x, abs(r.y), r.z), env = sky(rs, 1.) * (r.y > 0. ? 1. : .45);
  // two long soft boxes overhead: their reflection slides across the metal as a slab falls
  float box1 = exp(-pow((dot(r, normalize(vec3(-.45, .62, .64))) - .955) / .035, 2.)), box2 = exp(-pow((dot(r, normalize(vec3(.72, .42, .55))) - .97) / .020, 2.));
  vec3 lamp = box1 * vec3(.70, .84, 1.) + box2 * vec3(.10, .34, .60);
  vec3 body = vec3(.0011, .0017, .0030) * (key * 1.6 + .5) * ao, c;
  if (uFace > .5 && vM.z > .93) {                                       // the face with the sponsor
    vec4 m = texture2D(tFace, vec2(vL.x + .5, 1. - vL.y * .5)); vec3 a = pow(m.rgb, vec3(2.2));
    c = mix(body, a * (key * 1.55 + .16 + .10 * max(N.y, 0.)) * ao, m.a); c += (F + .05 * m.a) * env + lamp * (.030 + .16 * m.a * (.25 + a)) * mix(.35, 1., sh);
  } else c = body + F * env + lamp * .05;
  float edge = smoothstep(.02, .16, 1. - max(abs(vM.x), max(abs(vM.y), abs(vM.z))));   // silver edges
  c = mix(c, env * 1.1 + lamp * 1.3 + vec3(.060, .092, .126) * (.30 + 1.3 * key) * ao, edge * .94);
  c += pow(1. - nv, 3.) * max(dot(d, uSun), 0.) * vec3(.05, .13, .24) * smoothstep(0., .6, h);                       // light creeping round from behind
  c += uHot * (edge * .6 + .03) * vec3(.34, .85, 1.15);
  float t = length(vP - eye);
  if (uMir < 0.) {                                                      // seen in the floor
    vec3 q = vec3(vP.x, -vP.y, vP.z) - uCam, w = normalize(q), N2, p; float l = -uCam.y / w.y, G; p = uCam + w * l; vec3 s = stone(p, w, l, G, N2);
    c = s + G * c * .92 * exp(-h * .25); t = l;
  }
  c = mix(c, haze(d), 1. - exp(-t * .0042)); gl_FragColor = vec4(film(c), 1.);
}`;

  const DUST_V = `
attribute vec4 s; uniform vec3 uCam, uRt, uUp, uFw; uniform vec4 uLens, uHit; uniform vec2 uHitT; uniform float uPx, uT; varying float vB;
void main(){                            // grit thrown up where a slab lands, then specks floating in the light
  vec3 p; float a = s.w * 6.2831853;
  if (uHitT.y > 0.) { float t = uHitT.x, k = 1. - exp(-t * 2.6); p = vec3(uHit.x, .02, uHit.z) + uHit.w * vec3(cos(a) * (.5 + 1.6 * s.x) * k, (.10 + .55 * s.y) * k * (1.3 - .35 * t), sin(a) * (.5 + 1.6 * s.x) * k); vB = uHitT.y * (1. - smoothstep(.4, 1.5 + s.z, t)) * (.25 + .75 * s.z); }
  else { p = uCam + uFw * 9. + (s.xyz - .5) * vec3(17., 8., 15.); p += .4 * vec3(sin(uT * .21 + a), cos(uT * .17 + a * 2.), sin(uT * .13 + a * 3.)); vB = .30 * s.w * s.w * smoothstep(.05, .6, p.y); }
  vec3 e = p - uCam; float z = dot(e, uFw); gl_Position = vec4(dot(e, uRt) / uLens.x + uLens.z * z, dot(e, uUp) / uLens.y + uLens.w * z, z * 1.0004 - .2, z);
  gl_PointSize = clamp((.018 + .03 * s.z) * (uHitT.y > 0. ? uHit.w * .8 : 1.) / (z * uLens.y * uPx), 1., 26.);
}`;
  const DUST_F = 'precision mediump float;varying float vB;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vec3(.62,.84,1.)*vB*smoothstep(1.,.1,r)*.55,1.);}';

  const add3 = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); };
  const THICK = .28, GAP = 1.54;          // a slab is 1 wide, 2 tall

  // a slab with rounded edges; z runs from the leading face to the sponsor's face
  function slabMesh() {
    const P = [], N = [], I = [], lo = [-.5, 0, 0], hi = [.5, 2, THICK], r = .035, m = 2;
    const line = (a, b) => { const o = []; for (let i = 0; i <= m; i++) o.push(a + r - r * Math.tan((1 - i / m) * Math.PI / 4)); for (let i = 0; i <= m; i++) o.push(b - r + r * Math.tan(i / m * Math.PI / 4)); return o; };
    for (let a = 0; a < 3; a++) for (const s of [0, 1]) {
      const b = (a + 1) % 3, c = (a + 2) % 3, B = line(lo[b], hi[b]), C = line(lo[c], hi[c]), at = P.length / 3, w = C.length;
      for (const x of B) for (const y of C) { const p = []; p[a] = s ? hi[a] : lo[a]; p[b] = x; p[c] = y; const q = p.map((v, i) => clamp(v, lo[i] + r, hi[i] - r)), n = unit(p.map((v, i) => v - q[i])); P.push(...q.map((v, i) => v + n[i] * r)); N.push(...n); }
      for (let i = 0; i < B.length - 1; i++) for (let j = 0; j < w - 1; j++) { const k = at + i * w + j, t = s ? [k, k + w, k + 1, k + 1, k + w, k + w + 1] : [k, k + 1, k + w, k + 1, k + w + 1, k + w]; I.push(...t); }
    }
    return { P: new Float32Array(P), N: new Float32Array(N), I: new Uint16Array(I) };
  }

  class Run {
    constructor(el) {
      const g = el.gl, m = slabMesh(); this.el = el; this.g = g;
      this.room = el.program(ROOM_V, ROOM_F); this.slab = el.program(SLAB_V, SLAB_F); this.dust = el.program(DUST_V, DUST_F);
      this.P = el.buffer(m.P); this.N = el.buffer(m.N); this.I = g.createBuffer(); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, this.I); g.bufferData(g.ELEMENT_ARRAY_BUFFER, m.I, g.STATIC_DRAW); this.size = m.I.length;
      this.quad = el.buffer(new Float32Array([-1, -1, 3, -1, -1, 3])); let k = 7; const rnd = () => (k = (k * 16807) % 2147483647) / 2147483647;
      this.grit = el.buffer(Float32Array.from({ length: 4 * 150 }, rnd)); this.sharp = g.getExtension('EXT_texture_filter_anisotropic');
      this.slabs = []; this.groups = []; this.waves = []; this.jolt = 0; this.hitAt = null; this.was = new Map(); this.orbit = 0; this.spin = 0;
    }

    /* where every slab stands: each group is one bend of a long run towards the eclipse */
    lay() {
      const sets = [...this.el.sets.values()].sort((a, b) => a.n - b.n), key = sets.map((s) => `${s.n}:${s.count}`).join(); if (key === this.key) return; this.key = key;
      for (const s of this.slabs) { if (s.low) this.g.deleteTexture(s.low); if (s.high) this.g.deleteTexture(s.high); }
      const many = sets.length || 3, rad = Math.PI / 180; let at = [0, 0, 0], side = -1; this.slabs = []; this.groups = [];
      for (let gi = 0; gi < many; gi++) {
        const set = sets[gi], n = set ? set.items.length || Math.ceil(set.count / set.each) : [1, 5, 9][gi], big = n === 1, size = big ? 3 : 1 + .55 * Math.pow((many - 1 - gi) / Math.max(1, many - 1), 1.4), list = []; side = -side;
        for (let i = 0; i < n; i++) {
          const leg = Math.floor(i / 5), run = n > 5 ? Math.min(5, n - leg * 5) : n, t = run > 1 ? (i % 5) / (run - 1) : .5, turn = (big ? 13 : side * (leg % 2 ? -1 : 1) * mix(47, 41, t)) * rad;
          if (i) at = add3(at, [Math.sin(turn), 0, -Math.cos(turn)], GAP * size);
          const s = { set, gi, i, size, at, head: [Math.sin(turn), 0, -Math.cos(turn)], turn, tilt: 0, photo: set ? i * set.each : 0 }; list.push(s); this.slabs.push(s);
        }
        const last = list[n - 1], next = gi + 1 < many ? 1 + .55 * Math.pow((many - 2 - gi) / Math.max(1, many - 1), 1.4) : 1.5;
        at = add3(add3(last.at, last.head, 2 * size + .9 * next), [0, 0, -1], 1.1 * next); this.groups.push({ set, list, size });
      }
      const end = { set: null, gi: many, i: 0, size: 1.5, at: add3(at, [0, 0, -1], 2.5), head: [0, 0, -1], turn: 0, tilt: 0, blank: true }; this.slabs.push(end); this.groups.push({ set: null, list: [end], size: 1.5 }); this.views = null;
    }

    /* how far each slab of a group has fallen, for q from 0 (standing) to 1 (all down). Each one rests on the next, as real ones do */
    lean(group, q) {
      const n = group.list.length, free = 2.3, w = clamp((q - .03) / .80) * (n - 1 + free), f = Math.min(n - 1, Math.floor(w)), t = w - f, rest = (next) => next + Math.asin(clamp((GAP * Math.cos(next) - THICK) / 2, -1, 1));
      for (let i = n - 1; i >= 0; i--) group.list[i].tilt = i > f ? 0 : i === f ? (i < n - 1 ? rest(0) * Math.pow(t, 1.9) : Math.PI / 2 * Math.pow(Math.min(1, t / free * 1.12), 2.3)) : Math.min(Math.PI / 2, rest(group.list[i + 1].tilt));
      return w;
    }

    axes(s, tilt = s.tilt) { const c = Math.cos(tilt), n = Math.sin(tilt), H = s.head; return [[-H[2], 0, H[0]], [H[0] * n, c, H[2] * n], [-H[0] * c, n, -H[2] * c]]; }

    /* a camera that fits some slabs into a part of the screen */
    fit(list, yaw, pitch, box, room = 1) {
      const { w, h, portrait: P } = this.el, th = P ? .649 : .445, pts = [], f = [Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)], r = [Math.cos(yaw), 0, Math.sin(yaw)], u = cross3(r, f);
      for (const s of list) { const [x, y, z] = this.axes(s, 0); for (const a of [-.5, .5]) for (const b of [0, 2]) for (const c of [0, THICK]) pts.push(add3(add3(add3(s.at, x, a * s.size), y, b * s.size), z, c * s.size)); }
      const c = [0, 1, 2].map((k) => (Math.min(...pts.map((p) => p[k])) + Math.max(...pts.map((p) => p[k]))) / 2), q = pts.map((p) => { const v = add3(p, c, -1); return [dot(v, r), dot(v, u), dot(v, f)]; }), unitPx = 2 * th / h, span = (D) => { const X = q.map((p) => p[0] / (D + p[2])), Y = q.map((p) => p[1] / (D + p[2])); return [Math.min(...X), Math.max(...X), Math.min(...Y), Math.max(...Y)]; };
      let lo = 1 - Math.min(...q.map((p) => p[2])), hi = 90; for (let i = 0; i < 26; i++) { const D = (lo + hi) / 2, e = span(D); if ((e[1] - e[0]) * room > (box[2] - box[0]) * unitPx || (e[3] - e[2]) * room > (box[3] - box[1]) * unitPx) lo = D; else hi = D; }
      const e = span(hi), a = w / h; return { c, D: hi, yaw, pitch, x: (box[0] + box[2]) / w - 1 - (e[0] + e[1]) / 2 / (th * a), y: 1 - (box[1] + box[3]) / h - (e[2] + e[3]) / 2 / th, top: e[3] };
    }

    // where the eclipse has to stand so that it shows at this height of the screen
    sun(v, y) { const th = this.el.portrait ? .649 : .445; v.sun = Math.max(.097, Math.tan(Math.atan((1 - 2 * y / this.el.h - v.y) * th) - v.pitch)); return v; }

    /* one view per section, and a second one half way along a long group */
    look() {
      const el = this.el, { w, h, portrait: P } = el, key = [w, h, Math.round(el.below || 0), Math.round(el.beside || 0), this.key].join(); if (this.views && this.viewKey === key) return this.views; this.viewKey = key;
      const rad = Math.PI / 180, near = P ? [w * .04, h * .065, w * .96, h * .59] : [w * .43, h * .12, w * .97, h * .88], side = !P && el.beside && el.beside < w * .56;
      const first = side ? [w * .50, h * .07, w * .96, h * .93] : [w * .08, Math.max((el.below || h * .3) + h * .095, h * .30), w * .92, h * .955], views = [[0, this.sun(this.fit(this.groups[0].list, side ? -2 * rad : 0, -1 * rad, first), first[1] + h * (side ? .012 : .004))]], reach = P ? 5 : 7;
      this.groups.slice(0, -1).forEach((g, i) => {
        const big = g.list.length === 1, dir = g.list[0].turn > 0 ? 1 : -1, pitch = (big ? 1 : P ? 7 : 7) * rad, high = h * (P ? .095 : .20);
        views.push([i + 1, this.sun(this.fit(g.list.slice(0, reach), (big ? -11 : dir * 2) * rad, pitch, near), big ? h * .13 : high)]);
        if (g.list.length > reach + 1) views.push([i + 1.46, this.sun(this.fit(g.list.slice(-reach), -dir * 2 * rad, pitch, near), high)]);
      });
      views.push([this.groups.length, this.sun(this.fit(this.groups[this.groups.length - 1].list, 0, 1.5 * rad, P ? [w * .14, h * .13, w * .86, h * .62] : near), h * (P ? .135 : .125))]); return (this.views = views);
    }

    camera(s) {
      const V = this.look(); let i = 0; while (i < V.length - 2 && s >= V[i + 1][0]) i++;
      const [s0, a] = V[i], [s1, b] = V[i + 1], q = clamp((s - s0) / (s1 - s0)), long = s1 - s0 > .9 && i > 0, k = long ? ease((q - .14) / .86) : ease(q), m = (x, y) => mix(x, y, k), D = m(a.D, b.D) * (1 + (long ? .22 : 0) * Math.sin(Math.PI * k));
      return { c: a.c.map((x, j) => m(x, b.c[j])), D, yaw: m(a.yaw, b.yaw), pitch: m(a.pitch, b.pitch) + (long ? .16 : 0) * Math.sin(Math.PI * k), x: m(a.x, b.x), y: m(a.y, b.y), sun: m(a.sun, b.sun) };
    }

    /* faces: a logo on the top half, a picture or the pips of a domino below */
    face(draw, W) {
      const g = this.g, c = document.createElement('canvas'); c.width = W; c.height = W * 2; const x = c.getContext('2d'), m = W * .062, p = W - 2 * m;
      const plate = (y) => { x.beginPath(); x.roundRect ? x.roundRect(m, y, p, p, W * .05) : x.rect(m, y, p, p); };
      draw(x, (y, img, sx, sy, sw, sh) => { x.save(); plate(y * W + m); x.clip(); x.drawImage(img, sx, sy, sw, sh, m, y * W + m, p, p); x.restore(); x.lineWidth = W * .006; x.strokeStyle = 'rgba(170,205,228,.75)'; plate(y * W + m); x.stroke(); }, { m, p, W });
      x.fillStyle = '#9fb6c6'; x.fillRect(m * 1.6, W - W * .004, W - m * 3.2, W * .008); x.beginPath(); x.arc(W / 2, W, W * .022, 0, TAU); x.fill(); x.fillStyle = '#eef6fb'; x.beginPath(); x.arc(W / 2 - W * .005, W - W * .005, W * .009, 0, TAU); x.fill();
      const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, c); g.generateMipmap(g.TEXTURE_2D);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); if (this.sharp) g.texParameterf(g.TEXTURE_2D, this.sharp.TEXTURE_MAX_ANISOTROPY_EXT, 6);
      return t;
    }
    pips(x, n, { W }, y = 1) {
      const at = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]], 9: [-1, 0, 1].flatMap((a) => [-1, 0, 1].map((b) => [a, b])) }[n];
      for (const [a, b] of at) { const px = W * (.5 + a * .25), py = W * (y + .5 + b * .25), r = W * .070, l = x.createRadialGradient(px - r * .35, py - r * .4, r * .1, px, py, r); l.addColorStop(0, '#ffffff'); l.addColorStop(.55, '#c3d2dd'); l.addColorStop(1, '#73899a'); x.fillStyle = l; x.beginPath(); x.arc(px, py, r, 0, TAU); x.fill(); }
    }
    async load() {
      const el = this.el, s = el.S.s;
      for (const G of this.groups) {
        const far = Math.abs(this.groups.indexOf(G) + 1 - s), set = G.set;
        if (!set) { for (const b of G.list) if (!b.low || (b.fonts !== el.fonts && el.fonts)) { b.fonts = el.fonts; const old = b.low; b.low = this.face((x, put, k) => { if (b.blank) this.empty(x, k); else { this.pips(x, (b.i * 2 + b.gi * 3) % 6 + 1, k, 0); this.pips(x, (b.i + 3) % 6 + 1, k); } }, b.blank ? 1024 : 512); if (old) this.g.deleteTexture(old); } continue; }
        if (!G.sheet && !set.sheet) { G.sheet = 1; for (const b of G.list) el.image(set.url(b.photo)).then((p) => { if (!el.gl || b.low) return; b.low = this.face((x, put, k) => { put(0, p, 0, 0, p.width, p.height); this.pips(x, b.i % 6 + 1, k); }, 256); el.wake(); }, () => {}); }          // Tremor site: no sheet.jpg, each sponsor has its own square picture
        if (!G.sheet) { G.sheet = 1; el.image(set.dir + 'sheet.jpg').then((p) => { if (!el.gl) return; const c = p.width / 8; for (const b of G.list) if (!b.low) b.low = this.face((x, put, k) => { put(0, p, b.photo % 8 * c, Math.floor(b.photo / 8) * c, c, c); if (set.each > 1) put(1, p, (b.photo + 1) % 8 * c, Math.floor((b.photo + 1) / 8) * c, c, c); else this.pips(x, b.i % 6 + 1, k); }, 256); el.wake(); }, () => {}); }
        for (const b of G.list) {
          if (far < 1.25 && !b.asked) { b.asked = 1; Promise.all([el.image(set.url(b.photo)), set.each > 1 ? el.image(set.url(b.photo + 1)) : null]).then(([p, q]) => { if (!el.gl || !b.asked) return; const sq = (i) => { const m = Math.min(i.width, i.height); return [(i.width - m) / 2, (i.height - m) / 2, m, m]; }; b.high = this.face((x, put, k) => { put(0, p, ...sq(p)); if (q) put(1, q, ...sq(q)); else this.pips(x, b.i % 6 + 1, k); }, b.size > 2 ? 1024 : 512); el.wake(); }, () => {}); }
          if (far > 2.4 && b.high) { this.g.deleteTexture(b.high); b.high = null; b.asked = 0; }
        }
      }
    }
    empty(x, { m, p, W }) {                         // the last slab waits for a name
      x.fillStyle = 'rgba(8,16,26,1)'; x.beginPath(); x.roundRect ? x.roundRect(m, m, p, p, W * .05) : x.rect(m, m, p, p); x.fill(); x.setLineDash([W * .035, W * .024]); x.lineWidth = W * .009; x.strokeStyle = '#9de9fe'; x.beginPath(); x.roundRect ? x.roundRect(m * 1.9, m * 1.9, W - m * 3.8, W - m * 3.8, W * .035) : x.rect(m * 1.9, m * 1.9, W - m * 3.8, W - m * 3.8); x.stroke(); x.setLineDash([]);
      x.fillStyle = '#eaf6fd'; x.textAlign = 'center'; x.textBaseline = 'middle'; ['YOUR', 'LOGO', 'HERE'].forEach((t, i) => { x.font = `700 ${W * .125}px Syncopate, Michroma, "Arial Black", system-ui, sans-serif`; x.fillText(t, W / 2, W * (.335 + i * .165), W * .68); }); this.pips(x, 9, { W });
    }

    bang(s, power, tip) { if (power > .9 && this.el.touch && navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive) navigator.vibrate(s.size > 2 ? 45 : 18); const p = add3(s.at, s.head, tip * s.size); this.waves.unshift({ x: p[0], z: p[2], r: .2, k: power, v: 4.5 + s.size * 2.4 }); this.waves.length = Math.min(4, this.waves.length); this.jolt = Math.max(this.jolt, power * .05 * s.size); if (power > .7) { this.hitAt = { p, t: 0, size: s.size }; } }

    draw(dt) {
      const el = this.el, g = this.g, S = el.S, W = el.canvas.width, H = el.canvas.height, calm = el.calm; this.lay(); this.load();
      /* the fall */
      const s = S.s; this.groups.forEach((G, i) => {
        if (!G.set && i === this.groups.length - 1) return; const w = this.lean(G, clamp(s - i - 1)), was = this.was.get(G) || 0; this.was.set(G, w);
        if (w > was && dt && !calm) { for (let k = Math.ceil(was + 1e-6); k <= w && k < G.list.length; k++) if (k > 0) this.bang(G.list[k - 1], .34, .55); const end = G.list.length - 1 + 2.3 / 1.12; if (was < end && w >= end) this.bang(G.list[G.list.length - 1], 1, 1.1); }
      });
      for (const q of this.waves) { q.r += q.v * dt; q.k *= Math.exp(-dt * 1.25); } this.jolt *= Math.exp(-dt * 7); if (this.hitAt) { this.hitAt.t += dt; if (this.hitAt.t > 2.4) this.hitAt = null; }
      const busy = this.waves.some((q) => q.k > .02) || this.hitAt; if (busy) el.busy = Math.max(el.busy, .2);
      /* the camera */
      const v = this.camera(s), P = el.portrait, th = P ? .649 : .445, idle = calm ? 0 : 1, yaw = v.yaw + this.orbit + S.lx * .16 + idle * .014 * Math.sin(S.t * .23), pitch = clamp(v.pitch + S.ly * .07 + idle * .006 * Math.sin(S.t * .31 + 1), -.12, .9);
      const fw = [Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)], rt = [Math.cos(yaw), 0, Math.sin(yaw)], up = cross3(rt, fw), eye = add3(v.c, fw, -v.D), j = this.jolt; eye[1] = Math.max(.35, eye[1]);
      if (j > .001) { eye[1] += j * Math.sin(S.t * 61); eye[0] += j * .6 * Math.sin(S.t * 47 + 1); }
      const lens = [th * W / H, th, v.x, v.y], sun = unit([0, v.sun, -1]), key = unit(add3(add3([0, .74, 0], fw, -.72), rt, -.40)); this.now = { eye, fw, rt, up, lens };
      const waves = new Float32Array(16); this.waves.forEach((q, i) => waves.set([q.x, q.z, q.r, q.k], i * 4));
      const common = (u) => { g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, el.tex.corona); g.uniform1i(u.tCorona, 0); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, el.tex.nebula); g.uniform1i(u.tNebula, 1); g.uniform3fv(u.uEye, eye); g.uniform3fv(u.uSun, sun); g.uniform3fv(u.uKey, key); g.uniform1f(u.uT, S.t); g.uniform1f(u.uPx, 2 * th / H); g.uniform4fv(u['uWave[0]'], waves); g.uniform3fv(u.uRt, rt); g.uniform3fv(u.uUp, up); g.uniform3fv(u.uFw, fw); g.uniform4fv(u.uLens, lens); g.uniform3fv(u.uCam, eye); };
      const attr = (q, name, buf, n) => { const l = g.getAttribLocation(q.p, name); g.bindBuffer(g.ARRAY_BUFFER, buf); g.enableVertexAttribArray(l); g.vertexAttribPointer(l, n, g.FLOAT, false, 0, 0); };
      g.viewport(0, 0, W, H); g.clearDepth(1); g.clear(g.DEPTH_BUFFER_BIT); g.disable(g.BLEND); g.depthFunc(g.LEQUAL);
      /* slabs, for real and then in the floor; the sky and the floor fill what is left, so hardly any pixel is worked out twice */
      const q = this.slab, u = q.u; g.useProgram(q.p); common(u); attr(q, 'aP', this.P, 3); attr(q, 'aN', this.N, 3); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, this.I); g.enable(g.DEPTH_TEST); g.enable(g.CULL_FACE); g.activeTexture(g.TEXTURE2);
      const seen = this.slabs.map((b) => { const z = dot(add3(b.at, eye, -1), fw); return { b, z, X: this.axes(b) }; }).filter((o) => o.z > -2.5 * o.b.size && o.z < 130).sort((a, b) => a.z - b.z), around = (b) => [this.groups[b.gi].list[b.i - 1], this.groups[b.gi].list[b.i + 1]], box = new Float32Array(32);
      for (const mirror of [1, -1]) {
        g.cullFace(mirror < 0 ? g.FRONT : g.BACK); g.uniform1f(u.uMir, mirror);
        for (const { b, X } of seen) {
          box.fill(0); around(b).forEach((o, i) => { if (!o) return; const Y = this.axes(o); box.set([...o.at, o.size, ...Y[0], 0, ...Y[1], 0, ...Y[2], 0], i * 16); });
          g.uniform4fv(u['uBox[0]'], box); g.uniform3fv(u.uAt, b.at); g.uniform3fv(u.uAx, X[0]); g.uniform3fv(u.uAy, X[1]); g.uniform3fv(u.uAz, X[2]); g.uniform1f(u.uSize, b.size); g.uniform1f(u.uHot, S.hot * (S.pick[0] === b.gi && S.pick[1] === b.i ? 1 : 0)); const t = b.high || b.low; g.uniform1f(u.uFace, t ? 1 : 0); g.bindTexture(g.TEXTURE_2D, t || el.tex.none); g.uniform1i(u.tFace, 2);
          g.drawElements(g.TRIANGLES, this.size, g.UNSIGNED_SHORT, 0);
        }
      }
      g.disable(g.CULL_FACE); g.useProgram(this.room.p); common(this.room.u); attr(this.room, 'p', this.quad, 2); g.drawArrays(g.TRIANGLES, 0, 3);
      /* grit */
      g.useProgram(this.dust.p); common(this.dust.u); attr(this.dust, 's', this.grit, 4); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE); g.depthMask(false); g.disable(g.CULL_FACE);
      g.uniform2f(this.dust.u.uHitT, 0, 0); g.uniform4f(this.dust.u.uHit, 0, 0, 0, 1); g.drawArrays(g.POINTS, 0, 90); if (this.hitAt) { const o = this.hitAt; g.uniform2f(this.dust.u.uHitT, o.t, 1); g.uniform4f(this.dust.u.uHit, ...o.p, o.size); g.drawArrays(g.POINTS, 0, 150); } g.depthMask(true); g.disable(g.BLEND);
    }

    /* which slab lies under a point on the screen */
    hit(x, y) {
      const n = this.now; if (!n) return null; const { w, h } = this.el, a = (x / w * 2 - 1 - n.lens[2]) * n.lens[0], b = (1 - y / h * 2 - n.lens[3]) * n.lens[1], d = unit(add3(add3(n.fw, n.rt, a), n.up, b)); let best = 1e9, got = null;
      for (const s of this.slabs) {
        const X = this.axes(s), o = add3(n.eye, s.at, -1), lo = [-.5, 0, 0], hi = [.5, 2, THICK]; let t0 = 0, t1 = 1e9;
        for (let k = 0; k < 3; k++) { const p = dot(o, X[k]) / s.size, v = dot(d, X[k]) / s.size || 1e-9, e = (lo[k] - p) / v, f = (hi[k] - p) / v; t0 = Math.max(t0, Math.min(e, f)); t1 = Math.min(t1, Math.max(e, f)); }
        if (t0 < t1 && t0 < best) { best = t0; got = s; }
      }
      return got && { i: got.gi, j: got.i, season: got.set ? got.set.n : 0, photo: got.photo, blank: !got.set };
    }
  }

  /* ---------- the element ---------- */

  class TremorBackground extends HTMLElement {
    static get observedAttributes() { return ['scene']; }

    connectedCallback() {
      const base = this.getAttribute('assets') || ASSETS;
      this.base = base.endsWith('/') ? base : base + '/';
      this.setAttribute('aria-hidden', 'true');
      const root = this.shadowRoot || this.attachShadow({ mode: 'open' });
      root.innerHTML = `<style>
        :host{position:fixed;top:0;left:0;right:0;height:100vh;height:100lvh;z-index:0;overflow:hidden;pointer-events:none;background:#00030a center/cover no-repeat}
        canvas{display:block;width:100%;height:100%;opacity:0;transition:opacity .7s}canvas.on{opacity:1}
      </style><canvas></canvas>`;
      this.canvas = root.querySelector('canvas');
      this.off = [];
      this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.touch = matchMedia('(pointer: coarse)').matches;
      this.S = { s: 0, v: 0, rot: 0, rv: 0, scroll: 0, t: 20, lx: 0, ly: 0, tx: 0, ty: 0, rip: [0, 0, 0, 0], ripT: 9, yaw: .3, spin: 0, tip: 0, tipTo: 0, pick: [-9, -9], hot: 0, hotTo: 0, tiles: 0 };
      this.scale = 1; this.slow = 0; this.frames = 0; this.busy = 0; this.quiet = 0; this.settled = false; this.before = 0;
      this.sets = new Map(); this.pair = '';
      this.start().catch((e) => { this.stop(); this.poster(); this.buttons(); if (!/webgl/.test(e.message)) console.warn('tremor-bg:', e.message); });     // no WebGL: show the still picture instead
    }

    disconnectedCallback() { this.stop(); }
    attributeChangedCallback() { if (this.gl) this.wake(); }
    get scene() { return this.getAttribute('scene') === 'sponsors' ? 'sponsors' : 'archive'; }
    set scene(name) { this.setAttribute('scene', name); }

    poster() {
      const shape = innerWidth / innerHeight < .9 ? 'mobile' : 'desktop';
      this.style.backgroundImage = `url("${this.base}${this.scene}-${shape}.jpg")`;
    }

    on(target, type, fn, opt = { passive: true }) { target.addEventListener(type, fn, opt); this.off.push(() => target.removeEventListener(type, fn, opt)); }

    buttons() {
      this.on(document, 'click', (e) => {
        const b = e.target.closest && e.target.closest('[data-tremor-open],[data-tremor-name]'); if (!b) return;
        this.read(); if (b.hasAttribute('data-tremor-open')) { this.open(+b.getAttribute('data-tremor-open')); return; }
        const el = b.closest(MARKS), set = el && this.sets.get(number(el)); if (!set || e.target.closest('a[href]')) return;
        this.open(set.n, [...el.querySelectorAll('[data-tremor-name]')].indexOf(b) * set.each, e.clientX ? [e.clientX, e.clientY] : null);
      });
    }

    async start() {
      this.buttons();
      const dominoes = this.scene === 'sponsors', gl = this.canvas.getContext('webgl', { alpha: false, antialias: dominoes, depth: dominoes, stencil: false, powerPreference: 'default' });
      if (!gl) throw new Error('no webgl');
      this.gl = gl;
      const big = Math.max(innerWidth, innerHeight) * Math.min(devicePixelRatio || 1, 2) > 1900 || !this.touch;
      const [corona, nebula, moon] = await Promise.all(['corona.jpg', 'nebula.jpg', ...(dominoes ? [] : [`moon-${big ? 1024 : 768}.jpg`])].map((f) => this.image(this.base + f)));
      if (!this.isConnected || this.gl !== gl) return;
      if (dominoes) {
        this.tex = { corona: this.texture(corona), nebula: this.texture(nebula), none: this.texture(new ImageData(1, 1)) }; this.run = new Run(this);
        if (document.fonts) document.fonts.load('700 40px Syncopate').then(() => { this.fonts = 1; this.wake(); }, () => {});
        this.listen(); return;
      }
      this.tex = { moon: this.texture(moon), corona: this.texture(corona), nebula: this.texture(nebula), none: this.texture(new ImageData(1, 1)), map: this.texture(new ImageData(16, 8), 'map') };
      this.sky = this.program(QUAD, SCENE); this.stars = this.program(STAR_V, STAR_F);
      this.quad = this.buffer(new Float32Array([-1, -1, 3, -1, -1, 3]));

      let seed = 9; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      this.count = this.touch ? 520 : 900;
      const st = new Float32Array(this.count * 4);
      for (let i = 0; i < this.count; i++) st.set([rnd(), rnd(), i < 16 ? .94 + .06 * rnd() : Math.pow(rnd(), 2.2) * .92, rnd() * TAU], i * 4);
      this.starBuf = this.buffer(st);

      this.listen();
    }

    listen() {
      this.on(this.canvas, 'webglcontextlost', (e) => { e.preventDefault(); this.canvas.classList.remove('on'); cancelAnimationFrame(this.raf); this.raf = 0; }, false);
      this.on(this.canvas, 'webglcontextrestored', () => { this.stop(); this.connectedCallback(); }, false);
      this.on(document, 'scroll', () => this.wake(), { passive: true, capture: true });
      this.on(document, 'visibilitychange', () => this.wake());
      this.hands();
      this.ro = new ResizeObserver(() => { this.size(); this.wake(); }); this.ro.observe(this);

      this.read(); this.size(); this.S.s = this.S.rot = this.target;
      this.draw(); this.canvas.classList.add('on'); this.wake();
    }

    stop() {
      this.run = null;
      cancelAnimationFrame(this.raf); this.raf = 0;
      if (this.off) this.off.forEach((f) => f()); this.off = [];
      if (this.ro) this.ro.disconnect();
      if (this.canvas) this.canvas.classList.remove('on');
      if (this.gl) { const x = this.gl.getExtension('WEBGL_lose_context'); if (x && !this.gl.isContextLost()) x.loseContext(); this.gl = null; }
    }

    /* touch and mouse: swipe to spin, tap a photo to open it, tap the sky for a tremor */
    hands() {
      const S = this.S; let down = null, grab = null;
      // the ball can be held wherever nothing solid lies over it
      const covered = (el) => {
        for (let n = el; n && n.nodeType === 1 && n !== document.body && !n.matches(MARKS); n = n.parentElement) {
          if (n.matches('a,button,input,select,textarea,label,summary,dialog')) return true;
          const c = getComputedStyle(n); if (c.backgroundImage !== 'none' || !/, 0\)$|transparent/.test(c.backgroundColor)) return true;
        }
        return false;
      };
      const free = () => { if (grab) document.documentElement.style.userSelect = ''; grab = null; S.hotTo = 0; };
      this.on(window, 'pointerdown', (e) => {
        if (e.button || Album.box && Album.box.open) return;
        down = [e.clientX, e.clientY, performance.now()];
        const under = !covered(e.target), hit = under && (this.hit(e.clientX, e.clientY) || (this.run ? { i: -1, j: -1 } : null));
        if (hit) { grab = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0, v: 0, t: e.timeStamp, hit }; S.spin = 0; S.pick = [hit.i, hit.j]; S.hotTo = 1; if (e.pointerType === 'mouse') document.documentElement.style.userSelect = 'none'; }
        this.wake();
      });
      this.on(window, 'pointermove', (e) => {
        if (grab && e.pointerId === grab.id) {
          const dx = e.clientX - grab.x, dy = e.clientY - grab.y, R = this.run;
          if (R) { R.orbit = clamp(R.orbit - dx / this.w * (this.portrait ? .9 : 1.1), -.55, .55); grab.far += Math.abs(dx) + Math.abs(dy); grab.x = e.clientX; grab.y = e.clientY; if (grab.far > 9) S.hotTo = 0; this.wake(); return; }
          const dt = Math.max(4, e.timeStamp - grab.t); grab.far += Math.abs(dx) + Math.abs(dy);
          S.yaw += dx / this.now.r; if (e.pointerType === 'mouse') S.tipTo = clamp(S.tipTo - dy / this.now.r, -.8, .8);
          grab.v = mix(grab.v, dx / this.now.r / dt * 1000, .35); grab.x = e.clientX; grab.y = e.clientY; grab.t = e.timeStamp; if (grab.far > 9) S.hotTo = 0; this.wake(); return;
        }
        if (e.pointerType !== 'mouse') return;
        S.tx = e.clientX / innerWidth - .5; S.ty = e.clientY / innerHeight - .5;
        const hit = !(Album.box && Album.box.open) && !covered(e.target) && this.hit(e.clientX, e.clientY);
        if (hit) { S.pick = [hit.i, hit.j]; S.hotTo = .55; } else S.hotTo = 0;
        if (this.aim !== !!hit) { this.aim = !!hit; document.body.style.cursor = hit ? 'pointer' : ''; }
        this.wake();
      });
      this.on(window, 'pointerup', (e) => {
        const tap = down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 10 && performance.now() - down[2] < 600;
        if (grab) { const g = grab; free(); if (tap && g.far < 12) { if (g.hit.season) this.open(g.hit.season, g.hit.photo, [e.clientX, e.clientY]); else if (g.hit.blank) { const a = [...document.querySelectorAll('[data-tremor-group]')].pop(), l = a && a.querySelector('a[href]'); if (l) l.click(); } else this.tremor(e.clientX, e.clientY); } else if (e.timeStamp - g.t < 90) S.spin = clamp(g.v, -7, 7); }
        else if (tap) this.tremor(e.clientX, e.clientY);
        down = null; this.wake();
      });
      this.on(window, 'pointercancel', () => { free(); down = null; });
      this.off.push(() => { document.body.style.cursor = ''; document.body.style.touchAction = ''; });
    }

    spin(o) {                                       // rows of the matrix that turns the view into the ball's frame
      const y = this.S.yaw, t = (o.tilt || 0) + this.S.tip + (this.calm ? 0 : .05 * Math.sin(this.S.t * .23)), [c, s, a, b] = [Math.cos(y), Math.sin(y), Math.cos(t), Math.sin(t)];
      return [[c, -s * b, -s * a], [0, a, -b], [s, c * b, c * a]];
    }

    hit(x, y) {                                     // which photo lies under a point on the screen
      if (this.run) return this.run.hit(x, y);
      const o = this.now; if (!o || this.S.tiles < .5 || this.scene !== 'archive') return null;
      const px = (x - o.x) / o.r, py = (o.y - y) / o.r, q = px * px + py * py; if (q > .985) return null;
      const v = [px, py, Math.sqrt(1 - q)], d = this.spin(o).map((m) => dot(m, v)), row = clamp(Math.round(Math.asin(clamp(d[1], -1, 1)) / (Math.PI / 6)), -2, 2), n = ROWS[row + 2];
      const i = ((Math.round(Math.atan2(d[0], d[2]) / TAU * n + (n === 10 ? .5 : 0)) % n) + n) % n, j = row + 2, s = this.S.s, set = this.set(s % 1 < .5 ? Math.floor(s) : Math.floor(s) + 1);
      return set && set.ready > .5 ? { i, j, season: set.n, photo: set.plan.get(j * 16 + i) } : null;
    }

    open(season, photo, origin) {
      const set = this.set(season); if (!set) return;
      this.paused = true; Album.show(set, photo, origin, () => { this.paused = false; this.wake(); });
    }

    /* photo sets: one per season, loaded when the page gets near them */
    set(n) { return n === 0 ? this.first && this.sets.get(this.first) : this.sets.get(n); }

    async fill(set) {
      if (set.state) return; set.state = 'loading';
      try {
        const count = Math.min(set.count, 64), rows = Math.ceil(count / 8), tall = 2 ** Math.ceil(Math.log2(rows)), c = document.createElement('canvas'); c.width = 2048; c.height = tall * 256;
        const g = c.getContext('2d');
        try { if (!set.sheet) throw 0; const p = await this.image(set.dir + 'sheet.jpg'); g.drawImage(p, 0, 0, 2048, p.height * 2048 / p.width); } catch (e) {          // no sheet.jpg: make one from the photos
          set.sheet = false;
          await Promise.all(Array.from({ length: count }, async (_, i) => { const p = await this.image(set.url(i)), m = Math.min(p.width, p.height); g.drawImage(p, (p.width - m) / 2, (p.height - m) * .35, m, m, i % 8 * 256, Math.floor(i / 8) * 256, 256, 256); }));
        }
        if (!this.gl || this.gl.isContextLost()) return;
        set.tex = this.texture(c, 'sheet'); set.rows = tall; set.plan = arrange(count, set.n); set.state = 'ready'; set.ready = this.calm ? 1 : 0; this.pair = ''; this.wake();
      } catch (e) { set.state = 'failed'; }
    }

    sort() {                                        // choose the two sets on the ball, fetch neighbours, drop the far ones
      const s = this.S.s, a = Math.floor(s + 1e-4), near = Math.round(s), A = this.set(a), B = this.set(a + 1);
      if (Math.abs(this.S.v) < 3) for (const n of [near, near + 1, near - 1]) { const x = this.set(n); if (x && !x.state) this.fill(x); }
      for (const x of this.sets.values()) if (x.state === 'ready' && x !== A && x !== B && Math.abs(x.n - s) > 2.2 && !(x.n === this.first && s < 2.2)) { this.gl.deleteTexture(x.tex); x.state = ''; x.ready = 0; }
      const has = (x) => x && x.state === 'ready', key = `${has(A) && A.n}/${has(B) && B.n}`;
      if (key !== this.pair) {
        this.pair = key; const d = new Uint8Array(16 * 8 * 4).fill(255), g = this.gl; let k = 5;
        for (const t of TILES) { const at = (t.j * 16 + t.i) * 4, id = t.j * 16 + t.i; k = (k * 16807) % 2147483647; d[at] = has(A) ? A.plan.get(id) : 255; d[at + 1] = has(B) ? B.plan.get(id) : 255; d[at + 2] = k % 256; }
        g.bindTexture(g.TEXTURE_2D, this.tex.map); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 16, 8, 0, g.RGBA, g.UNSIGNED_BYTE, d);
      }
      return [has(A) ? A : null, has(B) ? B : null, s - a];
    }

    /* small GL helpers */
    async image(url) {
      try { if (/^(blob|data):/.test(url)) throw 0;          // Tremor site: made in the page, loaded as an image (the site's security rules allow no fetch of these)
        const r = await fetch(url); if (!r.ok) throw 0; return await createImageBitmap(await r.blob()); } catch (e) {
        const i = new Image(); i.crossOrigin = 'anonymous'; i.src = url; await i.decode(); return i;
      }
    }
    buffer(data) { const g = this.gl, b = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, data, g.STATIC_DRAW); return b; }
    texture(src, kind) {
      const g = this.gl, t = g.createTexture(), f = kind === 'map' ? g.NEAREST : g.LINEAR; g.bindTexture(g.TEXTURE_2D, t);
      const c = kind === 'map' ? g.RGBA : g.RGB; g.texImage2D(g.TEXTURE_2D, 0, c, c, g.UNSIGNED_BYTE, src);
      if (kind === 'sheet') g.generateMipmap(g.TEXTURE_2D);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, kind === 'sheet' ? g.LINEAR_MIPMAP_LINEAR : f); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, f);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, kind === 'ring' ? g.REPEAT : g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
      return t;
    }
    program(v, f) {
      const g = this.gl, p = g.createProgram();
      for (const [type, src] of [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]]) {
        const s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s);
        if (!g.getShaderParameter(s, g.COMPILE_STATUS) && !g.isContextLost()) throw new Error(g.getShaderInfoLog(s));
        g.attachShader(p, s);
      }
      g.linkProgram(p); const u = {}, n = g.getProgramParameter(p, g.ACTIVE_UNIFORMS) || 0;
      for (let i = 0; i < n; i++) { const { name } = g.getActiveUniform(p, i); u[name] = g.getUniformLocation(p, name); }
      return { p, u };
    }

    size() {
      const w = this.clientWidth || innerWidth, h = this.clientHeight || innerHeight;
      const dpr = Math.min(devicePixelRatio || 1, this.touch ? 2 : 1.75) * this.scale;
      const W = Math.round(w * dpr), H = Math.round(h * dpr);
      if (W === this.canvas.width && H === this.canvas.height && this.w === w) return;
      this.w = w; this.h = h; this.dpr = dpr; this.canvas.width = W; this.canvas.height = H;
      this.portrait = w / h < .9; if (this.run) return;
      const ring = TAU * 1.25 * Math.max(this.pose(0).r, this.pose(2).r) * dpr, max = this.gl.getParameter(this.gl.MAX_TEXTURE_SIZE);
      const width = ring > 2900 && max >= 4096 ? 4096 : 2048;
      if (this.dialFor !== width) {
        if (this.tex.dial) this.gl.deleteTexture(this.tex.dial);
        this.tex.dial = this.texture(drawDial(width), 'ring'); this.dialFor = width;
      }
    }

    /* where the page is: a number from 0 (above season 1) to 9 (the eclipse) */
    read() {
      const h = innerHeight, S = this.S, doc = document.scrollingElement || document.documentElement;
      S.scroll = doc.scrollTop;
      const end = doc.scrollHeight - h, atEnd = end > 40 && S.scroll > end - 4;
      const marks = document.querySelectorAll(this.scene === 'archive' ? '[data-tremor-season]' : '[data-tremor-group]'), head = [...document.querySelectorAll('[data-tremor-header]')].find((x) => x.getClientRects().length), box = head && head.getBoundingClientRect();
      this.below = box ? box.bottom + S.scroll : 0; this.beside = box ? box.right : 0; let s = 0;
      if (!marks.length) s = end > 0 ? (this.scene === 'archive' ? 8 : 4) * S.scroll / end : this.scene === 'archive' ? 1 : 0;
      for (const el of marks) {
        const n = number(el), k = (h * .98 - el.getBoundingClientRect().top) / (h * .62);
        s = mix(s, n, atEnd ? 1 : ease(k));
        const names = [...el.querySelectorAll('[data-tremor-name]')], each = +el.getAttribute('data-tremor-each') || 1, files = (el.getAttribute('data-tremor-list') || '').split(' ').filter(Boolean), dir = files.length ? '/' : el.getAttribute('data-tremor-photos'), count = files.length || +el.getAttribute('data-tremor-count') || names.length * each;
        if (dir && count && !this.sets.has(n)) {
          const d = dir.endsWith('/') ? dir : dir + '/', name = el.querySelector('h1,h2,h3'), of = (x, a) => (x.getAttribute('data-tremor-' + a) || '').trim();
          this.sets.set(n, { n, dir: d, count, each, sheet: !files.length, state: '', ready: 0, title: name ? name.textContent.trim() : `Season ${n}`, items: names.map((x) => ({ name: of(x, 'name'), line: of(x, 'line'), link: /^(https?:|\/)/.test(of(x, 'link')) ? of(x, 'link') : '' })), url: (i) => files[i] || d + String(i + 1).padStart(2, '0') + '.jpg' });
          this.first = Math.max(this.first || 0, n); document.body.style.touchAction = 'pan-y pinch-zoom';      // sideways swipes belong to the scene
        }
      }
      this.target = s;
    }

    /* where the ball sits, for a given season number */
    pose(s) {
      const { w, h, portrait: P } = this;
      const hero = { x: w / 2, r: P ? Math.min(w * .74, h * .40) : Math.min(h * .56, w * .34), tilt: .40 };
      hero.y = clamp((this.below || h * .42) + h * .035, h * .28, h * .70) + hero.r * RING[1];            // the dial's top edge clears the heading
      const side = P ? { x: w / 2, y: h * .318, r: Math.min(w * .41, h * .205), tilt: .12 } : { x: w * .70, y: h * .505, r: Math.min(h * .345, w * .212), tilt: .12 };
      const last = P ? { x: w / 2, y: h * .34, r: Math.min(w * .27, h * .15), tilt: 0 } : { x: w / 2, y: h * .37, r: Math.min(h * .205, w * .15), tilt: 0 };
      const a = ease(s), b = ease(s - 8), m = (k) => mix(mix(hero[k], side[k], a), last[k], b);
      return { x: m('x'), y: m('y'), r: m('r'), tilt: m('tilt'), ecl: ease((b - .55) / .45), dial: 1 - ease((b - .12) / .5), ptr: Math.PI / 2, dim: 1, dock: 0, last: b };
    }

    tremor(x, y) {
      if (this.calm || !this.gl) return;
      if (this.run) { const n = this.run.now; if (!n) return; const a = (x / this.w * 2 - 1 - n.lens[2]) * n.lens[0], b = (1 - y / this.h * 2 - n.lens[3]) * n.lens[1], d = unit(add3(add3(n.fw, n.rt, a), n.up, b)); if (d[1] < -.02) { const t = -n.eye[1] / d[1]; this.run.bang({ at: add3(n.eye, d, t), head: [0, 0, 0], size: 1 }, .6, 0); } this.wake(); return; }
      this.S.rip = [x, y, 0, 1]; this.S.ripT = 0; this.wake(); }
    wake() { this.busy = 1.2; this.quiet = 0; if (!this.raf && this.gl && !this.frozen && !this.paused && document.visibilityState !== 'hidden') { this.last = 0; this.raf = requestAnimationFrame((t) => this.tick(t)); } }

    tick(now) {
      this.raf = 0;
      if (!this.gl || this.paused || document.visibilityState === 'hidden') return;
      const next = () => { this.raf = requestAnimationFrame((t) => this.tick(t)); };
      const dt = this.last ? Math.min(.05, (now - this.last) / 1000) : .016, S = this.S, R = this.run, turning = (this.sets.size || R) && this.quiet < (R ? 40 : 28);
      const idle = this.busy <= 0;
      if (idle && this.last && now - this.last < (turning ? 30 : this.quiet > 12 ? 78 : 38)) { next(); return; }   // slow frames while nothing happens, to spare the battery
      if (this.last && !idle) this.pace(now - this.last);
      this.last = now; this.busy -= dt; this.quiet += dt;
      this.read();
      S.hot += (S.hotTo - S.hot) * Math.min(1, dt * 14); S.tip += (S.tipTo - S.tip) * Math.min(1, dt * 12); S.yaw += S.spin * dt; S.spin *= Math.exp(-dt * 1.7);
      if (Math.abs(S.spin) > .05) this.busy = Math.max(this.busy, .2);
      for (const x of this.sets.values()) if (x.state === 'ready' && x.ready < 1) { x.ready = this.calm ? 1 : Math.min(1, x.ready + dt / 1.3); this.busy = Math.max(this.busy, .2); }
      if (this.calm) { S.s = S.rot = this.target; S.v = 0; this.draw(dt); if (this.busy > 0) next(); return; }
      S.t += dt; if (!S.hotTo && turning) S.yaw += .11 * dt * clamp(28 - this.quiet);
      if (R) {                                                                     // a slab takes its time to fall, however fast the page is scrolled
        const gap = this.target - S.s, top = .62 + 1.5 * Math.max(0, Math.abs(gap) - .75); S.v += (clamp(gap * 3.4, -top, top) - S.v) * Math.min(1, dt * 6); S.s += S.v * dt; S.rot = S.s; if (!S.hotTo) R.orbit *= Math.exp(-dt * 1.6); if (Math.abs(R.orbit) > .002) this.busy = Math.max(this.busy, .2);
      } else for (let i = 0, d = dt / 3; i < 3; i++) {                                    // the ball glides, the dial has a little clockwork overshoot
        S.v += ((this.target - S.s) * 90 - S.v * 19) * d; S.s += S.v * d;
        S.rv += ((this.target - S.rot) * 70 - S.rv * 10.5) * d; S.rot += S.rv * d;
      }
      S.s = clamp(S.s, 0, R ? R.groups.length || 9 : 9);
      S.lx += (S.tx - S.lx) * Math.min(1, dt * 3); S.ly += (S.ty - S.ly) * Math.min(1, dt * 3);
      if (S.ripT < 2) { S.ripT += dt; S.rip[2] = S.ripT * Math.max(this.w, this.h) * .85; S.rip[3] = Math.exp(-S.ripT * 2.6) * Math.min(1, S.ripT * 12); if (S.ripT < 1.6) this.busy = Math.max(this.busy, .2); } else S.rip[3] = 0;
      if (Math.abs(S.v) + Math.abs(S.rv) + Math.abs(this.target - S.rot) > .002) this.busy = Math.max(this.busy, .3);
      this.draw(dt); next();
    }

    pace(ms) {                                                                      // lowers the resolution on phones that cannot keep up
      if (this.settled || ms > 200) return;
      this.frames++; this.slow += ms; if (this.frames < 45) return;
      const avg = this.slow / this.frames; this.frames = this.slow = 0;
      if (avg < 25) { this.before = 0; return; }
      if (this.before && avg > this.before * .9) { this.scale /= .78; this.settled = true; }          // it did not help (a battery saver caps the rate), so go back
      else if (this.scale > .5) { this.before = avg; this.scale *= .78; }
      this.size();
    }

    draw(dt = 0) {
      if (this.run) { if (this.gl && !this.gl.isContextLost()) this.run.draw(dt); return; }
      const g = this.gl, S = this.S, D = this.dpr, W = this.canvas.width, H = this.canvas.height; if (!g || g.isContextLost()) return;
      const o = this.now = this.pose(S.s), phase = S.s * STEP, balls = this.sets.size > 0;
      const [A, B, flip] = balls ? this.sort() : [null, null, 0]; S.tiles = balls ? 1 - ease(((o.last || 0) - .5) / .3) : 0;
      // with photos the light always comes from behind and swings from side to side; without, it follows the moon's phase
      const sun = balls ? [.62 * Math.sin(phase), .50 * (1 - (o.last || 0)), -.74] : [Math.sin(phase), .28 * (1 - (o.last || 0)), -Math.cos(phase)];
      const len = Math.hypot(...sun); sun.forEach((x, i) => (sun[i] = x / len));

      // libration: the moon really does rock by a few degrees
      const ry = S.lx * .16 + Math.sin(S.t * .11) * .045, rx = S.ly * .12 + Math.cos(S.t * .083) * .035, roll = .14;
      const [cy, sy, cx, sx, cr, sr] = [Math.cos(ry), Math.sin(ry), Math.cos(rx), Math.sin(rx), Math.cos(roll), Math.sin(roll)];
      const M = [[cy * cr + sy * sx * sr, cy * sr - sy * sx * cr, sy * cx], [-cx * sr, cx * cr, sx], [-sy * cr + cy * sx * sr, -sy * sr - cy * sx * cr, cy * cx]], T = this.spin(o);
      const to = (v) => M.map((m) => dot(m, v)), columns = (m) => [m[0][0], m[1][0], m[2][0], m[0][1], m[1][1], m[2][1], m[0][2], m[1][2], m[2][2]];
      const rip = [S.rip[0] * D, H - S.rip[1] * D, S.rip[2] * D, S.rip[3]];
      const moon = [o.x * D, H - o.y * D, o.r * D, .3 - S.s * .10];
      const par = [S.lx * .012, -S.ly * .010 + S.s * .004];
      const bead = 1.05, spark = Math.pow(o.ecl, 2) * .85;
      const dial = [o.dial, o.ptr + S.rot * STEP, o.ptr, this.portrait ? 1 : 0], glow = [o.ecl, bead, spark, o.dim];

      g.viewport(0, 0, W, H); g.disable(g.BLEND);
      let { p, u } = this.sky; g.useProgram(p);
      const t = this.tex; [[t.moon, 'tMoon'], [t.corona, 'tCorona'], [t.nebula, 'tNebula'], [t.dial, 'tDial'], [A ? A.tex : t.none, 'tA'], [B ? B.tex : t.none, 'tB'], [t.map, 'tMap']].forEach(([x, name], i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, x); g.uniform1i(u[name], i); });
      g.activeTexture(g.TEXTURE0);
      g.uniform2f(u.uRes, W, H); g.uniform2fv(u.uPar, par); g.uniform4fv(u.uMoon, moon); g.uniform4fv(u.uRip, rip); g.uniform4fv(u.uDial, dial); g.uniform4fv(u.uGlow, glow);
      g.uniformMatrix3fv(u.uBody, false, columns(M)); g.uniformMatrix3fv(u.uSpin, false, columns(T));
      g.uniform3fv(u.uSun, sun); g.uniform3fv(u.uSunB, to(sun)); g.uniform3fv(u.uEyeB, to([0, 0, 1]));
      g.uniform4f(u.uBall, S.tiles, flip, A ? A.ready : 0, B ? B.ready : 0); g.uniform2f(u.uRows, A ? A.rows : 1, B ? B.rows : 1);
      g.uniform4f(u.uPick, S.pick[0], S.pick[1], S.hot, S.tiles * Math.max(A ? A.ready : 0, B ? B.ready * flip : 0));
      g.uniform1f(u.uT, S.t); g.uniform1f(u.uScene, 0);
      const attr = (prog, name, buf, n) => { const l = g.getAttribLocation(prog, name); g.bindBuffer(g.ARRAY_BUFFER, buf); g.enableVertexAttribArray(l); g.vertexAttribPointer(l, n, g.FLOAT, false, 0, 0); };
      attr(p, 'p', this.quad, 2); g.drawArrays(g.TRIANGLES, 0, 3);

      ({ p, u } = this.stars); g.useProgram(p); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE);
      g.uniform2f(u.uRes, W, H); g.uniform2fv(u.uPar, par); g.uniform4fv(u.uMoon, moon); g.uniform4fv(u.uRip, rip); g.uniform4fv(u.uDial, dial); g.uniform4fv(u.uGlow, glow);
      g.uniform1f(u.uT, S.t); g.uniform1f(u.uPx, D); g.uniform1f(u.uScene, 0);
      attr(p, 's', this.starBuf, 4); g.drawArrays(g.POINTS, 0, this.count);
    }

    /* a single frame on request, for posters and screenshots: el.still(3) is season 3 */
    still(season, seconds = 20, type = 'image/jpeg', quality = .9) {
      this.frozen = true; cancelAnimationFrame(this.raf); this.raf = 0; this.size(); this.read();
      if (season != null) this.target = season;
      Object.assign(this.S, { s: this.target, rot: this.target, v: 0, rv: 0, t: seconds });
      for (const x of this.sets.values()) if (x.state === 'ready') x.ready = 1;
      this.draw(); return this.canvas.toDataURL(type, quality);
    }
  }

  customElements.define('tremor-bg', TremorBackground);
})();
