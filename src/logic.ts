// The rules behind the demos, kept free of rendering so they can be tested.

export const BITS = 64;

/** Three bit positions for a word (double hashing over FNV-1a). */
export function bloomBits(word: string): number[] {
  const fnv = (seed: number) => {
    let h = seed >>> 0;
    for (const c of word) h = Math.imul(h ^ c.codePointAt(0)!, 16777619) >>> 0;
    return (h ^ (h >>> 15)) >>> 0;
  };
  const a = fnv(2166136261);
  const b = fnv(84696351) | 1;
  return [0, 1, 2].map((i) => ((a + Math.imul(i, b)) >>> 0) % BITS);
}

export class Bloom {
  bits = new Set<number>();
  words = new Set<string>();
  add(word: string) {
    const b = bloomBits(word);
    b.forEach((i) => this.bits.add(i));
    this.words.add(word);
    return b;
  }
  check(word: string) {
    const bits = bloomBits(word);
    const maybe = bits.every((i) => this.bits.has(i));
    return {bits, maybe, falsePositive: maybe && !this.words.has(word)};
  }
}

/** Virtual pages pointing at physical frames. Content is a small integer. */
export class PageTable {
  readonly pages: number[];
  frameOf: number[];
  content: number[];
  constructor(pages: number[]) {
    this.pages = pages;
    this.frameOf = pages.map((_, i) => i);
    this.content = [...pages];
  }
  get framesUsed() {
    return new Set(this.frameOf).size;
  }
  refs(page: number) {
    return this.frameOf.filter((f) => f === this.frameOf[page]).length;
  }
  /** Point pages with equal contents at one frame. Returns pages remapped. */
  scan(): number {
    const first = new Map<number, number>();
    let merged = 0;
    this.frameOf.forEach((f, p) => {
      const c = this.content[f];
      const keep = first.get(c);
      if (keep === undefined) first.set(c, f);
      else if (keep !== f) {
        this.frameOf[p] = keep;
        merged++;
      }
    });
    return merged;
  }
  /** Copy-on-write: returns true when a private copy had to be made. */
  write(page: number, value: number): boolean {
    const shared = this.refs(page) > 1;
    if (shared) {
      const used = new Set(this.frameOf);
      this.frameOf[page] = this.pages.findIndex((_, f) => !used.has(f));
    }
    this.content[this.frameOf[page]] = value;
    return shared;
  }
}

export type Rule = 'mean' | 'median';

/** Which sellers a relative pricing rule flags. */
export function flagged(prices: number[], rule: Rule, tolerance = 1.4): number[] {
  const s = [...prices].sort((a, b) => a - b);
  const m = s.length >> 1;
  const ref =
    rule === 'mean'
      ? s.reduce((a, b) => a + b, 0) / s.length
      : s.length % 2
        ? s[m]
        : (s[m - 1] + s[m]) / 2;
  return prices.flatMap((p, i) => (p > ref * tolerance + 1e-9 ? [i] : []));
}
