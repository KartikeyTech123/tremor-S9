/*
  Tremor backgrounds
  <tremor-bg scene="archive"></tremor-bg>    a mirror ball made of each season's photos, inside a dial that turns as the page scrolls
  <tremor-bg scene="sponsors"></tremor-bg>   a total eclipse that frames the page title, then lights the page from above

  Hooks in your page:
    data-tremor-season="1" … "8"             on each season's section. The ball and the dial follow them. "9" triggers the eclipse.
    data-tremor-photos="/photos/1/"   on the same section: the folder with sheet.jpg and 01.jpg, 02.jpg, …
    data-tremor-count="24"                   on the same section: how many photos are in that folder
    data-tremor-list="/a.jpg /b.jpg"         instead of the two above: the photos' own addresses, separated by spaces
    data-tremor-open="1"                     on a button: opens that season's album
    data-tremor-header                       on the archive page's heading block. The dial rises just below it.
    data-tremor-title                        on the sponsors page title. The eclipse centres itself behind it.

  Swipe the ball to spin it, tap a photo to open it. A season without photos shows the moon instead.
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

  // every photo gets a tile near the middle rings first; repeats go as far from their twin as possible
  function arrange(count, seed) {
    let s = seed * 7919 + 17; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const used = Array.from({ length: count }, () => []), out = new Map();
    const order = TILES.map((t) => [(t.j % 4 === 0 ? 10 : 0) + rnd(), t]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    for (const t of order) {
      let best = 0, top = -1e9;
      for (let p = 0; p < count; p++) {
        const far = used[p].length ? Math.min(...used[p].map((v) => 1 - dot(v, t.v))) : 2, k = far - used[p].length * 10 + rnd() * .15;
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
        h2{margin:0;font-size:21px;line-height:1.2}p{flex:1;margin:0;color:#c9dbe4;font-size:16px;font-variant-numeric:tabular-nums}
        button{font:inherit;color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}
        button:focus-visible{outline:2px solid #9de9fe;outline-offset:2px}
        .all,.x{min-height:44px;padding:0 16px;border-radius:999px;border:1px solid rgba(157,233,254,.42);background:none;font-size:16px}
        .x{width:44px;padding:0;display:grid;place-items:center}
        .wall{display:grid;gap:6px;align-content:start;grid-template-columns:repeat(auto-fill,minmax(min(30%,172px),1fr));padding:4px 14px 32px;overflow-y:auto;overscroll-behavior:contain}
        .wall button{aspect-ratio:1;padding:0;border:0;border-radius:10px;background:#06101c no-repeat}
        .reel{display:flex;overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;overscroll-behavior:contain;scrollbar-width:none}
        .reel::-webkit-scrollbar{display:none}
        figure{flex:0 0 100%;min-width:0;height:100%;margin:0;padding:4px 12px calc(20px + env(safe-area-inset-bottom,0px));box-sizing:border-box;display:grid;grid-template:minmax(0,1fr)/minmax(0,1fr);place-items:center;scroll-snap-align:center;scroll-snap-stop:always}
        img{max-width:100%;max-height:100%;border-radius:14px;opacity:0;transition:opacity .25s}img.on{opacity:1}
        .go{position:absolute;top:50%;width:52px;height:52px;border-radius:50%;border:1px solid rgba(157,233,254,.42);background:rgba(2,7,15,.8);display:none;place-items:center}
        .prev{left:18px}.next{right:18px}
        [data-mode=wall] .reel,[data-mode=reel] .wall,[data-mode=wall] .all{display:none}
        @media (hover:hover){[data-mode=reel] .go{display:grid}}
        @media (prefers-reduced-motion:reduce){img{transition:none}}
      </style><dialog aria-labelledby="t"><div class="bar"><h2 id="t"></h2><p aria-live="polite"></p><button class="all">All photos</button><button class="x" aria-label="Close"><svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 3l12 12M15 3L3 15"/></svg></button></div>
        <div class="wall"></div><div class="reel"></div>
        <button class="go prev" aria-label="Previous photo"><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12.5 4L6.5 10l6 6"/></svg></button><button class="go next" aria-label="Next photo"><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7.5 4l6 6-6 6"/></svg></button></dialog>`;
      document.body.append(host);
      const $ = (q) => root.querySelector(q); Object.assign(this, { box: $('dialog'), title: $('h2'), note: $('p'), wall: $('.wall'), reel: $('.reel') });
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
      this.set = set; this.done = done; this.title.textContent = set.title;
      const rows = Math.ceil(set.count / 8);
      this.wall.innerHTML = Array.from({ length: set.count }, (_, i) => `<button data-i="${i}" aria-label="Open photo ${i + 1} of ${set.count}"></button>`).join('');
      [...this.wall.children].forEach((b, i) => {
        b.style.backgroundImage = `url("${set.sheet ? set.dir + 'sheet.jpg' : set.url(i)}")`;
        if (set.sheet) { b.style.backgroundSize = `800% ${rows * 100}%`; b.style.backgroundPosition = `${(i % 8) / 7 * 100}% ${rows > 1 ? Math.floor(i / 8) / (rows - 1) * 100 : 0}%`; } else b.style.backgroundSize = 'cover';
      });
      this.reel.innerHTML = Array.from({ length: set.count }, () => '<figure><img alt="" draggable="false"></figure>').join('');
      this.keep = document.documentElement.style.overflow; document.documentElement.style.overflow = 'hidden';
      this.box.showModal(); this.mode(index == null ? 'wall' : 'reel', index || 0);
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        this.box.style.transformOrigin = origin ? `${origin[0]}px ${origin[1]}px` : '50% 70%';
        this.box.animate([{ transform: `scale(${origin ? .28 : .94})`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' });
      }
    },
    mode(name, i = this.at) {
      this.box.dataset.mode = name; const n = this.set.count;
      if (name === 'wall') { this.note.textContent = `${n} photos`; const b = this.wall.children[i || 0]; if (b) b.scrollIntoView({ block: 'nearest' }); return; }
      this.reel.scrollLeft = i * this.reel.clientWidth; this.look(i);
    },
    look(i) {
      this.at = i; this.note.textContent = `${i + 1} of ${this.set.count}`;
      for (const k of [i, i + 1, i - 1]) {
        const img = this.reel.children[k] && this.reel.children[k].firstChild; if (!img || img.src) continue;
        img.onload = () => img.classList.add('on'); img.alt = `${this.set.title}, photo ${k + 1} of ${this.set.count}`; img.src = this.set.url(k);
      }
    },
    step(d) { const i = clamp(this.at + d, 0, this.set.count - 1); this.reel.scrollTo({ left: i * this.reel.clientWidth, behavior: 'smooth' }); },
  };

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

    buttons() { this.on(document, 'click', (e) => { const b = e.target.closest && e.target.closest('[data-tremor-open]'); if (b) { this.read(); this.open(+b.getAttribute('data-tremor-open')); } }); }

    async start() {
      this.buttons();
      const gl = this.canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'default' });
      if (!gl) throw new Error('no webgl');
      this.gl = gl;
      const big = Math.max(innerWidth, innerHeight) * Math.min(devicePixelRatio || 1, 2) > 1900 || !this.touch;
      const [moon, corona, nebula] = await Promise.all([`moon-${big ? 1024 : 768}.jpg`, 'corona.jpg', 'nebula.jpg'].map((f) => this.image(this.base + f)));
      if (!this.isConnected || this.gl !== gl) return;
      this.tex = { moon: this.texture(moon), corona: this.texture(corona), nebula: this.texture(nebula), none: this.texture(new ImageData(1, 1)), map: this.texture(new ImageData(16, 8), 'map') };
      this.sky = this.program(QUAD, SCENE); this.stars = this.program(STAR_V, STAR_F);
      this.quad = this.buffer(new Float32Array([-1, -1, 3, -1, -1, 3]));

      let seed = 9; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      this.count = this.touch ? 520 : 900;
      const st = new Float32Array(this.count * 4);
      for (let i = 0; i < this.count; i++) st.set([rnd(), rnd(), i < 16 ? .94 + .06 * rnd() : Math.pow(rnd(), 2.2) * .92, rnd() * TAU], i * 4);
      this.starBuf = this.buffer(st);

      this.on(this.canvas, 'webglcontextlost', (e) => { e.preventDefault(); this.canvas.classList.remove('on'); cancelAnimationFrame(this.raf); this.raf = 0; }, false);
      this.on(this.canvas, 'webglcontextrestored', () => { this.stop(); this.connectedCallback(); }, false);
      this.on(document, 'scroll', () => this.wake(), { passive: true, capture: true });
      this.on(document, 'visibilitychange', () => this.wake());
      this.hands();
      this.ro = new ResizeObserver(() => { this.size(); this.wake(); }); this.ro.observe(this);

      this.size(); this.read(); this.S.s = this.S.rot = this.target;
      this.draw(); this.canvas.classList.add('on'); this.wake();
    }

    stop() {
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
        for (let n = el; n && n.nodeType === 1 && n !== document.body && !n.hasAttribute('data-tremor-season'); n = n.parentElement) {
          if (n.matches('a,button,input,select,textarea,label,summary,dialog')) return true;
          const c = getComputedStyle(n); if (c.backgroundImage !== 'none' || !/, 0\)$|transparent/.test(c.backgroundColor)) return true;
        }
        return false;
      };
      const free = () => { if (grab) document.documentElement.style.userSelect = ''; grab = null; S.hotTo = 0; };
      this.on(window, 'pointerdown', (e) => {
        if (e.button || Album.box && Album.box.open) return;
        down = [e.clientX, e.clientY, performance.now()];
        const hit = !covered(e.target) && this.hit(e.clientX, e.clientY);
        if (hit) { grab = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0, v: 0, t: e.timeStamp, hit }; S.spin = 0; S.pick = [hit.i, hit.j]; S.hotTo = 1; if (e.pointerType === 'mouse') document.documentElement.style.userSelect = 'none'; }
        this.wake();
      });
      this.on(window, 'pointermove', (e) => {
        if (grab && e.pointerId === grab.id) {
          const dx = e.clientX - grab.x, dy = e.clientY - grab.y, dt = Math.max(4, e.timeStamp - grab.t); grab.far += Math.abs(dx) + Math.abs(dy);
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
        if (grab) { const g = grab; free(); if (tap && g.far < 12) this.open(g.hit.season, g.hit.photo, [e.clientX, e.clientY]); else if (e.timeStamp - g.t < 90) S.spin = clamp(g.v, -7, 7); }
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
      try { const r = await fetch(url); if (!r.ok) throw 0; return await createImageBitmap(await r.blob()); } catch (e) {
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
      this.portrait = w / h < .9;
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
      if (this.scene === 'archive') {
        const head = document.querySelector('[data-tremor-header]'); this.below = head ? head.getBoundingClientRect().bottom + S.scroll : 0;
        const marks = document.querySelectorAll('[data-tremor-season]'); let s = 0;
        if (!marks.length) s = end > 0 ? 8 * S.scroll / end : 1;
        for (const el of marks) {
          const n = +el.getAttribute('data-tremor-season') || 0, k = (h * .98 - el.getBoundingClientRect().top) / (h * .62);
          s = mix(s, n, atEnd ? 1 : ease(k));
          const list = (el.getAttribute('data-tremor-list') || '').split(' ').filter(Boolean);
          if (list.length && !this.sets.has(n)) {          // Tremor site: photos uploaded from the dashboard, one address each
            const name = el.querySelector('h1,h2,h3');
            this.sets.set(n, { n, dir: '', count: list.length, sheet: false, state: '', ready: 0, title: name ? name.textContent.trim() : `Season ${n}`, url: (i) => list[i] });
            this.first = Math.max(this.first || 0, n); document.body.style.touchAction = 'pan-y pinch-zoom';
          }
          const dir = el.getAttribute('data-tremor-photos'), count = +el.getAttribute('data-tremor-count') || 0;
          if (dir && count && !this.sets.has(n)) {
            const d = dir.endsWith('/') ? dir : dir + '/', name = el.querySelector('h1,h2,h3');
            this.sets.set(n, { n, dir: d, count, sheet: true, state: '', ready: 0, title: name ? name.textContent.trim() : `Season ${n}`, url: (i) => d + String(i + 1).padStart(2, '0') + '.jpg' });
            this.first = Math.max(this.first || 0, n); document.body.style.touchAction = 'pan-y pinch-zoom';      // sideways swipes belong to the ball
          }
        }
        this.target = s;
      } else {
        const t = document.querySelector('[data-tremor-title]'); this.box = t ? t.getBoundingClientRect() : null;
        this.target = clamp(S.scroll / (h * .75));
      }
    }

    /* where the ball sits, for a given season number */
    pose(s) {
      const { w, h, portrait: P } = this;
      if (this.scene === 'sponsors') {
        const b = this.box, r = P ? Math.min(w * .345, h * .20) : Math.min(h * .27, w * .20);
        const y0 = b ? b.top + b.height / 2 : (P ? h * .36 : h * .42) - this.S.scroll, x0 = b ? b.left + b.width / 2 : w / 2;
        const dock = -r * .72, y = Math.max(dock, y0), k = ease((dock + r * 1.5 - y0) / (r * 1.7));
        return { x: x0, y, r: r * mix(1, 1.16, k), ecl: mix(1, .34, k), dial: 0, ptr: 0, dim: mix(1, .72, k), dock: k };
      }
      const hero = { x: w / 2, r: P ? Math.min(w * .74, h * .40) : Math.min(h * .56, w * .34), tilt: .40 };
      hero.y = clamp((this.below || h * .42) + h * .035, h * .28, h * .70) + hero.r * RING[1];            // the dial's top edge clears the heading
      const side = P ? { x: w / 2, y: h * .318, r: Math.min(w * .41, h * .205), tilt: .12 } : { x: w * .70, y: h * .505, r: Math.min(h * .345, w * .212), tilt: .12 };
      const last = P ? { x: w / 2, y: h * .34, r: Math.min(w * .27, h * .15), tilt: 0 } : { x: w / 2, y: h * .37, r: Math.min(h * .205, w * .15), tilt: 0 };
      const a = ease(s), b = ease(s - 8), m = (k) => mix(mix(hero[k], side[k], a), last[k], b);
      return { x: m('x'), y: m('y'), r: m('r'), tilt: m('tilt'), ecl: ease((b - .55) / .45), dial: 1 - ease((b - .12) / .5), ptr: Math.PI / 2, dim: 1, dock: 0, last: b };
    }

    tremor(x, y) { if (this.calm || !this.gl) return; this.S.rip = [x, y, 0, 1]; this.S.ripT = 0; this.wake(); }
    wake() { this.busy = 1.2; this.quiet = 0; if (!this.raf && this.gl && !this.frozen && !this.paused && document.visibilityState !== 'hidden') { this.last = 0; this.raf = requestAnimationFrame((t) => this.tick(t)); } }

    tick(now) {
      this.raf = 0;
      if (!this.gl || this.paused || document.visibilityState === 'hidden') return;
      const next = () => { this.raf = requestAnimationFrame((t) => this.tick(t)); };
      const dt = this.last ? Math.min(.05, (now - this.last) / 1000) : .016, S = this.S, turning = this.sets.size && this.scene === 'archive' && this.quiet < 28;
      const idle = this.busy <= 0;
      if (idle && this.last && now - this.last < (turning ? 30 : this.quiet > 12 ? 78 : 38)) { next(); return; }   // slow frames while nothing happens, to spare the battery
      if (this.last && !idle) this.pace(now - this.last);
      this.last = now; this.busy -= dt; this.quiet += dt;
      this.read();
      S.hot += (S.hotTo - S.hot) * Math.min(1, dt * 14); S.tip += (S.tipTo - S.tip) * Math.min(1, dt * 12); S.yaw += S.spin * dt; S.spin *= Math.exp(-dt * 1.7);
      if (Math.abs(S.spin) > .05) this.busy = Math.max(this.busy, .2);
      for (const x of this.sets.values()) if (x.state === 'ready' && x.ready < 1) { x.ready = this.calm ? 1 : Math.min(1, x.ready + dt / 1.3); this.busy = Math.max(this.busy, .2); }
      if (this.calm) { S.s = S.rot = this.target; S.v = 0; this.draw(); if (this.busy > 0) next(); return; }
      S.t += dt; if (!S.hotTo && turning) S.yaw += .11 * dt * clamp(28 - this.quiet);
      for (let i = 0, d = dt / 3; i < 3; i++) {                                    // the ball glides, the dial has a little clockwork overshoot
        S.v += ((this.target - S.s) * 90 - S.v * 19) * d; S.s += S.v * d;
        S.rv += ((this.target - S.rot) * 70 - S.rv * 10.5) * d; S.rot += S.rv * d;
      }
      S.s = clamp(S.s, 0, 9);
      S.lx += (S.tx - S.lx) * Math.min(1, dt * 3); S.ly += (S.ty - S.ly) * Math.min(1, dt * 3);
      if (S.ripT < 2) { S.ripT += dt; S.rip[2] = S.ripT * Math.max(this.w, this.h) * .85; S.rip[3] = Math.exp(-S.ripT * 2.6) * Math.min(1, S.ripT * 12); if (S.ripT < 1.6) this.busy = Math.max(this.busy, .2); } else S.rip[3] = 0;
      if (Math.abs(S.v) + Math.abs(S.rv) + Math.abs(this.target - S.rot) > .002) this.busy = Math.max(this.busy, .3);
      this.draw(); next();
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

    draw() {
      const g = this.gl, S = this.S, D = this.dpr, W = this.canvas.width, H = this.canvas.height; if (!g || g.isContextLost()) return;
      const sponsors = this.scene === 'sponsors', o = this.now = this.pose(S.s), phase = S.s * STEP, balls = !sponsors && this.sets.size > 0;
      const [A, B, flip] = balls ? this.sort() : [null, null, 0]; S.tiles = balls ? 1 - ease(((o.last || 0) - .5) / .3) : 0;
      // with photos the light always comes from behind and swings from side to side; without, it follows the moon's phase
      const sun = sponsors ? [0, 0, -1] : balls ? [.62 * Math.sin(phase), .50 * (1 - (o.last || 0)), -.74] : [Math.sin(phase), .28 * (1 - (o.last || 0)), -Math.cos(phase)];
      const len = Math.hypot(...sun); sun.forEach((x, i) => (sun[i] = x / len));

      // libration: the moon really does rock by a few degrees
      const ry = S.lx * .16 + Math.sin(S.t * .11) * .045, rx = S.ly * .12 + Math.cos(S.t * .083) * .035, roll = .14;
      const [cy, sy, cx, sx, cr, sr] = [Math.cos(ry), Math.sin(ry), Math.cos(rx), Math.sin(rx), Math.cos(roll), Math.sin(roll)];
      const M = [[cy * cr + sy * sx * sr, cy * sr - sy * sx * cr, sy * cx], [-cx * sr, cx * cr, sx], [-sy * cr + cy * sx * sr, -sy * sr - cy * sx * cr, cy * cx]], T = this.spin(o);
      const to = (v) => M.map((m) => dot(m, v)), columns = (m) => [m[0][0], m[1][0], m[2][0], m[0][1], m[1][1], m[2][1], m[0][2], m[1][2], m[2][2]];
      const rip = [S.rip[0] * D, H - S.rip[1] * D, S.rip[2] * D, S.rip[3]];
      const moon = [o.x * D, H - o.y * D, o.r * D, sponsors ? .1 : .3 - S.s * .10];
      const par = [S.lx * .012, -S.ly * .010 + (sponsors ? 0 : S.s * .004)];
      const bead = sponsors ? .95 + S.lx * 1.6 + Math.sin(S.t * .13) * .22 : 1.05, spark = sponsors ? .80 * (1 - o.dock) * (.92 + .08 * Math.sin(S.t * 1.7)) : Math.pow(o.ecl, 2) * .85;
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
      g.uniform1f(u.uT, S.t); g.uniform1f(u.uScene, sponsors ? 1 : 0);
      const attr = (prog, name, buf, n) => { const l = g.getAttribLocation(prog, name); g.bindBuffer(g.ARRAY_BUFFER, buf); g.enableVertexAttribArray(l); g.vertexAttribPointer(l, n, g.FLOAT, false, 0, 0); };
      attr(p, 'p', this.quad, 2); g.drawArrays(g.TRIANGLES, 0, 3);

      ({ p, u } = this.stars); g.useProgram(p); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE);
      g.uniform2f(u.uRes, W, H); g.uniform2fv(u.uPar, par); g.uniform4fv(u.uMoon, moon); g.uniform4fv(u.uRip, rip); g.uniform4fv(u.uDial, dial); g.uniform4fv(u.uGlow, glow);
      g.uniform1f(u.uT, S.t); g.uniform1f(u.uPx, D); g.uniform1f(u.uScene, sponsors ? 1 : 0);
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
