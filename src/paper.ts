// Handmade paper: torn, sun-toasted edges and a little tooth, held down by two gold stitches.

/** How far the drawing reaches past the sheet, for the torn edge and its shadow. Matches --rim in the CSS. */
const RIM = 30;
const TILE = 512;

/** Repeating cloud noise, 0 to 1, with features from `coarse` cells per tile downwards */
function clouds(coarse: number, octaves: number) {
  const out = new Float32Array(TILE * TILE);
  let total = 0;
  for (let o = 0, n = coarse, amp = 1; o < octaves; o++, n *= 2, amp *= 0.55) {
    const grid = Float32Array.from({length: n * n}, Math.random);
    const size = TILE / n;
    total += amp;
    for (let y = 0; y < TILE; y++) {
      const gy = Math.floor(y / size);
      let v = y / size - gy;
      v = v * v * (3 - 2 * v);
      const a = gy * n;
      const b = ((gy + 1) % n) * n;
      for (let x = 0; x < TILE; x++) {
        const gx = Math.floor(x / size);
        let u = x / size - gx;
        u = u * u * (3 - 2 * u);
        const r = (gx + 1) % n;
        const top = grid[a + gx] + (grid[a + r] - grid[a + gx]) * u;
        const low = grid[b + gx] + (grid[b + r] - grid[b + gx]) * u;
        out[y * TILE + x] += amp * (top + (low - top) * v);
      }
    }
  }
  return out.map((v) => v / total);
}

let noise: {wide: Float32Array; fine: Float32Array} | undefined;

const PAPER = [243, 229, 198];
const TOAST = [184, 124, 62];
const SCORCH = [88, 46, 22];

function tack(c: CanvasRenderingContext2D, x: number, y: number, lean: number) {
  const bar = (ax: number, ay: number, bx: number, by: number) => {
    const line = (style: string, width: number, dx = 0, dy = 0) => {
      c.strokeStyle = style;
      c.lineWidth = width;
      c.beginPath();
      c.moveTo(ax + dx, ay + dy);
      c.lineTo(bx + dx, by + dy);
      c.stroke();
    };
    line('rgb(50 20 8 / 0.4)', 5.5, 1.6, 2.2);
    line('#8a5410', 5.4);
    line('#d99a26', 4, -0.4, -0.5);
    line('#f6cf6c', 1.4, -0.9, -1.1);
    // The twist of the thread
    c.strokeStyle = 'rgb(110 62 8 / 0.6)';
    c.lineWidth = 0.8;
    const n = 7;
    for (let i = 1; i < n; i++) {
      const px = ax + ((bx - ax) * i) / n;
      const py = ay + ((by - ay) * i) / n;
      c.beginPath();
      c.moveTo(px - 2.2, py + 0.6);
      c.lineTo(px + 2.2, py - 0.6);
      c.stroke();
    }
  };
  c.save();
  c.translate(x, y);
  c.rotate(lean);
  c.lineCap = 'round';
  bar(-8, -8, 8, 8);
  bar(8, -8, -8, 8);
  c.restore();
}

/** Paint a sheet of w × h CSS pixels. The same seed always tears the same way. */
export function paint(canvas: HTMLCanvasElement, w: number, h: number, seed: number) {
  noise ??= {wide: clouds(8, 6), fine: clouds(128, 2)};
  const {wide, fine} = noise;
  const s = Math.min(1.5, Math.max(1, devicePixelRatio));
  const W = Math.round((w + RIM * 2) * s);
  const H = Math.round((h + RIM * 2) * s);
  const ox = seed * 137;
  const oy = seed * 211;
  const pick = (t: Float32Array, x: number, y: number) => t[((y | 0) & (TILE - 1)) * TILE + ((x | 0) & (TILE - 1))];

  // Distance in from the torn edge, and the height of the surface
  const depth = new Float32Array(W * H);
  const high = new Float32Array(W * H);
  const fold = h > 240 ? h * 0.52 : -99;
  for (let j = 0, i = 0; j < H; j++) {
    const y = j / s - RIM;
    for (let k = 0; k < W; k++, i++) {
      const x = k / s - RIM;
      const in_ = Math.min(x, w - x, y, h - y);
      if (in_ < -14) {
        depth[i] = -9;
        continue;
      }
      const n = pick(wide, k + ox, j + oy);
      const g = pick(fine, k + oy, j + ox);
      const d = in_ + (n - 0.5) * 30 + (g - 0.5) * 3.5;
      depth[i] = d;
      const crease = Math.abs(y - fold + (n - 0.5) * 3);
      high[i] = g * 0.5 + n * 5 + 5 * Math.exp(-Math.max(d, 0) / 9) - 1.6 * Math.exp(-crease / 2.2);
    }
  }

  const sheet = new OffscreenCanvas(W, H);
  const sc = sheet.getContext('2d')!;
  const img = sc.createImageData(W, H);
  const px = img.data;
  for (let j = 1, i = W; j < H - 1; j++)
    for (let k = 0; k < W; k++, i++) {
      const d = depth[i];
      if (d <= -0.5) continue;
      const n = pick(wide, k + oy, j + ox);
      const toast = Math.min(1, Math.exp(-d / (10 + n * 26)) * 0.95 + Math.max(0, n - 0.56) * 0.5);
      const scorch = Math.exp(-d / (1.5 + n * 5)) * 0.85;
      // Light from the top left, as on the cloth
      const lit = 1 + Math.max(-0.2, Math.min(0.16, (high[i + 1] - high[i - 1] + high[i + W] - high[i - W]) * 0.085 * s));
      for (let c = 0; c < 3; c++) {
        const a = PAPER[c] + (TOAST[c] - PAPER[c]) * toast;
        px[i * 4 + c] = (a + (SCORCH[c] - a) * scorch) * lit;
      }
      px[i * 4 + 3] = 255 * Math.min(1, d + 0.5);
    }
  sc.putImageData(img, 0, 0);

  // Stray fibres pressed into the pulp
  sc.globalCompositeOperation = 'source-atop';
  sc.lineWidth = 0.8 * s;
  for (let i = 0, n = (w * h) / 5200; i < n; i++) {
    const x = pick(wide, i * 61 + ox, i * 17) * 3 * W;
    const y = pick(wide, i * 23, i * 47 + oy) * 3 * H;
    sc.strokeStyle = i % 3 ? 'rgb(120 78 36 / 0.22)' : 'rgb(255 250 232 / 0.5)';
    sc.beginPath();
    sc.moveTo(x % W, y % H);
    sc.quadraticCurveTo((x % W) + 6 * s, (y % H) + ((i % 5) - 2) * 4 * s, (x % W) + ((i % 7) + 6) * s, (y % H) + ((i % 4) - 1) * 4 * s);
    sc.stroke();
  }

  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d')!;
  c.shadowColor = 'rgb(18 2 8 / 0.5)';
  c.shadowBlur = 16 * s;
  c.shadowOffsetX = 6 * s;
  c.shadowOffsetY = 9 * s;
  c.drawImage(sheet, 0, 0);
  c.shadowColor = 'rgb(18 2 8 / 0.45)';
  c.shadowBlur = 3 * s;
  c.shadowOffsetX = c.shadowOffsetY = 1.5 * s;
  c.drawImage(sheet, 0, 0);
  c.shadowColor = 'transparent';
  c.scale(s, s);
  tack(c, RIM + 23, RIM + 22, 0.12);
  tack(c, RIM + w - 23, RIM + 22, -0.2);
}
