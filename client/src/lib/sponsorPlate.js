// client/src/lib/sponsorPlate.js
// Two square pictures of each sponsor for the Sponsors page, made from the logo in the dashboard:
//   light   the logo alone on a clear background, for the sky (black parts shine white there)
//   plate   the logo on a brushed metal plate, silver under dark or coloured logos and black under light
//           ones, for the view that opens when someone taps it
// A sponsor with no logo gets its name instead.
// Drawn in the browser, so a logo added or changed in the dashboard shows without any extra step.

const S = 720;

function canvas() {
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  return c;
}

function metal(x, dark) {
  const g = x.createLinearGradient(0, 0, S * 0.9, S);
  (dark
    ? [[0, '#0d1b2c'], [0.45, '#07101b'], [1, '#03070d']]
    : [[0, '#dfe6ec'], [0.3, '#f3f7fa'], [0.42, '#cdd5dd'], [0.72, '#b9c2cb'], [1, '#98a3ae']]
  ).forEach(([at, colour]) => g.addColorStop(at, colour));
  x.fillStyle = g;
  x.fillRect(0, 0, S, S);
  x.globalAlpha = dark ? 0.35 : 1;
  for (let i = 0; i < 900; i += 1) { // brushed
    x.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.05)';
    x.fillRect(Math.random() * S * 1.4 - S * 0.4, Math.random() * S, S * (0.2 + Math.random() * 0.5), 1);
  }
  x.globalAlpha = 1;
}

function fit(x, img, size) {
  const k = Math.min(size / img.naturalWidth, size / img.naturalHeight);
  const w = img.naturalWidth * k;
  const h = img.naturalHeight * k;
  x.imageSmoothingQuality = 'high';
  x.drawImage(img, (S - w) / 2, (S - h) / 2, w, h);
  return [(S - w) / 2, (S - h) / 2, w, h];
}

function logoPlate(img) {
  const c = canvas();
  const x = c.getContext('2d');
  const test = canvas().getContext('2d', { willReadFrequently: true });
  const [l, t, w, h] = fit(test, img, S);
  const d = test.getImageData(0, 0, S, S).data;
  const px = (a, b) => { const i = (Math.round(b) * S + Math.round(a)) * 4; return [d[i], d[i + 1], d[i + 2], d[i + 3]]; };
  const corners = [[l + 3, t + 3], [l + w - 4, t + 3], [l + 3, t + h - 4], [l + w - 4, t + h - 4]].map(([a, b]) => px(a, b));
  const solid = corners.every((q) => q[3] > 240);
  const white = solid && corners.every((q) => Math.min(q[0], q[1], q[2]) > 238);
  if (solid && !white) { // the logo already has its own background
    x.fillStyle = `rgb(${corners[0].slice(0, 3).join(',')})`;
    x.fillRect(0, 0, S, S);
    fit(x, img, S);
    return c;
  }
  let sum = 0;
  let n = 0;
  for (let i = 0; i < d.length; i += 64) {
    if (d[i + 3] > 128) { sum += 0.3 * d[i] + 0.6 * d[i + 1] + 0.1 * d[i + 2]; n += 1; }
  }
  const dark = !white && sum / Math.max(n, 1) > 168;
  metal(x, dark);
  if (white) x.globalCompositeOperation = 'multiply'; // the white around the logo turns into metal
  fit(x, img, S * 0.8);
  return c;
}

// The logo with its plain background taken off, filling the square
const SKY = 384;
function logoLight(img) {
  const c = canvas();
  const x = c.getContext('2d', { willReadFrequently: true });
  const [l, t, w, h] = fit(x, img, S);
  const im = x.getImageData(0, 0, S, S);
  const d = im.data;
  const px = (a, b) => { const i = (Math.min(S - 1, Math.round(b)) * S + Math.min(S - 1, Math.round(a))) * 4; return [d[i], d[i + 1], d[i + 2], d[i + 3]]; };
  const corners = [px(l + 4, t + 4), px(l + w - 4, t + 4), px(l + 4, t + h - 4), px(l + w - 4, t + h - 4)];
  const bg = [0, 1, 2].map((j) => corners.reduce((sum, q) => sum + q[j], 0) / 4);
  const plain = corners.every((q) => q[3] > 240 && [0, 1, 2].every((j) => Math.abs(q[j] - bg[j]) < 22));
  let [x0, y0, x1, y1] = [S, S, 0, 0];
  for (let i = 0; i < S * S; i += 1) {
    const o = i * 4;
    if (plain && d[o + 3]) {
      const far = Math.max(Math.abs(d[o] - bg[0]), Math.abs(d[o + 1] - bg[1]), Math.abs(d[o + 2] - bg[2]));
      const a = Math.min(1, Math.max(0, (far - 14) / 70));
      if (a > 0 && a < 1) for (let j = 0; j < 3; j += 1) d[o + j] = Math.min(255, Math.max(0, bg[j] + (d[o + j] - bg[j]) / a));
      d[o + 3] *= a;
    }
    if (d[o + 3] > 40) {
      const a = i % S;
      const b = Math.floor(i / S);
      if (a < x0) x0 = a;
      if (a > x1) x1 = a;
      if (b < y0) y0 = b;
      if (b > y1) y1 = b;
    }
  }
  if (x1 <= x0 || y1 <= y0) return null;
  x.putImageData(im, 0, 0);
  const out = document.createElement('canvas');
  out.width = SKY;
  out.height = SKY;
  const g = out.getContext('2d');
  const [W, H] = [x1 - x0 + 1, y1 - y0 + 1];
  const k = (SKY * 0.97) / Math.max(W, H);
  g.imageSmoothingQuality = 'high';
  g.drawImage(c, x0, y0, W, H, (SKY - W * k) / 2, (SKY - H * k) / 2, W * k, H * k);
  return out;
}

function namePicture(name, plate) {
  const c = canvas();
  const x = c.getContext('2d');
  if (plate) metal(x, true);
  x.fillStyle = '#eaf6fd';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const font = (size) => { x.font = `600 ${size}px Poppins, system-ui, sans-serif`; };
  for (let size = 120; size >= 40; size -= 8) {
    font(size);
    const lines = [];
    for (const word of name.split(/\s+/)) {
      const last = lines[lines.length - 1];
      if (last && x.measureText(`${last} ${word}`).width <= S * 0.8) lines[lines.length - 1] = `${last} ${word}`;
      else lines.push(word);
    }
    const fits = lines.every((t) => x.measureText(t).width <= S * 0.8) && lines.length * size * 1.2 <= S * 0.8;
    if (!fits && size > 40) continue;
    lines.forEach((t, i) => x.fillText(t, S / 2, S / 2 + (i - (lines.length - 1) / 2) * size * 1.2, S * 0.86));
    break;
  }
  return c;
}

const save = (c, type, quality) => new Promise((done) => { c.toBlob(done, type, quality); }).then((blob) => URL.createObjectURL(blob));

/** sponsor: { name, logo_url } -> { plate, light }, two blob: addresses. Revoke them when no longer shown. */
export async function sponsorPictures({ name, logo_url: logo }) {
  let plate = null;
  let light = null;
  if (logo) {
    try {
      const img = new Image();
      img.src = logo;
      await img.decode();
      light = logoLight(img);
      plate = light && logoPlate(img);
    } catch { /* missing or broken logo: show the name */ }
  }
  return {
    plate: await save(plate || namePicture(name, true), 'image/jpeg', 0.86),
    light: await save(light || namePicture(name, false), 'image/png')
  };
}
