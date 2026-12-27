import { makeSurface, type FinishName } from './surfaces';

self.onmessage = ({ data: names }: MessageEvent<FinishName[]>) => {
  for (const name of names) {
    const surface = makeSurface(name);
    self.postMessage(
      { name, surface },
      { transfer: [surface.colour.buffer, surface.normalFinish.buffer] },
    );
  }
};
