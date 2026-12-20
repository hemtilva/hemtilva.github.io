// The big lettering: "Hem Tilva." and "Say hello.", cut and pasted from different alphabets.
import {across, cover, fill, outline, without, type Mask, type Pt, type Seg} from './stitch';

const CREAM = '#f6ead0';
const GOLD = '#f2b338';
const RED = '#d12f4f';
const PPU = 44;

/** Letter shapes, 1000 units to the em: [width, outline]. b Inter Tight, an Anton, i Instrument Serif, ab Abril Fatface, u Unbounded */
const GLYPHS = {
  b_H: [713, 'M47 0L47 728L200 728L200 427L513 427L513 728L666 728L666 0L513 0L513 301L200 301L200 0Z'],
  b_e: [563, 'M293-11Q209-11 148 23Q87 58 54 121Q22 184 22 271Q22 354 54 418Q87 481 146 517Q206 553 286 553Q340 553 387 535Q434 518 469 484Q504 449 523 397Q543 345 543 275L543 234L82 234L82 328L470 328L399 303Q399 345 387 375Q374 406 349 423Q324 440 287 440Q250 440 224 423Q198 406 185 376Q171 347 171 309L171 243Q171 199 187 167Q202 136 230 119Q258 102 295 102Q320 102 341 109Q361 117 376 131Q391 145 398 165L538 156Q528 105 495 68Q463 31 412 10Q360-11 293-11Z'],
  b_m: [881, 'M44 0L44 546L188 546L188 449L194 449Q211 497 251 525Q292 553 347 553Q403 553 442 525Q481 497 495 449L500 449Q517 496 561 524Q605 553 665 553Q741 553 789 504Q837 456 837 367L837 0L686 0L686 337Q686 383 661 405Q637 428 601 428Q560 428 537 402Q514 375 514 333L514 0L367 0L367 341Q367 380 344 404Q321 428 284 428Q259 428 239 415Q219 402 207 380Q195 358 195 327L195 0Z'],
  b_S: [622, 'M316-10Q229-10 163 17Q98 43 62 97Q25 150 23 229L172 229Q175 192 193 168Q212 143 243 131Q274 119 315 119Q354 119 383 130Q412 141 428 161Q444 182 444 208Q444 233 429 250Q415 266 387 278Q360 290 320 299L241 318Q149 340 96 388Q42 437 42 517Q42 583 78 633Q114 682 177 710Q239 737 318 737Q399 737 460 709Q520 682 554 632Q588 583 589 519L441 519Q437 561 405 585Q372 609 317 609Q280 609 254 598Q228 588 214 569Q200 551 200 527Q200 501 216 484Q231 467 258 456Q284 445 315 438L380 421Q427 411 467 393Q507 375 537 349Q566 323 583 288Q599 253 599 208Q599 141 565 92Q532 43 469 16Q406-10 316-10Z'],
  b_a: [551, 'M200-10Q148-10 107 8Q65 26 42 63Q19 99 19 152Q19 198 35 229Q52 259 81 278Q109 297 146 307Q183 317 224 321Q271 325 300 330Q329 334 342 343Q355 352 355 369L355 372Q355 405 334 424Q313 442 274 442Q234 442 210 425Q186 407 178 379L38 391Q48 440 80 477Q111 513 160 533Q210 553 275 553Q321 553 362 542Q404 531 436 509Q469 487 488 452Q507 417 507 368L507 0L363 0L363 76L359 76Q346 50 324 31Q302 12 271 1Q240-10 200-10ZM243 94Q276 94 302 108Q328 121 342 144Q356 167 356 195L356 253Q350 249 337 245Q325 241 310 238Q294 235 279 233Q264 230 252 229Q225 225 205 216Q185 208 174 193Q163 179 163 157Q163 126 186 110Q208 94 243 94Z'],
  b_y: [553, 'M137-204Q108-205 83-200Q58-196 42-189L76-76L81-77Q119-88 146-82Q173-76 188-39L196-16L1 546L160 546L272 145L278 145L393 546L552 546L340-59Q325-103 299-136Q273-168 233-186Q194-204 137-204Z'],
  an_T: [396, 'M112 0L112 694L10 694L10 859L386 859L386 694L284 694L284 0Z'],
  an_h: [505, 'M35 0L35 859L215 859L215 660Q229 701 258 720Q288 740 327 740Q403 740 438 692Q472 645 472 564L472 0L295 0L295 553Q295 577 285 592Q275 607 254 607Q236 607 225 591Q215 576 215 554L215 0Z'],
  an_l: [248, 'M35 0L35 859L213 859L213 0Z'],
  i_i: [288, 'M204 605Q185 605 173 619Q160 632 160 651Q160 678 177 694Q193 710 214 710Q234 710 248 698Q261 685 261 665Q261 637 244 621Q227 605 204 605ZM122-10Q89-10 75 15Q61 39 74 95L148 412Q153 434 150 447Q146 459 131 459Q113 459 92 433Q70 406 43 332Q39 319 29 319Q14 319 21 337Q43 406 68 445Q92 484 117 500Q142 516 163 516Q198 516 212 492Q226 467 213 411L139 94Q134 72 138 60Q141 47 156 47Q174 47 196 74Q217 100 244 174Q248 187 258 187Q273 187 266 169Q245 101 220 62Q194 22 169 6Q144-10 122-10Z'],
  i_a: [474, 'M89-9Q53-9 33 22Q13 53 13 113Q13 170 29 228Q45 285 73 337Q101 389 137 429Q172 469 212 493Q251 516 290 516Q309 516 326 509Q343 501 354 485Q360 476 366 476Q372 476 378 485Q389 501 396 506Q403 510 409 510Q422 510 419 496L330 113Q315 48 350 48Q373 48 392 79Q410 110 429 175Q432 186 442 186Q449 186 451 180Q453 174 451 166Q432 72 400 32Q368-9 323-9Q284-9 268 24Q251 57 264 114L277 169Q279 176 275 177Q270 178 267 172Q212 71 170 31Q127-9 89-9ZM114 42Q138 42 167 71Q196 100 225 146Q253 192 277 245Q301 298 316 347Q330 396 330 430Q330 491 287 491Q261 491 232 468Q203 444 177 404Q150 364 129 314Q107 263 94 209Q81 154 81 102Q81 67 90 55Q98 42 114 42Z'],
  i_e: [348, 'M129-9Q76-9 44 33Q12 74 12 150Q12 216 36 281Q59 346 97 399Q135 452 181 484Q226 516 269 516Q316 516 337 494Q357 471 357 433Q357 388 326 344Q294 299 238 264Q181 229 105 212Q83 207 82 187Q81 180 81 173Q81 165 81 158Q81 101 101 72Q120 43 154 43Q192 43 228 78Q263 113 287 177Q290 186 299 186Q305 186 307 181Q308 176 306 169Q274 81 229 36Q183-9 129-9ZM92 250Q90 243 95 239Q99 234 106 236Q168 253 210 288Q252 322 274 365Q295 408 295 449Q295 491 262 491Q233 491 199 457Q165 423 136 368Q107 313 92 250Z'],
  ab_l: [316, 'M6 750L251 750L251 18L307 18L307 0L10 0L10 18L65 18L65 732L6 732Z'],
  u_v: [769, 'M422 97L352 98L550 571L768 571L501 0L268 0L1 571L227 571Z'],
  u_o: [792, 'M396-16Q286-16 204 22Q122 59 76 128Q30 196 30 285Q30 376 76 444Q122 512 204 550Q286 588 396 588Q505 588 588 550Q670 512 716 444Q762 376 762 285Q762 196 716 128Q670 59 588 22Q505-16 396-16ZM396 135Q446 135 482 153Q517 171 536 205Q555 239 555 285Q555 333 536 367Q517 400 482 418Q446 436 396 436Q346 436 310 418Q274 400 255 367Q236 333 236 286Q236 239 255 205Q274 171 310 153Q346 135 396 135Z'],
  dot: [0, 'M-500 0C-500-276-276-500 0-500C276-500 500-276 500 0C500 276 276 500 0 500C-276 500-500 276-500 0Z'],
} satisfies Record<string, [number, string]>;

type Letter = [glyph: keyof typeof GLYPHS, x: number, y: number, size: number, color: string];

/** Letters of one alphabet, set tightly side by side */
function row(glyphs: Letter[0][], x: number, y: number, size: number, color: string): Letter[] {
  return glyphs.map((g) => {
    const l: Letter = [g, x, y, size, color];
    x += (GLYPHS[g][0] / 1000 - 0.065) * size;
    return l;
  });
}

// In the middle of the lid
const NAME: Letter[] = [
  ...row(['b_H', 'b_e', 'b_m'], -12.6, 3.5, 7.2, CREAM),
  ['an_T', -5.4, -2.3, 8.2, RED],
  ['i_i', -1.8, -2.3, 7.4, CREAM],
  ['ab_l', -0.2, -2.3, 10, GOLD],
  ['u_v', 2.8, -2.3, 6.6, CREAM],
  ['i_a', 7, -2.3, 9.8, RED],
  ['dot', 11.8, -1.9, 0.9, GOLD],
];
const HELLO: Letter[] = [
  ...row(['b_S', 'b_a', 'b_y'], 4.6, -46.15, 3.25, CREAM),
  ['an_h', 7.08, -49.9, 3.75, RED],
  ['i_e', 8.9, -49.9, 4.8, CREAM],
  ['ab_l', 10.75, -49.9, 4.5, GOLD],
  ['an_l', 12.15, -49.9, 3.75, CREAM],
  ['u_o', 13.05, -49.9, 3.5, RED],
  ['dot', 16.25, -49.62, 0.55, GOLD],
];

function shape([glyph, x, y, size]: Letter): Mask {
  const d = GLYPHS[glyph][1];
  const n = d.match(/-?\d+/g)!.map((v) => (+v * size) / 1000);
  const px = n.filter((_, i) => i % 2 === 0);
  const py = n.filter((_, i) => i % 2);
  const [x0, x1] = [x + Math.min(...px) - 0.1, x + Math.max(...px) + 0.1];
  const [y0, y1] = [y + Math.min(...py) - 0.1, y + Math.max(...py) + 0.1];
  const el = document.createElement('canvas');
  const w = (el.width = Math.ceil((x1 - x0) * PPU));
  const h = (el.height = Math.ceil((y1 - y0) * PPU));
  const c = el.getContext('2d', {willReadFrequently: true})!;
  const k = (size / 1000) * PPU;
  c.setTransform(k, 0, 0, -k, (x - x0) * PPU, (y1 - y) * PPU);
  c.fill(new Path2D(d));
  const a = c.getImageData(0, 0, w, h).data;
  const ink = new Float32Array(w * h);
  for (let i = 0; i < ink.length; i++) ink[i] = a[i * 4 + 3] / 255;
  return {a: ink, w, h, ppu: PPU, x0, y0: y1};
}

const area = (l: Pt[]) => Math.abs(l.reduce((n, p, i) => n + p[0] * l[(i + 1) % l.length][1] - l[(i + 1) % l.length][0] * p[1], 0)) / 2;

/** Each letter is rows of thread with a raised satin edge. Where letters overlap, only the later one is sewn. */
function sew(letters: Letter[], o: {edge: number; pitch: number; r: number; max: number}) {
  const masks = letters.map(shape);
  return masks.flatMap((m, i) => {
    const over = masks.slice(i + 1);
    const color = letters[i][4];
    const up = (i % 2) * 0.03;
    const rim: Seg[] = outline(m)
      .filter((l) => area(l) > 0.01)
      .flatMap((l) => across(l, o.pitch * 0.9, o.edge, true, 0.1))
      // No edge where another letter lies on top
      .filter(([a, b, c, d]) => !over.some((k) => [0, 0.5, 1].some((t) => cover(k, a + (c - a) * t, b + (d - b) * t) > 0.5)));
    return [
      {segs: fill(without(m, over), {angle: i % 2 ? -0.35 : 0.45, pitch: o.pitch, max: o.max}), color, r: o.r, high: 0.09, up},
      {segs: rim, color, r: o.r * 0.93, high: 0.13, up: up + 0.05},
    ];
  });
}

export const sewName = () => sew(NAME, {edge: 0.26, pitch: 0.056, r: 0.039, max: 1.2});
export const sewHello = () => sew(HELLO, {edge: 0.16, pitch: 0.05, r: 0.033, max: 0.8});

/** Where the gold thread leaves each full stop, and where it meets the S */
export const ENDS: {name: Pt; hello: Pt; say: Pt} = {name: [12.55, -2], hello: [16.75, -49.75], say: [5.65, -43.5]};
