// Long work in small steps. A function that yields now and then can be run in
// one go, or in slices that let the page answer a visitor in between.
export type Work<R> = Generator<void, R>;

export function atOnce<R>(work: Work<R>): R {
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
}

// Let input, painting and timers through. Timers would wait at least 4 ms each
// time, and a second in a background tab, so use a message where possible.
export const pause = () =>
  'scheduler' in globalThis && 'yield' in (globalThis as { scheduler: object }).scheduler
    ? (globalThis as unknown as { scheduler: { yield(): Promise<void> } }).scheduler.yield()
    : new Promise<void>((done) => {
        const { port1, port2 } = new MessageChannel();
        port1.onmessage = () => {
          port1.close();
          done();
        };
        port2.postMessage(0);
      });

export async function inSlices<R>(work: Work<R>, signal?: AbortSignal, milliseconds = 12): Promise<R> {
  let from = performance.now();
  for (;;) {
    signal?.throwIfAborted();
    const step = work.next();
    if (step.done) return step.value;
    if (performance.now() - from < milliseconds) continue;
    await pause();
    from = performance.now();
  }
}
