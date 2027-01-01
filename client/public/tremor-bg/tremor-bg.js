/*
  Tremor backgrounds
  <tremor-bg scene="archive"></tremor-bg>    a mirror ball made of each season's photos, inside a dial that turns as the page scrolls
  <tremor-bg scene="sponsors"></tremor-bg>   a crowd holds up its phones, and the lights rise into the sky and write each sponsor's logo

  Archive page:
    data-tremor-season="1" … "8"      on each season's section. The ball and the dial follow them. "9" triggers the eclipse.
    data-tremor-photos="/photos/1/"   on the same section: the folder with sheet.jpg and 01.jpg, 02.jpg, …
    data-tremor-count="24"            on the same section: how many photos are in that folder

  Sponsors page:
    data-tremor-group="1" "2" …       on each group's section, biggest sponsor first. Its logos take turns in the sky.
                                      One more section after the last group writes "Your name in lights".
    data-tremor-photos="/sponsors/1/" on the same section: the folder with lights.png, sheet.jpg and 01.jpg, 02.jpg, …
                                      photo-prep.html makes all of them from your logos.
    data-tremor-name="Brand"          on each sponsor inside the section, in the same order as the pictures. Tapping it lights up that logo;
                                      tapping it again, or tapping the logo, opens the sponsor. The name whose logo is lit gets data-tremor-on.
    data-tremor-line="What they do"   on the same element, optional
    data-tremor-link="https://…"      on the same element, optional
    data-tremor-each="2"              on the section, if every sponsor has a logo and then a picture.
    data-tremor-card                  on the card inside each section, optional. On phones the logo stays clear of it.
    data-tremor-words="…"             on the last section, optional: the words written there. "Your name in lights" if left out.

  Both:
    data-tremor-list="/a.jpg /b.jpg"  on a section, instead of data-tremor-photos: each picture's own address, separated by spaces.
    data-tremor-lights="/a.png …"     with it, on a sponsors section: each logo with a clear background, for the sky.
    data-tremor-cards="/a.png …"      with that: each logo as it really is. The lights turn into it once they have formed the logo.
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

  /* ---------- the sponsors page: your name in lights ---------- */

  // what the background and the phones share: five strips of silhouettes, far to near. Channels hold the shape (0 to .5) and the light on its top edges (.5 to 1)
  const STRIPS = `
precision highp float;
uniform vec4 uStrip[5]; uniform float uT, uCheer;
vec2 row(vec4 s, vec2 p, float i){ float u = (p.x - s.x) * s.z + .5; return vec2(u, (s.y - p.y + sin(uT * 2.2 + u * 38. + i * 2.1) * uCheer) * s.w); }`;

  const NIGHT = `${STRIPS}
uniform vec2 uRes; uniform vec4 uSun, uLogo, uBeam[6]; uniform vec3 uTint; uniform float uHz, uFlash, uDpr, uDawn;
uniform sampler2D tCorona, tNebula, tCrowd, tCity, tGlow;
float rnd(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// front to back: what a nearer row covers is never worked out
void people(inout vec3 c, inout float left, vec2 u, vec3 ch, vec3 tone, vec3 light){
  if (u.y < .004 || left < .004) return; float v = dot(texture2D(tCrowd, vec2(u.x, min(u.y, .99))).rgb, ch), e = max(v * 2. - 1., 0.), a = clamp(v * 2.04, 0., 1.);
  c += left * a * (tone * (1. + e * 9.) + e * e * light); left *= 1. - a;
}
vec3 sky(vec2 p, float up, float big, float on, vec2 e, float smoke){
  float H = uRes.y;
  // night air, lighter over the city
  vec3 c = mix(vec3(.0058, .0210, .0460), vec3(.0005, .0014, .0038), smoothstep(-.02, .46, up)) * (1. + uDawn * .9);
  vec2 nv = (p - .5 * uRes) / big * .62 + .5; float n = texture2D(tNebula, vec2(nv.x + uT * .0006, 1. - nv.y)).r * .6 + texture2D(tNebula, vec2(1. - nv.x, nv.y * .7 + .1)).r * .4; c += n * n * vec3(.008, .030, .066) * (.25 + .75 * smoothstep(.0, .5, up));
  vec2 q = (p - uSun.xy) / uSun.z; float r = length(q), px = 1. / uSun.z, disc = 1. - smoothstep(1. - px, 1. + px, r);
  { vec2 g = p / (26. * uDpr), id = floor(g), w = fract(g) - .5; float s = rnd(id); if (s > .86 && up > .06) { vec2 o = vec2(rnd(id + 7.) - .5, rnd(id + 13.) - .5) * .7; float m = (s - .86) * 7.14; c += exp(-dot(w - o, w - o) * mix(1100., 300., m * m)) * (.10 + .70 * m * m * m) * (.78 + .22 * sin(uT * (1. + m * 2.) + s * 90.)) * vec3(.55, .74, .94) * smoothstep(.06, .34, up) * smoothstep(1., 2., r); } }
  // the eclipse; by the end of the page the sun is coming back
  if (r < 5.) {
    float a = atan(q.y, q.x), R = max(r, 1.), u = fract(a / 6.2831853) * (1536. / 1537.) + .5 / 1537., v = pow(clamp((R - 1.) / 3., 0., 1.), .6667), s = texture2D(tCorona, vec2(u, v)).r; s = mix(s, texture2D(tCorona, vec2(u, clamp(v * (1. + .022 * sin(uT * .21 + a * 3.)), 0., 1.))).r, .5); s *= s * 1.35;
    float I = (1.15 * pow(R, -8.) + .58 * pow(R, -2.6)) * pow(s, 1.45) * smoothstep(5., 2., R) * (1. + .06 * sin(uT * .5 + a * 2.)) + exp(-(R - 1.) * 32.) * .9 + exp(-(R - 1.) * 4.5) * .05; I *= (1. - disc) * uSun.w;
    c += I * vec3(.18, .52, 1.14) + I * I * vec3(.68, .75, .62);
    vec2 b = q - 1.004 * vec2(.60, .80); float k = length(b), f = 2.3 * exp(-k * 20.) + .32 * exp(-k * 6.) + .05 * exp(-k * 1.7) + .45 * exp(-abs(b.y) * 70.) * exp(-abs(b.x) * 2.6) + .28 * exp(-abs(b.x) * 80.) * exp(-abs(b.y) * 2.6); c += f * (.34 + 1.5 * uDawn) * vec3(.56, .84, 1.12);
  }
  // stage beams find the logo in the smoke
  float shaft = 0.; for (int i = 0; i < 6; i++) { vec2 d = p - uBeam[i].xy; float l = dot(d, uBeam[i].zw), w = H * .0028 + max(l, 0.) * .034, k = (d.x * uBeam[i].w - d.y * uBeam[i].z) / w, t = 1. / (1. + k * k * .85); shaft += t * t * t * smoothstep(0., H * .02, l) / (1. + l / H * (1.2 + l / H * 9.)); }
  vec3 air = shaft * smoke * (.060 + .050 * uFlash) * vec3(.30, .70, 1.15);
  // the air glows round the lights, in their colour
  vec2 m = (p - uLogo.xy) / (uLogo.z * 4.) + .5; if (on > .002 && m.x > 0. && m.x < 1. && m.y > 0. && m.y < 1.) air += texture2D(tGlow, vec2(m.x, 1. - m.y)).rgb * vec3(.44, .78, 1.15) * .30 * on * (1. + .5 * uFlash);
  // light spills from the stage
  air += exp(-e.x * e.x) * exp(-abs(e.y) * mix(30., 15., step(0., e.y))) * vec3(.020, .066, .130) * (.55 + .55 * smoke) * (.75 + .55 * on + .9 * uFlash + .5 * uDawn);
  return c + air * (1. - disc * .75);
}
void main(){
  vec2 p = gl_FragCoord.xy; float H = uRes.y, up = (p.y - uHz) / H, big = max(uRes.x, H), on = uLogo.w;
  vec2 e = vec2((p.x - uLogo.x) / (uRes.x * .42 + H * .10), up - .012), u1 = row(uStrip[1], p, 1.), u2 = row(uStrip[2], p, 2.), u3 = row(uStrip[3], p, 3.), u4 = row(uStrip[4], p, 4.), w = vec2((p.x - uStrip[0].x) * uStrip[0].z + .5, (uStrip[0].y - p.y) * uStrip[0].w);
  // the crowd, lit by whatever hangs above it
  float lit = (.20 + .95 * on + 1.2 * uFlash + .8 * uDawn) * (.45 + .55 * exp(-e.x * e.x * .6)), left = 1.; vec3 L = mix(vec3(.50, .80, 1.1), uTint * vec3(.62, .86, 1.1), .6) * lit, c = vec3(0.);
  people(c, left, u4, vec3(0., 0., 1.), vec3(.0003, .0008, .0020), L * .42);
  people(c, left, u3, vec3(0., 1., 0.), vec3(.0008, .0024, .0054), L * .30);
  people(c, left, u2, vec3(0., 1., 0.), vec3(.0014, .0044, .0094), L * .30);
  if (up < .03) c += left * exp(-max(up + .03, 0.) * 40.) * step(-.06, up) * smoothstep(-.06, -.01, up) * vec3(.002, .008, .016) * (1. + on);
  people(c, left, u1, vec3(1., 0., 0.), vec3(.0024, .0078, .0165), L * .20);
  float smoke = texture2D(tNebula, abs(fract(vec2(p.x / big * .35 + uT * .003, p.y / big * .25 - uT * .005)) * 2. - 1.) * .96 + .02).r * 1.1 + .45;
  if (left > .004) {
    // the city and its stage, then the sky
    vec3 t = vec3(0.); float rim = 0.; if (w.y > .004) { t = texture2D(tCity, vec2(w.x, min(w.y, .99))).rgb; rim = t.r * (1. - texture2D(tCity, vec2(w.x, clamp(w.y - 1.6 * uDpr * uStrip[0].w, .004, .99))).r); }
    vec3 far = t.r < .996 ? sky(p, up, big, on, e, smoke) : vec3(0.); far = mix(far, vec3(.0016, .0046, .0096) + vec3(.004, .014, .030) * smoothstep(.10, 0., up), t.r) + rim * (.30 + .9 * on + .8 * uFlash) * vec3(.030, .072, .115) + t.g * vec3(.34, .62, .86) * (.7 + .3 * sin(uT * 2. + p.x)); c += left * far;
  }
  c = 1. - exp(-c * 2.0); c = pow(c, vec3(1. / 2.2)); c = mix(c, c * c * (3. - 2. * c), .45); float z = fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); gl_FragColor = vec4(c + (z - .5) * 1.8 / 255., 1.);
}`;

  // hides what stands behind nearer people
  const HIDE = `
uniform sampler2D tCrowd;
float hid(vec2 p, float i){
  float a = 0.; vec2 u;
  if (i < 1.5) { u = row(uStrip[2], p, 2.); if (u.y > .004) a = texture2D(tCrowd, vec2(u.x, min(u.y, .99))).g * 2.04; }
  if (i < 2.5) { u = row(uStrip[3], p, 3.); if (u.y > .004) a = max(a, texture2D(tCrowd, vec2(u.x, min(u.y, .99))).g * 2.04); }
  if (i < 3.5) { u = row(uStrip[4], p, 4.); if (u.y > .004) a = max(a, texture2D(tCrowd, vec2(u.x, min(u.y, .99))).b * 2.04); }
  return 1. - clamp(a, 0., 1.);
}`;
  const DOT = 'float r=dot(d,d);float f=(exp(-r*17.)*1.2+exp(-r*4.)*.10)*smoothstep(1.,.7,r);';

  // one light: home is a phone in the crowd, aT its place in the logo. uP: 0 in the crowd, 1 in the logo. uUp: where the whole logo is on its way up to the sun
  const LIGHT_V = `
precision highp float;
attribute vec4 aT, aC, aS; uniform vec2 uRes, uHome; uniform vec4 uLogo, uUp, uTouch, uRip; uniform float uT, uP, uA, uDpr, uTurn, uGap, uFlash, uTail; varying vec4 vC;
vec2 way(float e, vec2 H, vec2 T){                                 // up from the crowd, round in strands, and into place. It only ever climbs
  float a = floor(aS.x * 7.) * .9 + aS.w * .8, k = 1. - e, up = T.y - H.y; vec2 A = H + vec2((uLogo.x - H.x) * .18, up * .50), B = vec2(uLogo.x + cos(a) * uLogo.z * 1.45, T.y - uLogo.z * (.10 + .30 * aS.w));
  return k * k * k * H + 3. * k * k * e * A + 3. * k * e * e * B + e * e * e * T;
}
void main(){
  float late = aS.x * .26 + (aT.x * .5 + .5) * .16, e = clamp((uP - late - aT.w * uTail) / .58, 0., 1.), t = 1. - pow(1. - e, 2.2), cs = cos(uTurn), sn = sin(uTurn), z = (aS.w - .5) * .08;
  vec3 q = vec3(aT.x * cs + z * sn, aT.y + .008 * sin(uT * 1.4 + aT.x * 3.), z * cs - aT.x * sn);
  vec2 p = way(t, vec2(aS.y * uRes.x, mix(uHome.x, uHome.y, aS.z * aS.z)), uLogo.xy + q.xy / (1. + q.z * .30) * uLogo.z);
  float k = uUp.w; p = uUp.xy + (p - uLogo.xy) * uUp.z;
  vec2 d = p - uTouch.xy; float l = length(d) + 1.; p += d / l * exp(-l * l / (uTouch.z * uTouch.z)) * uTouch.w * uTouch.z * .9;
  vec2 rv = p - uRip.xy; float rd = length(rv) + 1., wave = uRip.w * exp(-pow((rd - uRip.z) / (uRes.y * .05), 2.)); p += rv / rd * wave * uLogo.z * .07;
  float fly = sin(3.14159 * e), land = smoothstep(.9, 1., e), twinkle = .74 + .26 * sin(uT * (2. + 5. * aS.w) + aS.x * 40.), sweep = exp(-pow((aT.x + aT.y * .35 - mod(uT * .55, 4.2) + 2.1) * 4.5, 2.));
  float b = mix(smoothstep(0., .12, e) * (.55 + .45 * fly), 1., land) * twinkle * aT.z * (1. + wave * 1.6) * (1. + (sweep * .9 + uFlash * .8) * land * (1. - k)) * mix(1., .45, k) * step(.001, e) * (1. - step(.5, aT.w));
  vC = vec4(aC.rgb * b * uA, 1.); gl_PointSize = max(uGap * mix(1., 1.25, fly) * uUp.z, .8 * uDpr) * 2.9; gl_Position = vec4(p / uRes * 2. - 1., 0., 1.);
}`;
  const BEHIND = `${STRIPS}${HIDE}\nuniform float uLow; varying vec4 vC; float near(){ return gl_FragCoord.y < uLow ? hid(gl_FragCoord.xy, 3.) : 1.; }`;       // lights start behind the nearest heads
  const LIGHT_F = `${BEHIND}void main(){ vec2 d = gl_PointCoord * 2. - 1.; ${DOT} gl_FragColor = vec4(vC.rgb * f * near(), 1.); }`;
  const TAIL_F = `${BEHIND}void main(){ gl_FragColor = vec4(vC.rgb * near(), 1.); }`;

  // the first screen: lights keep rising from the crowd and circle the sun
  const STREAM_V = `${STRIPS}
attribute vec4 aS; uniform vec2 uRes, uHome; uniform vec4 uSun; uniform float uA, uDpr, uTail; attribute float aE; varying vec4 vC;
void main(){
  float n = fract(aS.w * 9.7), t = fract(aS.x + uT * .050 * (.75 + .5 * n)) - aE * uTail, e = clamp(t / .50, 0., 1.), a = aS.y * 6.2831853 + t * 7.5, R = uSun.z * (1.75 + .85 * n * n + .10 * sin(aS.z * 40. + t * 9.)) * (1. + .5 * smoothstep(.7, 1., t));
  vec3 o = vec3(cos(a) * R, sin(a) * R * .30, sin(a) * R); vec2 O = uSun.xy + vec2(o.x * .966 - o.y * .259, o.x * .259 + o.y * .966), H = vec2(aS.y * uRes.x, mix(uHome.x, uHome.y, aS.z * aS.z)); float k = 1. - e; e = 1. - k * k; k = 1. - e;
  vec2 A = H + vec2((uSun.x - H.x) * .1, (O.y - H.y) * .55), B = vec2(mix(uSun.x + sign(H.x - uSun.x) * uSun.z * 2.6, O.x, .35), mix(H.y, O.y, .86)), p = k * k * k * H + 3. * k * k * e * A + 3. * k * e * e * B + e * e * e * O;
  float back = step(0., o.z) * step(length(p - uSun.xy), uSun.z * 1.01) * step(.6, e), b = smoothstep(0., .04, t) * smoothstep(1., .78, t) * (1. - back) * (.55 + .45 * sin(uT * (1.5 + 3. * n) + aS.w * 50.)) * (o.z < 0. ? 1. : .62) * step(aE, .5);
  vC = vec4(vec3(.72, .90, 1.) * b * uA, 1.); gl_PointSize = uDpr * (1.05 + .9 * n) * 3.2; gl_Position = vec4(p / uRes * 2. - 1., 0., 1.);
}`;

  // torches in the crowd
  const TORCH_V = `${STRIPS}
attribute vec4 aF; uniform vec2 uRes, uHome; uniform vec4 uRip; uniform float uDpr, uGlow; varying vec4 vC; varying float vI;
void main(){
  vec2 p; float s, b, n = fract(aF.w * 7.3); vI = aF.z;
  if (aF.z < .75) { vec4 k = uStrip[1]; float u = aF.x + floor((uRes.x * .5 - k.x) * k.z + .5 + (aF.w - .5) * 2.); p = vec2(k.x + (u - .5) / k.z, k.y + sin(uT * 2.2 + u * 38. + 2.1) * uCheer - aF.y / k.w); s = 1.35 * uDpr; }
  else { p = vec2(aF.x * uRes.x, mix(uHome.x, uHome.y, aF.y)); s = (.55 + 1.7 * aF.y) * (.6 + .8 * n) * uDpr; }
  b = .5 + .5 * sin(uT * (.8 + n * 1.9) + aF.w * 60.); b = .16 + .84 * b * b; float wave = uRip.w * exp(-pow((length(p - uRip.xy) - uRip.z) / (uRes.y * .05), 2.)); b += wave * 1.8; s *= 1. + wave * .8;
  vC = vec4(vec3(.74, .91, 1.) * b * uGlow, 1.); gl_PointSize = s * 6.5; gl_Position = vec4(p / uRes * 2. - 1., 0., 1.);
}`;
  const TORCH_F = `${STRIPS}${HIDE}
varying vec4 vC; varying float vI; void main(){ vec2 d = gl_PointCoord * 2. - 1.; ${DOT} gl_FragColor = vec4(vC.rgb * f * hid(gl_FragCoord.xy, vI), 1.); }`;

  // phones that film the show: each screen has the logo on it
  const PHONE_V = `${STRIPS}
attribute vec4 aF; attribute vec2 aG; uniform vec2 uRes; uniform float uMost; varying vec2 vR; varying float vI, vS, vK, vW;
void main(){
  vec4 k = aF.z < 1.5 ? uStrip[1] : aF.z < 2.5 ? uStrip[2] : aF.z < 3.5 ? uStrip[3] : uStrip[4]; float n = floor((uRes.x * .5 - k.x) * k.z + .5 + aF.w - .5), u = aF.x + n; vI = aF.z;
  vec2 p = vec2(k.x + (u - .5) / k.z, k.y + sin(uT * 2.2 + u * 38. + aF.z * 2.1) * uCheer - aF.y / k.w); vS = aG.y / k.w; vW = step(.8, aG.x); vR = vec2(cos(aG.x - vW * 1.5708), sin(aG.x - vW * 1.5708)); gl_PointSize = min(vS * 2.4, uMost); vK = min(2.4, uMost / vS); gl_Position = vec4(p / uRes * 2. - 1., 0., 1.);
}`;
  const PHONE_F = `${STRIPS}${HIDE}
uniform sampler2D tShot; uniform float uShot, uFlash; varying vec2 vR; varying float vI, vS, vK, vW;
void main(){
  vec2 d = (gl_PointCoord * 2. - 1.) * vK; d = vec2(d.x * vR.x + d.y * vR.y, d.y * vR.x - d.x * vR.y); vec2 b = abs(d) - mix(vec2(.41, .90), vec2(.90, .41), vW), at = vec2(0., -.20 * (1. - vW)); float sd = length(max(b, 0.)) + min(max(b.x, b.y), 0.) - .05, px = 2. / vS, s = 1. - smoothstep(-px, px, sd);
  vec3 c = mix(vec3(.010, .034, .070), vec3(.050, .150, .270), smoothstep(-.3, .55, d.y * (1. + vW))); c *= 1. - .75 * smoothstep(.30, .62, d.y * (1. + vW * .6));
  vec2 m = (d - at) / .78 + .5; float l = length(d - at);
  if (uShot > .5) { if (m.x > 0. && m.x < 1. && m.y > 0. && m.y < 1.) { vec4 t = texture2D(tShot, m); c += t.rgb * t.a * (1.1 + uFlash); } } else c += (exp(-abs(l - .20) * 16.) * 1.1 + exp(-l * 3.5) * .22) * step(.185, l) * vec3(.55, .82, 1.);
  c += (1. - smoothstep(.055, .075, length(d - mix(vec2(0., .72), vec2(.74, 0.), vW)))) * vec3(.75, .88, .95); float h = hid(gl_FragCoord.xy, vI); c = pow(1. - exp(-c * 1.5), vec3(.4545));
  float halo = exp(-max(sd, 0.) * 5.5) * (1. - s) * smoothstep(vK, vK * .62, length(d)) * .10; gl_FragColor = vec4((c * s + halo * vec3(.45, .78, 1.)) * h, s * h);
}`;

  // the logo itself, faint and sharp behind its lights, and small once it has its place in the sky
  const LOGO_V = 'precision highp float;attribute vec2 p;uniform vec2 uRes;uniform vec4 uBox;varying vec2 v;void main(){vec3 q=vec3(p.x*cos(uBox.w),p.y,-p.x*sin(uBox.w));float w=1.+q.z*.30;v=vec2(p.x,-p.y)*.5+.5;gl_Position=vec4(((uBox.xy+q.xy/w*uBox.z)/uRes*2.-1.)*w,0.,w);}';
  const LOGO_F = 'precision mediump float;uniform sampler2D tLogo;uniform float uA,uSweep;varying vec2 v;void main(){vec4 c=texture2D(tLogo,v);float s=exp(-pow((v.x-v.y*.35-uSweep)*7.,2.));gl_FragColor=vec4(c.rgb*c.a*uA*(1.+s*.7),1.);}';
  const STAR_V2 = 'precision highp float;attribute vec2 p;uniform vec2 uRes;uniform vec4 uBox;varying vec2 v;void main(){v=p;gl_Position=vec4((uBox.xy+p*uBox.z)/uRes*2.-1.,0.,1.);}';
  const STAR_F2 = 'precision mediump float;uniform vec3 uTint;uniform float uA;varying vec2 v;void main(){float r=length(v),f=exp(-r*16.)*1.5+exp(-r*5.)*.22+exp(-abs(v.x)*42.)*exp(-abs(v.y)*5.)*.6+exp(-abs(v.y)*42.)*exp(-abs(v.x)*5.)*.6;gl_FragColor=vec4(uTint*f*uA*smoothstep(1.,.6,r),1.);}';

  const PHONES = [[.014,.227,-.067,.025,.050,.242,.061,.023,.114,.238,-.056,.024,.136,.230,.022,.025,.153,.231,1.553,.025,.190,.244,-.004,.023,.219,.226,-.031,.024,.274,.235,-.113,.024,.314,.234,-.117,.025,.349,.229,.055,.025,.400,.244,.140,.022,.416,.237,.173,.025,.451,.248,-.134,.023,.490,.247,-.074,.022,.504,.233,-1.710,.024,.613,.219,.067,.025,.663,.234,-.044,.022,.679,.241,-1.539,.023,.696,.232,-.041,.025,.765,.245,1.577,.024,.828,.241,.109,.023,.848,.239,-.030,.023,.865,.236,1.543,.023,.899,.233,.136,.025,.914,.234,-.012,.024,.987,.248,-.026,.023,.010,.298,.169,.025,-.004,.292,-.052,.025,.051,.282,1.556,.029,.066,.279,-.048,.029,.105,.284,-.004,.026,.149,.288,-1.519,.027,.179,.285,.076,.025,.166,.288,-.173,.025,.180,.283,-.160,.026,.199,.288,1.749,.026,.224,.265,-.155,.028,.238,.265,-.071,.028,.328,.294,-1.689,.029,.369,.289,1.628,.028,.421,.295,.058,.025,.440,.280,-1.457,.025,.443,.276,-.020,.025,.460,.283,1.724,.025,.514,.291,.128,.025,.553,.281,.012,.025,.674,.297,-.070,.027,.675,.292,.043,.027,.748,.289,.069,.027,.802,.278,-.024,.026,.857,.296,.114,.025,.898,.275,1.639,.026,.934,.268,-.008,.027,.936,.272,-1.524,.026,.082,.323,.059,.031,.124,.329,-.024,.033,.104,.343,-1.700,.033,.194,.323,-1.476,.031,.407,.329,-.045,.031,.472,.331,-.062,.031,.519,.334,-.112,.032,.563,.332,.036,.034,.582,.337,1.541,.034,.589,.351,-.140,.029,.678,.338,-.160,.029,.719,.334,1.748,.031,.773,.325,1.563,.031,.982,.329,-.078,.033,.043,.398,1.410,.035,.077,.382,-.127,.037,.241,.370,.005,.038,.279,.396,.001,.034,.298,.355,-.156,.038,.349,.368,.136,.038,.381,.408,-.037,.033,.434,.375,-.124,.037,.457,.372,.160,.037,.486,.367,-.036,.037,.876,.382,-.056,.033,.932,.386,-.141,.037,.995,.383,.065,.034,.143,.434,-.014,.045,.171,.425,.140,.041,.242,.422,.139,.044,.477,.434,1.462,.043,.568,.444,1.567,.040,.574,.464,1.635,.042,.862,.435,-.055,.044,.837,.423,-.049,.044,.868,.429,-.063,.045,.929,.434,-.023,.041], [.183,.304,1.688,.070,.312,.299,.023,.070,.510,.335,.178,.065,.509,.332,-.096,.070,.658,.297,.003,.069,.723,.352,-.162,.065,.829,.307,.047,.064,-.010,.411,.042,.087,.102,.420,-.014,.084,.193,.455,-.024,.081,.250,.422,-.057,.076,.466,.437,.148,.082,.655,.410,.033,.086,.619,.395,-.011,.086,.720,.426,.095,.085,.793,.397,-.042,.087,.871,.454,-.033,.081,.968,.442,-.033,.084], [.078,.366,-.056,.138,.264,.346,.166,.141,.290,.383,-.177,.148,.739,.364,.053,.152,.871,.353,-1.582,.152]];       // where people hold up their phones in crowd.png: x, y, tilt, size for each strip

  class Show {
    constructor(el, crowd, city) {
      const g = el.gl; this.el = el; this.g = g; const P = (v, f) => { const p = el.program(v, f); p.a = {}; const n = g.getProgramParameter(p.p, g.ACTIVE_ATTRIBUTES); for (let i = 0; i < n; i++) { const { name } = g.getActiveAttrib(p.p, i); p.a[name] = g.getAttribLocation(p.p, name); } return p; };
      Object.assign(this, { night: P(QUAD, NIGHT), light: P(LIGHT_V, LIGHT_F), tail: P(LIGHT_V, TAIL_F), stream: P(STREAM_V, LIGHT_F), comet: P(STREAM_V, TAIL_F), torch: P(TORCH_V, TORCH_F), phone: P(PHONE_V, PHONE_F), logo: P(LOGO_V, LOGO_F), glint: P(STAR_V2, STAR_F2) });
      this.most = g.getParameter(g.ALIASED_POINT_SIZE_RANGE)[1] || 64; this.crowd = this.wrap(crowd); this.city = this.wrap(city); this.tri = el.buffer(new Float32Array([-1, -1, 3, -1, -1, 3])); this.quad = el.buffer(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
      let k = 11; const rnd = () => (k = (k * 16807) % 2147483647) / 2147483647; this.rnd = rnd; this.max = 8000; this.flow = el.touch ? 1500 : 2200;
      const seed = Float32Array.from({ length: this.max * 4 }, rnd), two = new Float32Array(this.max * 8), ends = new Float32Array(this.max * 2); for (let i = 0; i < this.max; i++) { two.set(seed.subarray(i * 4, i * 4 + 4), i * 8); two.set(seed.subarray(i * 4, i * 4 + 4), i * 8 + 4); ends[i * 2 + 1] = 1; } this.seed = el.buffer(seed); this.seed2 = el.buffer(two); this.ends = el.buffer(ends);
      const t = [], f = [], a = []; PHONES[0].forEach((_, j, q) => { if (j % 4 === 0) for (const d of [0, .5]) t.push(q[j] + d, q[j + 1], .5, rnd()); }); for (let i = 0; i < 560; i++) { const y = Math.pow(rnd(), 1.7); t.push(rnd(), y, y < .22 ? 1 : y < .5 ? 2 : 3, rnd()); } this.torches = el.buffer(new Float32Array(t)); this.lamps = t.length / 4;
      for (const [i, s] of [[1, 2], [1, 3], [2, 4]]) for (let j = 0; j < PHONES[i].length; j += 4) for (const n of [-1, 0, 1, 2]) { f.push(PHONES[i][j], PHONES[i][j + 1], s, n + .5); a.push(PHONES[i][j + 2], PHONES[i][j + 3]); } this.phones = el.buffer(new Float32Array(f)); this.tilts = el.buffer(new Float32Array(a)); this.held = a.length / 2;
      Object.assign(this, { items: [], groups: [], key: '', now: null, going: [], flash: 0, orbit: 0, rest: 0, rise: 1, sign: null, on: 0, air: null });
    }
    wrap(img) { const g = this.g, t = this.el.texture(img, 'sheet'); g.bindTexture(g.TEXTURE_2D, t); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.REPEAT); return t; }
    picture(src, mips) { const g = this.g, t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, src); if (mips) g.generateMipmap(g.TEXTURE_2D); [[g.TEXTURE_MIN_FILTER, mips ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]].forEach(([k, v]) => g.texParameteri(g.TEXTURE_2D, k, v)); return t; }

    /* turns a picture with a clear background into lights: one for every dot it covers */
    swarm(draw, across) {
      const S = 384, pad = (n) => { const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; return [c, x]; }, [c, x] = pad(S); draw(x, S); const im = x.getImageData(0, 0, S, S), d = im.data; let all = 0, pale = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 127) { all++; if (Math.min(d[i], d[i + 1], d[i + 2]) > 200) pale++; }
      const mixed = pale > all * .04;          // black parts become white light, or stay unlit when the logo has white parts of its own
      for (let i = 0; i < d.length; i += 4) { if (!d[i + 3]) continue; const m = Math.max(d[i], d[i + 1], d[i + 2]), n = Math.min(d[i], d[i + 1], d[i + 2]); if (m < 76 && m - n < 42) { if (mixed) d[i + 3] *= .12; d[i] = 232; d[i + 1] = 245; d[i + 2] = 255; } else { const k = Math.min(3.2, 250 / m); for (let j = 0; j < 3; j++) d[i + j] = Math.min(255, d[i + j] * k * .90 + 25); } }
      x.putImageData(im, 0, 0); const fine = all < S * S * .12 ? .84 : 1, R = Math.round(clamp(across / Math.max(2.7 * fine, 4 / this.el.dpr), 84, 168)), [dots, y] = pad(R), [half, z] = pad(S / 2), [small, w] = pad(128), [mist, v] = pad(48); z.drawImage(c, 0, 0, S / 2, S / 2); y.drawImage(half, 0, 0, R, R); w.drawImage(half, 3, 3, 122, 122); v.drawImage(small, 12, 12, 24, 24);
      const e = y.getImageData(0, 0, R, R).data, P = [], C = [], id = [], sum = [0, 0, 0]; let n = 0; for (let i = 0; i < R * R; i++) if (e[i * 4 + 3] > 64) id.push(i); for (let i = id.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [id[i], id[j]] = [id[j], id[i]]; }
      for (const i of id.slice(0, this.max)) { const a = e[i * 4 + 3] / 255; P.push(((i % R) + .5) / R * 2 - 1, 1 - (Math.floor(i / R) + .5) / R * 2, a, 0); C.push(e[i * 4], e[i * 4 + 1], e[i * 4 + 2], 255); for (let j = 0; j < 3; j++) sum[j] += e[i * 4 + j] * a; n += a; }
      const m = Math.min(id.length, this.max), k = Math.min(m, 3000), P2 = new Float32Array(k * 8), C2 = new Uint8Array(k * 8); for (let i = 0; i < k; i++) for (const q of [0, 1]) { P2.set([P[i * 4], P[i * 4 + 1], P[i * 4 + 2], q], (i * 2 + q) * 4); C2.set(C.slice(i * 4, i * 4 + 4), (i * 2 + q) * 4); }
      return { pos: this.el.buffer(new Float32Array(P)), col: this.el.buffer(new Uint8Array(C)), pos2: this.el.buffer(P2), col2: this.el.buffer(C2), n: m, n2: k * 2, gap: 2 / R, big: this.picture(c), small: this.picture(small, true), mist: this.el.texture(this.blur(v)), tint: sum.map((q) => q / Math.max(n, 1) / 255) };
    }
    blur(x) {                                                                    // a soft glow in the logo's own colours
      const N = 48, d = x.getImageData(0, 0, N, N).data; let a = new Float32Array(N * N * 3); for (let i = 0; i < N * N; i++) for (let j = 0; j < 3; j++) a[i * 3 + j] = d[i * 4 + j] * d[i * 4 + 3] / 255;
      for (let pass = 0; pass < 6; pass++) { const b = new Float32Array(a.length), [u, v] = pass % 2 ? [3, N * 3] : [N * 3, 3], R = pass < 2 ? 2 : 3; for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) for (let q = 0; q < 3; q++) { let s = 0; for (let k = Math.max(0, j - R); k <= Math.min(N - 1, j + R); k++) s += a[i * u + k * v + q]; b[i * u + j * v + q] = s / (2 * R + 1); } a = b; }
      const im = new ImageData(N, N); for (let i = 0; i < N * N; i++) { const X = Math.min(i % N, N - 1 - i % N), Y = Math.floor(i / N), k = ease(Math.min(X, Y, N - 1 - Y) / 7) * 1.5; for (let j = 0; j < 3; j++) im.data[i * 4 + j] = Math.min(255, a[i * 3 + j] * k); im.data[i * 4 + 3] = 255; } return im;
    }

    lay() {
      const el = this.el, sets = [...el.sets.values()].sort((a, b) => a.n - b.n), key = sets.map((s) => `${s.n}:${s.count}`).join(); if (key === this.key) return; this.key = key; (this.pics || []).forEach((p) => p.remove()); this.pics = []; this.items = [];
      this.groups = sets.map((set) => { const n = set.items.length || Math.ceil(set.count / set.each), G = { set, at: 0, list: Array.from({ length: n }, (_, i) => ({ set, i, photo: i * set.each, lit: 0, glow: 0, flare: 0, pts: null })) }; this.items.push(...G.list); return G; });
    }
    async load(G, across) {
      if (G.asked) return; G.asked = 1; const el = this.el, set = G.set, pause = () => new Promise((r) => setTimeout(r, 16)); let p = null; try { if (!set.sheet) throw 0; p = await el.image(set.dir + 'lights.png'); } catch (e) { /* no lights.png: cut the logos out of the pictures */ }
      for (const it of G.list) {
        try { const own = set.lights[it.i], q = p || (own ? await el.image(own) : cut(await el.image(set.url(it.photo)))), c = p ? p.width / 4 : q.width; if (!el.gl || el.gl.isContextLost()) return; it.pts = this.swarm((x, S) => x.drawImage(q, p ? it.i % 4 * c : 0, p ? Math.floor(it.i / 4) * c : 0, c, c, 0, 0, S, S), across); } catch (e) { it.gone = true; }
        el.wake(); await pause();
      }
    }

    /* where things stand on the first screen, in a group and at the end, in CSS pixels */
    views() {
      const el = this.el, { w, h, portrait: P } = el, key = [w, h, Math.round(el.below || 0), Math.round(el.beside || 0), this.items.length].join(); if (key === this.viewKey) return this.V; this.viewKey = key;
      const side = !P && el.beside && el.beside < w * .60, X = P ? w * .5 : w * .705, top = el.below || h * .32, hero = P ? { ex: w * .5, ey: Math.max(top + h * .135, h * .44), er: Math.min(w * .155, h * .078), hz: h * .795 } : { ex: side ? X : w * .5, ey: side ? h * .36 : Math.max(top + h * .15, h * .46), er: Math.min(w * .070, h * .115), hz: h * .79 };
      Object.assign(hero, { lx: hero.ex, ly: hero.ey, half: hero.er * 2, room: hero.er * 2 }); const group = P ? { ex: w * .5, ey: h * .112, er: Math.min(w * .080, h * .038), lx: w * .5, ly: h * .346, half: Math.min(w * .385, h * .164), hz: h * .622 } : { ex: X, ey: h * .118, er: Math.min(w * .030, h * .048), lx: X, ly: h * .408, half: Math.min(w * .175, h * .215), hz: h * .795 }; group.room = group.er * 2;
      const last = P ? { ex: w * .5, ey: h * .254, er: Math.min(w * .088, h * .042), lx: w * .5, ly: h * .492, half: Math.min(w * .42, h * .24), hz: h * .666, room: Math.min(w * .44, h * .172) } : { ex: X, ey: h * .290, er: Math.min(w * .034, h * .056), lx: X, ly: h * .628, half: Math.min(w * .165, h * .27), hz: h * .860, room: Math.min(w * .235, h * .265) };
      // the sponsors stand round the sun in rings, as large as they fit
      const n = this.items.length, M = last.room; let wreath = [[M, n, M * .2]]; for (let d = M * .66; d > 6 && n; d *= .97) { const rings = []; let left = n; for (let r = Math.max(last.er * 1.75 + d * .5, M * .36); r + d * .5 <= M && left > 0; r += d * 1.08) { const c = Math.floor(TAU * r / (d * 1.10)); rings.push([r, c, d]); left -= c; } if (left <= 0) { const sum = rings.reduce((s, q) => s + q[0], 0); let rest = n; wreath = rings.map(([r], i) => { const c = i === rings.length - 1 ? rest : Math.round(n * r / sum); rest -= c; return [r, c, d]; }); break; } }
      this.places = []; wreath.forEach(([r, c, d], k) => { for (let i = 0; i < c; i++) { const a = -Math.PI / 2 + TAU * (i + (k % 2) * .5) / c; this.places.push([Math.cos(a) * r, Math.sin(a) * r, d / 2]); } });
      return (this.V = { hero, group, last });
    }
    view(s) {
      const { hero, group, last } = this.views(), N = this.groups.length, a = ease(s), b = ease(s - N), o = {}, { h, portrait: P, cards = {} } = this.el, see = Math.min(h, this.see || innerHeight), fit = (n, need) => (P && cards[n] ? clamp((see - 14 - cards[n]) / (h * need), .55, 1) : 1), n = clamp(Math.floor(s), 1, Math.max(N, 1)), at = N ? this.groups[n - 1].set.n : 1, to = N && n < N ? this.groups[n].set.n : at;
      const g = mix(fit(at, .640), fit(to, .640), ease(s - n)), z = fit('last', .700); for (const k in hero) { const flat = k === 'ex' || k === 'lx'; o[k] = mix(mix(hero[k], group[k] * (flat ? 1 : g), a), last[k] * (flat ? 1 : z), b); } o.b = b; o.a = a; return o;
    }
    slot(i, v) { const n = this.items.length, a = -Math.PI / 2 + Math.ceil(i / 2) * (i % 2 ? 1 : -1) * Math.min(.34, 3.9 / Math.max(n, 1)), r = v.er * mix(1.62, 2.2, v.a), q = v.room / Math.max(this.V.last.room, 1), k = (this.places[i] || [0, 0, 1]).map((x) => x * mix(1, q, v.b)), b = ease(v.b * 1.5 - .3); return { x: v.ex + mix(Math.cos(a) * r, k[0], b), y: v.ey + mix(Math.sin(a) * r, k[1], b), half: mix(v.er * .30, k[2], b), open: b }; }

    /* the real logo, k: how much of it shows. x, y, half in CSS pixels */
    card(it, k, x, y, half) {
      if (!it.set) return 0; const url = it.set.cards[it.i]; if (!url) return 0;
      if (k < .004) { if (it.img && it.shown) { it.img.style.visibility = 'hidden'; it.img.style.opacity = it.shown = 0; } return 0; }
      if (!it.img) { it.img = new Image(); it.img.alt = ''; it.img.decoding = 'async'; it.img.onload = () => this.el.wake(); it.img.src = url; this.el.shadowRoot.append(it.img); this.pics = (this.pics || []).concat(it.img); }
      if (!it.img.complete || !it.img.naturalWidth) return 0;
      const d = this.el.dpr / this.el.scale, n = Math.round(half * 2), st = it.img.style; it.shown = k; st.visibility = 'visible'; st.opacity = k.toFixed(3); st.width = st.height = n + 'px'; st.transform = `translate(${Math.round((x - n / 2) * d) / d}px,${Math.round((y - n / 2) * d) / d}px)`; return k;
    }

    /* whose name is in the sky */
    turn(dt, s) {
      const N = this.groups.length, el = this.el, calm = el.calm, g = Math.round(s), c = this.now; let want = c && c.it, G = null;
      if (g <= 0) want = null; else if (g > N) want = this.sign; else { G = this.groups[g - 1]; if (!calm && c && c.it.set === G.set && c.p >= 1 && G.list.length > 1 && (this.rest += dt) > (this.stay || 3.6)) { let n = G.at; do n = (n + 1) % G.list.length; while (n !== G.at && !G.list[n].pts); G.at = n; this.rest = this.stay = 0; } want = G.list[G.at]; if (want.gone) { const i = G.list.findIndex((x) => x.pts); if (i >= 0) want = G.list[G.at = i]; } }
      if (want !== (c && c.it) && (!want || want.pts)) { if (c) this.going.push({ ...c, up: 0, a: 1 }); this.now = want ? { it: want, p: calm ? 1 : 0, card: calm ? 1 : 0 } : null; this.rest = 0; }
      const n = this.now; if (n && n.p < 1) { n.p = Math.min(1, n.p + dt / 2.1); el.busy = Math.max(el.busy, .2); if (n.p >= 1) this.flash = 1; } if (n && n.p > .93 && n.card < 1) { n.card = Math.min(1, n.card + dt / .5); el.busy = Math.max(el.busy, .2); }
      for (const o of this.going) { if (calm) o.up = 1; o.up += dt / 1.5; o.card = Math.max(0, (o.card || 0) - dt / .3); if (o.it.sign) o.a -= dt / .5; if (o.up >= 1) { o.a = 0; if (!o.it.lit) o.it.flare = 1; o.it.lit = 1; } el.busy = Math.max(el.busy, .2); } this.going = this.going.filter((o) => o.a > 0);
      const all = s > N + .3; for (const it of this.items) { it.glow += ((it.lit || all ? 1 : 0) - it.glow) * Math.min(1, calm ? 1 : dt * 3); it.flare *= Math.exp(-dt * 2); } this.flash *= Math.exp(-dt * 2.4); if (this.flash > .02) el.busy = Math.max(el.busy, .1);
      this.rise += ((g <= 0 ? 1 : 0) - this.rise) * Math.min(1, calm ? 1 : dt * 2.2); const mark = n && n.it.set ? `${n.it.set.n}/${n.it.i}` : ''; if (mark !== this.mark) { this.mark = mark; for (const q of this.groups) (q.set.els || []).forEach((e, i) => e.toggleAttribute('data-tremor-on', `${q.set.n}/${i}` === mark)); }
    }
    pick(n, i) { const G = this.groups.find((x) => x.set.n === n); if (!G || !G.list[i] || !G.list[i].pts || (this.now && this.now.it === G.list[i])) return false; G.at = i; this.rest = 0; this.stay = 7; this.el.wake(); return true; }
    words() {
      const el = this.el; if (this.sign && this.sign.fonts === el.fonts) return; const old = this.sign, last = [...document.querySelectorAll('[data-tremor-group]')].pop(), say = ((last && last.getAttribute('data-tremor-words')) || 'Your name in lights').toUpperCase().split(/\s+/), own = document.fonts ? [...document.fonts].map((f) => f.family).find((f) => /syncopate/i.test(f)) : '', face = `${own ? `"${own.replace(/"/g, '')}", ` : ''}Syncopate, Michroma, "Arial Black", system-ui, sans-serif`;
      let cutAt = 1, best = 1e9; for (let i = 1; i < say.length; i++) { const k = Math.abs(say.slice(0, i).join(' ').length - say.slice(i).join(' ').length); if (k < best) { best = k; cutAt = i; } } const lines = [say.slice(0, cutAt).join(' '), say.slice(cutAt).join(' ')].filter(Boolean);
      const it = { sign: true, fonts: el.fonts, pts: this.swarm((x, R) => { x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#e6f6ff'; x.font = `700 100px ${face}`; const k = Math.min(.30, .98 / Math.max(...lines.map((q) => x.measureText(q).width)) * 100) * R; x.font = `700 ${k}px ${face}`; lines.forEach((q, i) => x.fillText(q, R / 2, R / 2 + (i - (lines.length - 1) / 2) * k * 1.32)); }, this.views().last.half * 2) }; this.sign = it; if (old && this.now && this.now.it === old) this.now.it = it;
    }
    /* one chosen moment, for posters and screenshots: which logo of the group, and how far it has formed */
    stage(s, i = 0, p = 1) {
      this.lay(); this.words(); const N = this.groups.length, g = Math.round(s), G = this.groups[g - 1], it = g <= 0 ? null : g > N ? this.sign : G.list[i % G.list.length]; if (G) G.at = i % G.list.length; this.now = it ? { it, p, card: p >= 1 ? 1 : 0 } : null; this.going = []; this.flash = this.on = 0; this.air = null; this.rise = g <= 0 ? 1 : 0;
      for (const x of this.items) { x.lit = x.glow = s > N + .4 || x.set.n < g || (x.set.n === g && x.i < i) ? 1 : 0; x.flare = 0; }
    }

    draw(dt) {
      const el = this.el, g = this.g, S = el.S, W = el.canvas.width, H = el.canvas.height, D = el.dpr, P = el.portrait, { w, h } = el; this.lay(); this.see = this.see && dt ? mix(this.see, innerHeight, Math.min(1, dt * 6)) : innerHeight;          // phone browsers show and hide their own bars
      const s = S.s, v = this.view(s), N = this.groups.length, V = this.views();
      this.groups.forEach((G, i) => { if (Math.abs(i + 1 - s) < 1.6 || s > N - .6) this.load(G, V.group.half * 2); }); if (s > N - 1.6) this.words(); this.turn(dt, s); this.orbit *= S.hotTo ? 1 : Math.exp(-dt * 1.8); if (Math.abs(this.orbit) > .004) el.busy = Math.max(el.busy, .1);
      const c = this.now, pts = c && c.it.pts, solo = c && c.it.set && N && this.groups.find((G) => G.set === c.it.set).list.length === 1 ? 1.06 : 1, half = v.half * solo, calm = el.calm ? 0 : 1, L = { x: v.lx, y: v.ly, half }; this.at = L;
      if (this.air !== pts && this.on < .05) this.air = pts; this.on += ((pts && this.air === pts ? ease(c.p * 1.5 - .5) : 0) - this.on) * (dt ? Math.min(1, dt * (this.air === pts ? 9 : 5)) : 1); const on = this.on, air = this.air; if (this.air !== pts) el.busy = Math.max(el.busy, .1);
      const X = (x) => x * D, Y = (y) => H - y * D, put = (x, line, width, row, k = 4) => [X(x), Y(line - row * width / k), 1 / (width * D), k / (width * D)], sway = (k, i) => x0 + S.lx * -k + calm * Math.sin(S.t * (.5 + i * .09) + i * 1.7) * k * .05, x0 = mix(v.lx, w * .5, P ? 0 : .35);
      const strips = new Float32Array([...put(v.lx + S.lx * -4, v.hz + h * .010, (P ? Math.min(w * 2.84, h * 1.31) : Math.max(w * 1.06, h * 1.66)) * (P ? v.hz / (h * .622) * .5 + .5 : 1), .925, 8), ...put(sway(8, 1), v.hz + h * .014, P ? Math.min(w * 1.32, h * .61) : w * .62, .29), ...put(sway(16, 2), v.hz + h * (P ? .040 : .052), P ? Math.min(w * 1.5, h * .69) : w * .80, .49), ...put(sway(26, 3) + w * .31, v.hz + h * (P ? .072 : .095), P ? Math.min(w * 2.5, h * 1.155) : w * 1.22, .49), ...put(sway(44, 4), v.hz + h * (P ? .150 : .190), P ? Math.min(w * 2.5, h * 1.155) : w * 1.30, .70)]);
      const hz = Y(v.hz), lx = X(L.x), ly = Y(L.y), beams = new Float32Array(24); for (let i = 0; i < 6; i++) { const k = i - 2.5, ox = lx + X(k * (P ? w * .105 : w * .052)), oy = hz + H * .006, a = k * .20 + .24 * Math.sin(S.t * (.23 + i * .031) + i * 1.9) * calm, tx = lx + k * half * D * .10 + Math.sin(S.t * .4 + i) * half * D * .12 * calm, d = Math.hypot(tx - ox, ly - oy) || 1, q = on * .88, x = mix(Math.sin(a), (tx - ox) / d, q), y = mix(Math.cos(a), (ly - oy) / d, q), l = Math.hypot(x, y); beams.set([ox, oy, x / l, y / l], i * 4); }
      const home = [hz - H * .010, hz - H * (P ? .120 : .150)], rip = [X(S.rip[0]), Y(S.rip[1]), S.rip[2] * D, S.rip[3]], tint = air ? air.tint.map((t) => .3 + .7 * t) : [.8, .93, 1], cheer = calm * D * (.6 + 3.2 * this.flash);
      const bind = (i, t) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t || el.tex.none); return i; }, attr = (q, name, buf, n, type = g.FLOAT, norm = false) => { const l = q.a[name]; if (l == null) return; g.bindBuffer(g.ARRAY_BUFFER, buf); g.enableVertexAttribArray(l); g.vertexAttribPointer(l, n, type, norm, 0, 0); this.used.push(l); };
      const use = (q) => { (this.used || []).forEach((l) => g.disableVertexAttribArray(l)); this.used = []; g.useProgram(q.p); const u = q.u; g.uniform2f(u.uRes, W, H); g.uniform2fv(u.uHome, home); g.uniform4fv(u['uStrip[0]'], strips); g.uniform1f(u.uT, S.t); g.uniform1f(u.uDpr, D); g.uniform1f(u.uCheer, cheer); g.uniform4fv(u.uRip, rip); g.uniform1f(u.uFlash, this.flash); if (u.uLow) { g.uniform1f(u.uLow, strips[17]); g.uniform1i(u.tCrowd, bind(2, this.crowd)); } return u; };
      g.viewport(0, 0, W, H); g.disable(g.BLEND);
      let u = use(this.night); g.uniform1i(u.tCorona, bind(0, el.tex.corona)); g.uniform1i(u.tNebula, bind(1, el.tex.nebula)); g.uniform1i(u.tCrowd, bind(2, this.crowd)); g.uniform1i(u.tCity, bind(3, this.city)); g.uniform1i(u.tGlow, bind(4, air && air.mist));
      g.uniform4f(u.uSun, X(v.ex), Y(v.ey), v.er * D, .9 + .35 * v.b); g.uniform4f(u.uLogo, lx, ly, half * D, on); g.uniform4fv(u['uBeam[0]'], beams); g.uniform3fv(u.uTint, tint); g.uniform1f(u.uHz, hz); g.uniform1f(u.uDawn, v.b); attr(this.night, 'p', this.tri, 2); g.drawArrays(g.TRIANGLES, 0, 3);

      g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE);
      u = use(this.torch); g.uniform1i(u.tCrowd, bind(2, this.crowd)); g.uniform1f(u.uGlow, .85 + .6 * this.flash); attr(this.torch, 'aF', this.torches, 4); g.drawArrays(g.POINTS, 0, this.lamps);
      g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); u = use(this.phone); g.uniform1i(u.tCrowd, bind(2, this.crowd)); g.uniform1i(u.tShot, bind(0, pts && pts.small)); g.uniform1f(u.uShot, pts && c.p > .7 ? 1 : 0); g.uniform1f(u.uMost, this.most); attr(this.phone, 'aF', this.phones, 4); attr(this.phone, 'aG', this.tilts, 2); g.drawArrays(g.POINTS, 0, this.held); g.blendFunc(g.ONE, g.ONE);

      if (this.rise > .01) for (const [q, mode] of [[this.comet, g.LINES], [this.stream, g.POINTS]]) { const line = mode === g.LINES; u = use(q); g.uniform4f(u.uSun, X(v.ex), Y(v.ey), v.er * D, 0); g.uniform1f(u.uA, this.rise * (line ? .42 : 1.25)); g.uniform1f(u.uTail, .016); attr(q, 'aS', line ? this.seed2 : this.seed, 4); if (line) attr(q, 'aE', this.ends, 1); else if (q.a.aE != null) g.vertexAttrib1f(q.a.aE, 0); g.drawArrays(mode, 0, this.flow * (line ? 2 : 1)); }

      // logos that have had their moment stay up there; on the last screen they stand round the sun
      const held = new Set(); this.items.forEach((it, i) => { if (it.glow < .01) return; const k = this.slot(i, v), a = it.glow * (1 - k.open), t = it.pts ? it.pts.tint : [.8, .93, 1];
        if (a > .01) { u = use(this.glint); g.uniform4f(u.uBox, X(k.x), Y(k.y), D * Math.max(v.er * .46, 15) * (1 + 1.1 * it.flare), 0); g.uniform3fv(u.uTint, t); g.uniform1f(u.uA, a * (.75 + .25 * Math.sin(S.t * 1.7 + i * 2.1) + 1.2 * it.flare)); attr(this.glint, 'p', this.quad, 2); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); }
        if (k.open > .01 && it.set.cards[it.i] && !(c && c.it === it) && !this.going.some((o) => o.it === it) && this.card(it, it.glow * k.open, k.x, k.y, k.half * .90)) held.add(it); else if (k.open > .01 && it.pts) { u = use(this.logo); g.uniform4f(u.uBox, X(k.x), Y(k.y), D * k.half, 0); g.uniform1i(u.tLogo, bind(0, it.pts.small)); g.uniform1f(u.uA, it.glow * k.open * .95); g.uniform1f(u.uSweep, ((S.t * .35 + i * .17) % 3) * 1.2 - .6); attr(this.logo, 'p', this.quad, 2); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); } });

      const turn = this.orbit + calm * .13 * Math.sin(S.t * .45) + S.lx * .35, fly = (o, up, a, slot) => {
        held.add(o.it); const k = o.it.pts, real = this.card(o.it, ease(o.card || 0) * a, L.x, L.y, half), e = ease(up), box = [lx, ly, half * D], tails = o.p < 1 && up <= 0 && !el.calm, side = slot && slot.x < L.x ? -1 : 1, to = slot ? [mix(lx, X(slot.x), e) + side * Math.sin(Math.PI * e) * v.er * D * 2.3, mix(ly, Y(slot.y), e), mix(1, slot.half / half, e), e] : [lx, ly, 1, 0];
        const turned = turn * (1 - ease(o.card || 0)), face = (1 - real) * ease(o.p * 5 - 4) * a * (1 - ease(up * 4 - 3)); if (face > .01) { u = use(this.logo); g.uniform4f(u.uBox, to[0], to[1], box[2] * to[2], turned); g.uniform1i(u.tLogo, bind(0, e > .55 ? k.small : k.big)); g.uniform1f(u.uA, face * (.26 + .40 * this.flash + .45 * ease(up * 4))); g.uniform1f(u.uSweep, (S.t * .55 % 4.2) / 2 - .55); attr(this.logo, 'p', this.quad, 2); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); }
        if (real < .996) for (const q of tails ? [this.tail, this.light] : [this.light]) { const line = q === this.tail; u = use(q); attr(q, 'aT', line ? k.pos2 : k.pos, 4); attr(q, 'aC', line ? k.col2 : k.col, 4, g.UNSIGNED_BYTE, true); attr(q, 'aS', line ? this.seed2 : this.seed, 4); g.uniform4f(u.uLogo, ...box, 0); g.uniform4f(u.uUp, ...to); g.uniform4f(u.uTouch, X(S.px || 0), Y(S.py || 0), Math.min(w, h) * .13 * D, S.hot * calm); g.uniform1f(u.uTurn, turned); g.uniform1f(u.uP, o.p); g.uniform1f(u.uA, a * (1 - real) * (line ? .34 : 1)); g.uniform1f(u.uGap, Math.max(k.gap * half * D, 1.1 * D)); g.uniform1f(u.uTail, .030); g.drawArrays(line ? g.LINES : g.POINTS, 0, line ? k.n2 : up > .6 ? Math.ceil(k.n * .35) : k.n); }
      };
      for (const o of this.going) fly(o, clamp(o.up), o.a, this.slot(this.items.indexOf(o.it), v)); if (pts) fly(c, 0, 1, null); this.items.forEach((it) => { if (it.shown && !held.has(it)) this.card(it, 0); }); g.disable(g.BLEND); (this.used || []).forEach((l) => g.disableVertexAttribArray(l)); this.used = [];
    }

    hit(x, y) {                                     // the logo in the sky, or one that has its place round the sun
      const c = this.now, a = this.at; if (!a) return null; const v = this.view(this.el.S.s);
      if (c && c.it.set && c.p > .8 && Math.abs(x - a.x) < a.half * 1.05 && Math.abs(y - a.y) < a.half * 1.05) return { i: 0, j: 0, season: c.it.set.n, photo: c.it.photo };
      if (v.b > .7) for (let i = 0; i < this.items.length; i++) { const k = this.slot(i, v); if (this.items[i].glow > .5 && Math.hypot(x - k.x, y - k.y) < Math.max(k.half * 1.05, 15)) return { i: 0, j: 0, season: this.items[i].set.n, photo: this.items[i].photo }; }
      return null;
    }
  }

  // takes the background off a logo picture, whatever colour it is
  function cut(p) {
    const S = 384, c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }); c.width = c.height = S; const k = Math.min(S / p.width, S / p.height); x.drawImage(p, (S - p.width * k) / 2, (S - p.height * k) / 2, p.width * k, p.height * k); const im = x.getImageData(0, 0, S, S), d = im.data;
    if (d[3] > 40) { const at = [[9, 9], [S - 10, 9], [9, S - 10], [S - 10, S - 10]].map(([a, b]) => [0, 1, 2].map((q) => d[(b * S + a) * 4 + q])); for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const u = i / (S - 1), w = j / (S - 1), o = (j * S + i) * 4; let e = 0; for (let q = 0; q < 3; q++) e = Math.max(e, Math.abs(d[o + q] - mix(mix(at[0][q], at[1][q], u), mix(at[2][q], at[3][q], u), w))); d[o + 3] = i < 12 || j < 12 || i > S - 13 || j > S - 13 ? 0 : clamp((e - 46) / 60) * 255; } x.putImageData(im, 0, 0); }
    return c;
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
        img{position:absolute;left:0;top:0;opacity:0;object-fit:contain;visibility:hidden;filter:drop-shadow(0 6px 26px rgba(120,190,255,.28))}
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
        const i = [...el.querySelectorAll('[data-tremor-name]')].indexOf(b); if (e.detail && this.show && this.show.pick(set.n, i)) return;          // the first tap writes it in the sky, the next one opens it
        this.open(set.n, i * set.each, e.clientX ? [e.clientX, e.clientY] : null);
      });
    }

    async start() {
      this.buttons();
      const lights = this.scene === 'sponsors', gl = this.canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'default' });
      if (!gl) throw new Error('no webgl');
      this.gl = gl;
      const big = Math.max(innerWidth, innerHeight) * Math.min(devicePixelRatio || 1, 2) > 1900 || !this.touch;
      const [corona, nebula, third, city] = await Promise.all(['corona.jpg', 'nebula.jpg', ...(lights ? ['crowd.png', 'skyline.png'] : [`moon-${big ? 1024 : 768}.jpg`])].map((f) => this.image(this.base + f))), moon = third;
      if (!this.isConnected || this.gl !== gl) return;
      if (lights) {
        this.tex = { corona: this.texture(corona), nebula: this.texture(nebula), none: this.texture(new ImageData(1, 1)) }; this.show = new Show(this, third, city);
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
      this.show = null;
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
        const under = !covered(e.target), hit = under && (this.hit(e.clientX, e.clientY) || (this.show ? { i: -1, j: -1 } : null));
        if (hit) { grab = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0, v: 0, t: e.timeStamp, hit }; S.spin = 0; S.pick = [hit.i, hit.j]; S.hotTo = 1; if (e.pointerType === 'mouse') document.documentElement.style.userSelect = 'none'; }
        this.wake();
      });
      this.on(window, 'pointermove', (e) => {
        if (grab && e.pointerId === grab.id) {
          const dx = e.clientX - grab.x, dy = e.clientY - grab.y, R = this.show;
          if (R) { R.orbit = clamp(R.orbit - dx / this.w * (this.portrait ? 2.2 : 3.4), -.85, .85); grab.far += Math.abs(dx) + Math.abs(dy); grab.x = e.clientX; grab.y = e.clientY; if (grab.far > 9) S.hotTo = 0; this.wake(); return; }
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
        if (grab) { const g = grab; free(); if (tap && g.far < 12) { if (g.hit.season) this.open(g.hit.season, g.hit.photo, [e.clientX, e.clientY]); else this.tremor(e.clientX, e.clientY); } else if (e.timeStamp - g.t < 90) S.spin = clamp(g.v, -7, 7); }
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
      if (this.show) return this.show.hit(x, y);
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
      this.portrait = w / h < .9; if (this.show) return;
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
      if (!marks.length) s = end > 0 ? (this.scene === 'archive' ? 8 : 1) * S.scroll / end : this.scene === 'archive' ? 1 : 0;
      for (const el of marks) {
        const n = number(el), k = (h * .98 - el.getBoundingClientRect().top) / (h * .62);
        s = mix(s, n, atEnd ? 1 : ease(k));
        const names = [...el.querySelectorAll('[data-tremor-name]')], each = +el.getAttribute('data-tremor-each') || 1, split = (a) => (el.getAttribute(a) || '').split(' ').filter(Boolean), files = split('data-tremor-list'), dir = files.length ? '/' : el.getAttribute('data-tremor-photos'), count = files.length || +el.getAttribute('data-tremor-count') || names.length * each;
        if (dir && count && !this.sets.has(n)) {
          const d = dir.endsWith('/') ? dir : dir + '/', name = el.querySelector('h1,h2,h3'), of = (x, a) => (x.getAttribute('data-tremor-' + a) || '').trim();
          this.sets.set(n, { n, dir: d, count, each, els: names, lights: split('data-tremor-lights'), cards: split('data-tremor-cards'), sheet: !files.length, state: '', ready: 0, title: name ? name.textContent.trim() : `Season ${n}`, items: names.map((x) => ({ name: of(x, 'name'), line: of(x, 'line'), link: /^(https?:|\/)/.test(of(x, 'link')) ? of(x, 'link') : '' })), url: (i) => files[i] || d + String(i + 1).padStart(2, '0') + '.jpg' });
          this.first = Math.max(this.first || 0, n); document.body.style.touchAction = 'pan-y pinch-zoom';      // sideways swipes belong to the scene
        }
      }
      this.target = s;
      if (this.show) { const c = this.cards = {}; marks.forEach((el, i) => { const x = el.querySelector('[data-tremor-card]'); if (x) c[i === marks.length - 1 && !el.hasAttribute('data-tremor-photos') && !el.hasAttribute('data-tremor-list') ? 'last' : number(el)] = x.offsetHeight; }); }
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

    tremor(x, y) { if (this.calm || !this.gl) return; this.S.rip = [x, y, 0, 1]; this.S.ripT = 0; this.wake(); }
    wake() { this.busy = 1.2; this.quiet = 0; if (!this.raf && this.gl && !this.frozen && !this.paused && document.visibilityState !== 'hidden') { this.last = 0; this.raf = requestAnimationFrame((t) => this.tick(t)); } }

    tick(now) {
      this.raf = 0;
      if (!this.gl || this.paused || document.visibilityState === 'hidden') return;
      const next = () => { this.raf = requestAnimationFrame((t) => this.tick(t)); };
      const dt = this.last ? Math.min(.05, (now - this.last) / 1000) : .016, S = this.S, R = this.show, turning = (this.sets.size || R) && this.quiet < (R ? 90 : 28);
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
      if (R) {                                                                     // the view follows the page softly
        for (let i = 0; i < 3; i++) { S.v += ((this.target - S.s) * 46 - S.v * 13.6) * dt / 3; S.s += S.v * dt / 3; } S.rot = S.s; S.rv = 0;
      } else for (let i = 0, d = dt / 3; i < 3; i++) {                                    // the ball glides, the dial has a little clockwork overshoot
        S.v += ((this.target - S.s) * 90 - S.v * 19) * d; S.s += S.v * d;
        S.rv += ((this.target - S.rot) * 70 - S.rv * 10.5) * d; S.rot += S.rv * d;
      }
      S.s = clamp(S.s, 0, R ? R.groups.length + 1 : 9);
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
      if (this.show) { if (this.gl && !this.gl.isContextLost()) this.show.draw(dt); return; }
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
      if (this.show) this.show.stage(this.target, ...[].concat(season == null ? [] : this.frame || [])); this.draw(); return this.canvas.toDataURL(type, quality);
    }
  }

  customElements.define('tremor-bg', TremorBackground);
})();
