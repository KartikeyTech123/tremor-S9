// client/src/lib/sponsorPlate.js
// Three square pictures of each sponsor for the Sponsors page, made from the logo in the dashboard:
//   card    the real logo on a rounded card: its own colours and background, never recoloured
//   light   the logo alone on a clear background, in the same place; the lights in the sky form this first
//   plate   the real logo filling the square, for the view that opens when someone taps it
// A logo with a clear background gets a white card (a dark one if the logo itself is white).
// A sponsor with no logo gets its name instead.
// Drawn in the browser, so a logo added or changed in the dashboard shows without any extra step.

const S = 1200; // card and plate
const SKY = 384; // light
const NIGHT = [7, 16, 27];
const WHITE = [255, 255, 255];
const rgb = (c) => `rgb(${c.join(',')})`;

function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d', { willReadFrequently: w < S });
  x.imageSmoothingQuality = 'high';
  return [c, x];
}

// The logo's background and where the logo itself is, as parts of the picture's width and height
function study(img) {
  const k = Math.min(1, 480 / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(8, Math.round(img.naturalWidth * k));
  const h = Math.max(8, Math.round(img.naturalHeight * k));
  const [, x] = canvas(w, h);
  x.drawImage(img, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data;
  const at = (a, b) => { const i = (b * w + a) * 4; return [d[i], d[i + 1], d[i + 2], d[i + 3]]; };
  const rim = [];
  for (let i = 0; i < 40; i += 1) {
    const a = Math.round((i / 39) * (w - 5)) + 2;
    const b = Math.round((i / 39) * (h - 5)) + 2;
    rim.push(at(a, 2), at(a, h - 3), at(2, b), at(w - 3, b));
  }
  const clear = rim.filter((q) => q[3] < 128).length > rim.length * 0.5;
  const middle = (j) => rim.map((q) => q[j]).sort((a, b) => a - b)[rim.length >> 1];
  const bg = [0, 1, 2].map(middle);
  const far = (q) => Math.max(...[0, 1, 2].map((j) => Math.abs(q[j] - bg[j])));
  const plain = !clear && rim.filter((q) => q[3] > 240 && far(q) < 18).length > rim.length * 0.85;
  let [x0, y0, x1, y1] = [w, h, -1, -1];
  let sum = 0;
  let n = 0;
  for (let b = 0; b < h; b += 1) {
    for (let a = 0; a < w; a += 1) {
      const q = at(a, b);
      if (clear ? q[3] < 40 : plain && far(q) < 26) continue;
      if (a < x0) x0 = a;
      if (a > x1) x1 = a;
      if (b < y0) y0 = b;
      if (b > y1) y1 = b;
      sum += 0.3 * q[0] + 0.6 * q[1] + 0.1 * q[2];
      n += 1;
    }
  }
  if (!n) return null;
  const whole = x1 - x0 > w * 0.96 && y1 - y0 > h * 0.96;
  if (!clear && (!plain || whole)) return { box: [0, 0, 1, 1], pad: 0, bg, full: true }; // a picture with its own background: shown whole
  return { box: [x0 / w, y0 / h, (x1 + 1) / w, (y1 + 1) / h], pad: 0.08, bg: clear ? (sum / n > 190 ? NIGHT : WHITE) : bg, clear };
}

// Where the card and the picture go in a square of this size
function place(img, { box, pad }, size, fill) {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const bw = (box[2] - box[0]) * w;
  const bh = (box[3] - box[1]) * h;
  const edge = Math.max(bw, bh) * pad;
  const k = (size * fill) / (Math.max(bw, bh) + 2 * edge);
  const cw = (bw + 2 * edge) * k;
  const ch = (bh + 2 * edge) * k;
  return {
    card: [(size - cw) / 2, (size - ch) / 2, cw, ch],
    logo: [(size - cw) / 2 + edge * k, (size - ch) / 2 + edge * k, bw * k, bh * k],
    from: [box[0] * w, box[1] * h, bw, bh]
  };
}

function rounded(x, [a, b, w, h], r) {
  x.beginPath();
  x.moveTo(a + r, b);
  x.arcTo(a + w, b, a + w, b + h, r);
  x.arcTo(a + w, b + h, a, b + h, r);
  x.arcTo(a, b + h, a, b, r);
  x.arcTo(a, b, a + w, b, r);
  x.closePath();
}

function cardPicture(img, info) {
  const [c, x] = canvas(S);
  const p = place(img, info, S, 1);
  rounded(x, p.card, S * (info.full ? 0.07 : 0.045));
  x.clip();
  x.fillStyle = rgb(info.bg);
  x.fillRect(0, 0, S, S);
  x.drawImage(img, ...p.from, ...p.logo);
  return c;
}

function platePicture(img, info) {
  const [c, x] = canvas(S);
  x.fillStyle = rgb(info.bg);
  x.fillRect(0, 0, S, S);
  const p = place(img, info, S, info.full ? 1 : 0.94);
  if (info.full) { rounded(x, p.card, S * 0.07); x.clip(); } // some pictures have stray specks in their corners
  x.drawImage(img, ...p.from, ...p.logo);
  return c;
}

function lightPicture(img, info) {
  const [c, x] = canvas(SKY);
  const p = place(img, info, SKY, 1);
  x.drawImage(img, ...p.from, ...p.logo);
  if (info.clear) return c;
  const im = x.getImageData(0, 0, SKY, SKY);
  const d = im.data;
  for (let o = 0; o < d.length; o += 4) {
    if (!d[o + 3]) continue;
    const far = Math.max(...[0, 1, 2].map((j) => Math.abs(d[o + j] - info.bg[j])));
    const a = Math.min(1, Math.max(0, (far - 14) / 70));
    if (a > 0 && a < 1) for (let j = 0; j < 3; j += 1) d[o + j] = Math.min(255, Math.max(0, info.bg[j] + (d[o + j] - info.bg[j]) / a));
    d[o + 3] *= a;
  }
  x.putImageData(im, 0, 0);
  return c;
}

function namePicture(name, size, back) {
  const [c, x] = canvas(size);
  if (back === 'plate') { x.fillStyle = rgb(NIGHT); x.fillRect(0, 0, size, size); }
  const font = (px) => { x.font = `600 ${px}px Poppins, system-ui, sans-serif`; };
  const room = size * 0.84;
  for (let px = size * 0.17; px >= size * 0.05; px -= size * 0.01) {
    font(px);
    const lines = [];
    for (const word of name.split(/\s+/)) {
      const last = lines[lines.length - 1];
      if (last && x.measureText(`${last} ${word}`).width <= room) lines[lines.length - 1] = `${last} ${word}`;
      else lines.push(word);
    }
    const fits = lines.every((t) => x.measureText(t).width <= room) && lines.length * px * 1.2 <= room;
    if (!fits && px - size * 0.01 >= size * 0.05) continue;
    if (back === 'card') {
      const h = Math.min(size, lines.length * px * 1.2 + size * 0.16);
      rounded(x, [0, (size - h) / 2, size, h], size * 0.045);
      x.fillStyle = rgb(NIGHT);
      x.fill();
    }
    x.fillStyle = '#eaf6fd';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    lines.forEach((t, i) => x.fillText(t, size / 2, size / 2 + (i - (lines.length - 1) / 2) * px * 1.2, room));
    break;
  }
  return c;
}

const save = (c, type = 'image/png', quality) => new Promise((done) => { c.toBlob(done, type, quality); }).then((blob) => URL.createObjectURL(blob));

// Browsers keep the site's own logo files for a day. Raise this number when those files change.
const LOGOS = 2;
const fresh = (url) => (url.startsWith('/images/') ? `${url}?v=${LOGOS}` : url);

/** sponsor: { name, logo_url } -> { card, plate, light }, three blob: addresses. Revoke them when no longer shown. */
export async function sponsorPictures({ name, logo_url: logo }) {
  let made = null;
  if (logo) {
    try {
      const img = new Image();
      img.src = fresh(logo);
      await img.decode();
      const info = study(img);
      if (info) made = [cardPicture(img, info), platePicture(img, info), lightPicture(img, info)];
    } catch { /* missing or broken logo: show the name */ }
  }
  if (!made) made = [namePicture(name, S, 'card'), namePicture(name, S, 'plate'), namePicture(name, SKY)];
  const [card, plate, light] = await Promise.all([save(made[0], 'image/webp', 0.95), save(made[1], 'image/jpeg', 0.93), save(made[2])]);
  return { card, plate, light };
}
