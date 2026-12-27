import { makeSurface, type FinishName } from './surfaces';

self.onmessage = ({ data: { names, size } }: MessageEvent<{ names: FinishName[]; size: number }>) => {
  for (const name of names) {
    const surface = makeSurface(name, size);
    self.postMessage(
      { name, surface },
      { transfer: [surface.colour.buffer, surface.normalFinish.buffer] },
    );
  }
};
