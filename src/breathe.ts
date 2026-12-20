// Long work is done in short turns, so the page can draw and answer in between.

const {port1, port2} = new MessageChannel();
const waiting: (() => void)[] = [];
port1.onmessage = () => {
  waiting.shift()?.();
  since = performance.now();
};
let since = performance.now();

/** Lets the browser in, if this turn has gone on long enough for it to matter. */
export async function breathe(): Promise<void> {
  if (performance.now() - since < 10) return;
  await new Promise<void>((go) => {
    waiting.push(go);
    port2.postMessage(0);
  });
}

/** Waits until what is on the page has been drawn. Hidden pages draw nothing, so there it only waits a moment. */
export const drawn = () =>
  new Promise<void>((go) => {
    requestAnimationFrame(() => setTimeout(go));
    setTimeout(go, 150);
  });
