// A woven label, as sewn inside a good jacket: fine ribbed satin, folded ends and a small red tab.

/** How far the drawing reaches past the label, for its shadow and the tab. Matches --rim in the CSS. */
const RIM = 30;

/** Repeatable 0 to 1 */
const rand = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

/** Weave `w` × `h` CSS pixels of cloth in one colour. `s` is device pixels per CSS pixel. */
function cloth(w: number, h: number, s: number, [r, g, blue]: number[]) {
  const W = Math.round(w * s);
  const H = Math.round(h * s);
  const el = new OffscreenCanvas(W, H);
  const c = el.getContext('2d')!;
  const img = c.createImageData(W, H);
  const px = img.data;
  const rib = 3 * s;
  // The ends are folded under, so they curve away
  const ends = Float64Array.from({length: W}, (_, k) => {
    const end = Math.min(k / s, w - k / s);
    return 0.2 * Math.exp(-end / 2.2) - 0.035 * Math.exp(-(((end - 6) / 4) ** 2));
  });
  for (let j = 0, i = 0; j < H; j++) {
    const n = Math.floor(j / rib);
    const round = Math.sin((j / rib - n) * Math.PI);
    const y = j / s;
    const side = Math.min(y, h - y);
    const shade = 0.92 + round * 0.08 + (rand(n) - 0.5) * 0.05 - 0.1 * Math.exp(-side / 1.6);
    const corner = side < 52;
    for (let k = 0; k < W; k++, i += 4) {
      const x = k / s;
      // Satin: each rib floats over a few threads, then dips, one step along from the row before
      let v = shade - ends[k] + 0.02 * Math.sin((x * 0.9 + y * 0.5) / 95);
      if ((x + n * 4.4) % 11 < 1.6) v -= 0.06;
      // Pulled tight by the stitch in each corner
      if (corner && (x < 53 || w - x < 53)) {
        const a = Math.min(x, w - x) - 18;
        const b = side - 17;
        v -= 0.07 * Math.exp(-(((Math.sqrt(a * a + b * b) - 13) / 4) ** 2));
      }
      px[i] = r * v;
      px[i + 1] = g * v;
      px[i + 2] = blue * v;
      px[i + 3] = 255;
    }
  }
  c.putImageData(img, 0, 0);
  // Soft corners
  c.globalCompositeOperation = 'destination-in';
  c.beginPath();
  c.roundRect(0, 0, W, H, 3.5 * s);
  c.fill();
  return el;
}

export function weave(canvas: HTMLCanvasElement, w: number, h: number) {
  const s = Math.min(2, Math.max(1, devicePixelRatio));
  canvas.width = Math.round((w + RIM * 2) * s);
  canvas.height = Math.round((h + RIM * 2) * s);
  const c = canvas.getContext('2d')!;
  c.scale(s, s);
  const shadow = (alpha: number, blur: number, x: number, y: number) => {
    c.shadowColor = `rgb(12 4 8 / ${alpha})`;
    c.shadowBlur = blur * s;
    c.shadowOffsetX = x * s;
    c.shadowOffsetY = y * s;
  };

  // The tab comes out from under the right edge
  const top = RIM + Math.min(h * 0.5, 64);
  shadow(0.5, 7, 2, 4);
  c.drawImage(cloth(26, 34, s, [186, 30, 60]), RIM + w - 9, top, 26, 34);

  const body = cloth(w, h, s, [250, 241, 221]);
  shadow(0.5, 18, 6, 10);
  c.drawImage(body, RIM, RIM, w, h);
  shadow(0.5, 3, 1, 1.5);
  c.drawImage(body, RIM, RIM, w, h);
  c.shadowColor = 'transparent';
}
