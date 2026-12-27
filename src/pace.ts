// Keeps movement smooth on slower machines. Nearly all of the cost of a frame
// is in its pixels, so when moving frames keep arriving late, draw fewer. The
// size never climbs back by itself: a picture that keeps changing sharpness is
// worse than one that is slightly soft.
const steps = [1, 0.85, 0.72, 0.6];

export function pace() {
  let display = 1000 / 60, // interval between screen refreshes
    average = 0,
    count = 0,
    step = 0;
  return {
    get scale() {
      return steps[step];
    },
    // Call between exposures, when nothing but the display sets the interval.
    resting(interval: number) {
      if (interval > 4 && interval < 60) display += (interval - display) * 0.05;
      count = 0;
    },
    // Call for each exposure in a run of movement. True when the size changed.
    moving(interval: number) {
      // Sixty a second is the aim, or every refresh on a slower screen.
      const aim = Math.max(1000 / 60, display);
      // A long gap is a pause or another program, not the cost of the room.
      if (interval > aim * 5) return false;
      average = count ? average + (interval - average) * 0.12 : aim;
      if (++count < 16 || average < aim * 1.2 || step === steps.length - 1) return false;
      step++;
      count = 0;
      return true;
    },
  };
}
