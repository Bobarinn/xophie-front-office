import type * as T from 'three/webgpu';

// Wait until the graphics chip has finished everything it was given.
export async function drained(renderer: T.WebGPURenderer) {
  const backend = renderer.backend as unknown as {
    device?: { queue: { onSubmittedWorkDone(): Promise<void> } };
    gl?: WebGL2RenderingContext;
  };
  if (backend.device) await backend.device.queue.onSubmittedWorkDone();
  else backend.gl?.readPixels(0, 0, 1, 1, backend.gl.RGBA, backend.gl.UNSIGNED_BYTE, new Uint8Array(4));
}

// Review only. Browsers cap animation at the display rate, so frame counters
// cannot show how much time is left. Submit a run of frames instead and wait
// for the GPU to drain. The quotient is the full cost of one frame.
export async function frameCost(renderer: T.WebGPURenderer, draw: () => void, frames = 60) {
  // Compile pipelines and settle the shadow maps before the clock starts.
  for (let i = 0; i < 4; i++) draw();
  await drained(renderer);
  const runs: number[] = [];
  for (let run = 0; run < 5; run++) {
    const start = performance.now();
    for (let i = 0; i < frames / 5; i++) {
      draw();
      // Let the queue breathe. A real page never has twelve frames in flight.
      if (i % 3 === 2) await drained(renderer);
    }
    await drained(renderer);
    runs.push((performance.now() - start) / Math.floor(frames / 5));
  }
  runs.sort((a, b) => a - b);
  return { median: +runs[2].toFixed(2), best: +runs[0].toFixed(2), worst: +runs[4].toFixed(2) };
}
