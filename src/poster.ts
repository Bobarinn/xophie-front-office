import { crop, nearest, plates } from './plates.ts';
import { spread } from './overlay/lettering.ts';
import type { SolarDay } from './sun.ts';
import walls from './posters/walls.json' with { type: 'json' };

const files = import.meta.glob<string>('./posters/*.webp', { eager: true, query: '?url', import: 'default' });

export function poster(img: HTMLImageElement, painted: () => void) {
  let shape: keyof typeof plates = 'wide',
    hour = '',
    size = { w: 0, h: 0, raise: 0 };
  function pick() {
    const src = files[`./posters/${shape}-${hour}.webp`];
    if (src && img.getAttribute('src') !== src) img.src = src;
  }
  function lay() {
    const { width, height } = plates[shape];
    const { left, top, scale } = crop(size.w, size.h, size.raise, plates[shape]);
    img.style.width = (width * scale).toFixed(1) + 'px';
    img.style.height = (height * scale).toFixed(1) + 'px';
    img.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`;
    return { left, top, scale };
  }
  // Decoding it takes a moment, so let the browser do that in the background.
  img.addEventListener('load', () => img.decode().then(painted, () => {}));
  return {
    // The colour of the wall at this hour, known before the picture arrives.
    look(day: SolarDay, minutes: number) {
      hour = nearest(day, minutes);
      if (size.w) pick();
      return walls[hour as keyof typeof walls];
    },
    fit(w: number, h: number, raise: number) {
      size = { w, h, raise };
      shape = w / h < 0.9 ? 'tall' : 'wide';
      lay();
      if (hour) pick();
    },
    // How light the picture is behind an area of the page.
    light({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
      if (!img.complete || !img.naturalWidth || w < 1 || h < 1) return undefined;
      const { left, top, scale } = lay();
      const swatch = document.createElement('canvas');
      swatch.width = 32;
      swatch.height = 24;
      const paper = swatch.getContext('2d', { willReadFrequently: true })!;
      const to = img.naturalWidth / (plates[shape].width * scale);
      paper.drawImage(img, (x - left) * to, (y - top) * to, w * to, h * to, 0, 0, 32, 24);
      return spread(paper.getImageData(0, 0, 32, 24).data);
    },
  };
}
export type Poster = ReturnType<typeof poster>;
