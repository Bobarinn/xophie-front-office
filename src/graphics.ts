// Is there a graphics chip that can draw the room? Software rendering counts as
// none: it would take seconds for each frame and make the whole page slow.
export type Backend = 'webgpu' | 'webgl';

export async function graphics(preferWebGL = false): Promise<Backend | null> {
  if (!preferWebGL && navigator.gpu) {
    const adapter = await navigator.gpu.requestAdapter().catch(() => null);
    const slow = (thing: object | undefined) => !!(thing as { isFallbackAdapter?: boolean })?.isFallbackAdapter;
    if (adapter && !slow(adapter) && !slow(adapter.info)) return 'webgpu';
  }
  const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
  // Browsers keep only a few of these alive. Hand it back at once.
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return gl ? 'webgl' : null;
}
