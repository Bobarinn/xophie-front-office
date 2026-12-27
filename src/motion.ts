// Movement that can change its mind. Each follower keeps its own speed, so a
// new target bends the current motion instead of restarting it. All of them
// give the same result at any frame rate.

const wait = (seconds: number, span: number) => 1 - Math.exp(-seconds / span);

// Three equal poles. It starts and stops without a jolt and never overshoots
// from rest, which suits a camera. `reach` is the time to cover 90%.
export class Glide {
  value = 0;
  speed = 0;
  private push = 0;
  private readonly rate: number;
  constructor(reach: number) {
    this.rate = 5.322 / reach;
  }
  step(target: number, seconds: number) {
    const w = this.rate,
      fade = Math.exp(-w * seconds);
    const a = this.value - target,
      b = this.speed + w * a,
      c = (this.push + 2 * w * this.speed + w * w * a) / 2;
    const p = a + b * seconds + c * seconds * seconds,
      dp = b + 2 * c * seconds;
    this.value = target + p * fade;
    this.speed = (dp - w * p) * fade;
    this.push = (2 * c - 2 * w * dp + w * w * p) * fade;
    if (Math.abs(this.value - target) < 1e-5 && Math.abs(this.speed) < 1e-4) this.rest(target);
    return this.value;
  }
  rest(at: number) {
    this.value = at;
    this.speed = this.push = 0;
  }
}

// A light spring with one small rebound, for the plunger of the bell.
export class Spring {
  value = 0;
  speed = 0;
  private readonly hertz: number;
  private readonly damping: number;
  constructor(hertz: number, damping: number) {
    this.hertz = hertz;
    this.damping = damping;
  }
  step(target: number, seconds: number) {
    const w = 2 * Math.PI * this.hertz,
      decay = this.damping * w,
      ring = w * Math.sqrt(1 - this.damping ** 2);
    const a = this.value - target,
      b = (this.speed + decay * a) / ring;
    const fade = Math.exp(-decay * seconds),
      cos = Math.cos(ring * seconds),
      sin = Math.sin(ring * seconds);
    this.value = target + fade * (a * cos + b * sin);
    this.speed = fade * ((b * ring - decay * a) * cos - (a * ring + decay * b) * sin);
    if (Math.abs(this.value - target) < 1e-3 && Math.abs(this.speed) < 0.02) {
      this.value = target;
      this.speed = 0;
    }
    return this.value;
  }
}

// Rises quickly and falls slowly, as a filament does.
export class Ember {
  value = 0;
  private readonly rise: number;
  private readonly fall: number;
  constructor(rise: number, fall: number) {
    this.rise = rise;
    this.fall = fall;
  }
  step(target: number, seconds: number) {
    const span = target > this.value ? this.rise : this.fall;
    this.value += (target - this.value) * wait(seconds, span);
    if (Math.abs(this.value - target) < 0.0015) this.value = target;
    return this.value;
  }
}
