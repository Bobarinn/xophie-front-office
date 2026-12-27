// The words are printed on a wall whose light changes all day. Read the wall
// and pick dark or pale lettering, whichever stands out more.
export type Tone = 'ink' | 'pale';

const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const luminance = (r: number, g: number, b: number) =>
  0.2126 * linear(r / 255) + 0.7152 * linear(g / 255) + 0.0722 * linear(b / 255);

const ink = luminance(0x17, 0x13, 0x0f),
  pale = luminance(0xff, 0xfa, 0xf1);

// `dark` and `light` are the luminance of the darkest and lightest parts of
// the wall behind the words. The current tone is kept unless the other is
// clearly better, so it changes once at dusk and once at dawn. For a while
// around each change the wall is too grey for either to stand out by itself.
// `lift`, 0 to 1, is how much of a halo the small words need then.
// When neither stands out, a shaded wall looks more like a room at dusk than a
// brightened one does, so pale lettering is preferred by this much.
const shade = 1.2;
export function lettering(dark: number, light: number, now?: Tone): { tone: Tone; lift: number } {
  const asInk = (dark + 0.05) / (ink + 0.05),
    asPale = (pale + 0.05) / (light + 0.05);
  const margin = now === 'ink' ? 1.06 : now === 'pale' ? 1 / 1.06 : 1;
  const tone = asInk * margin >= asPale * shade ? 'ink' : 'pale';
  const contrast = tone === 'ink' ? asInk : asPale;
  return { tone, lift: Math.min(1, Math.max(0, (5.6 - contrast) / 1.4)) };
}

export function spread(pixels: Uint8ClampedArray) {
  const all: number[] = [];
  for (let i = 0; i < pixels.length; i += 4) all.push(luminance(pixels[i], pixels[i + 1], pixels[i + 2]));
  all.sort((a, b) => a - b);
  const at = (share: number) => all[Math.min(all.length - 1, Math.floor(share * all.length))];
  return { dark: at(0.05), light: at(0.95) };
}
