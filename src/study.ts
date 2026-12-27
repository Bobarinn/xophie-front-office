import * as T from 'three/webgpu';
import { deskReflections } from './materials';
import type { Surfaces } from './surfaces';
import { measureRoom, type Lamp } from './bounce';
import type { Tier } from './quality';
import { mix, positionWorld, smoothstep, uniform, vec2 } from 'three/tsl';
import { architecture, lampCentre } from './architecture';
import { counter, curveRadius } from './plan';
import { incidentDirection, smooth, type Sun } from './sun';
import { exteriorShade } from './daylight';
import { RoomLight, downlight } from './irradiance';
import { windowSky } from './sky';
import { daylightShadow } from './penumbra';
import type { Look } from './lens';

// What a call does to the lamp. The glass follows each syllable. The room
// follows whole phrases, because a wall that flickers with speech would be
// unpleasant at night. `call` runs from 0 to 1 as Xophie answers.
export type Voice = { glass: number; room: number; call: number };
export const silent: Voice = { glass: 0, room: 0, call: 0 };

const rgbAxis = (v: T.Vector3) => [v.x, v.y, v.z] as const;

export function* lightStudy(scene: T.Scene, renderer: T.WebGPURenderer, surfaces: Surfaces, tier: Tier) {
  const { brightness: emission, ivory, linen, privacy, plunger, invite } = yield* architecture(scene, surfaces, tier);
  yield;
  const sky = yield* windowSky(scene, tier);
  const key = new T.DirectionalLight();
  const orient = daylightShadow(key, tier);
  exteriorShade(scene);
  yield;
  const room = new RoomLight(yield* measureRoom());

  const opal = new T.PointLight(0xffc08a, 1, 4.2, 2);
  opal.position.copy(lampCentre);
  // The stone hides the globe from everything below it. Follow the line to the
  // globe back up to the worktop and test it against the outline of the slab.
  const opalLevel = uniform(new T.Color(0));
  {
    const climb = positionWorld.y.sub(counter.height).div(positionWorld.y.sub(lampCentre.y)).clamp(0, 1);
    const q = mix(positionWorld.xz, vec2(lampCentre.x, lampCentre.z), climb).sub(vec2(counter.x, counter.z));
    const bent = vec2(q.x, q.y.add(q.x.mul(q.x).div(2 * curveRadius))).abs();
    const d = bent.sub(vec2(counter.width / 2 - counter.radius, counter.depth / 2 - counter.radius));
    const outside = d.max(0).length().add(d.x.max(d.y).min(0)).sub(counter.radius);
    const soft = climb.mul(0.112).add(0.004);
    const seen = smoothstep(soft.negate(), soft, outside);
    const below = positionWorld.y.lessThan(counter.height - 0.0005);
    (opal as T.PointLight & { colorNode: T.Node }).colorNode = opalLevel.mul(below.select(seen, 1));
  }
  const pool = new T.SpotLight(0xffc793, 1, 2.55, 1.43, 0.61, 2);
  pool.position.copy(lampCentre);
  pool.target.position.copy(lampCentre).setY(0);
  pool.castShadow = true;
  pool.shadow.camera.near = 0.07;
  pool.shadow.mapSize.set(1024, 1024);
  pool.shadow.radius = 7;
  pool.shadow.normalBias = 0.001;
  pool.shadow.bias = -0.00018;
  // Two recessed fittings: one in the staff passage, one washing the back wall.
  const washAt = new T.Vector3(1.05, 2.72, -1.26),
    washTo = new T.Vector3(1.05, 1.2, -2.15);
  const corridor = downlight(new T.Vector3(-0.89, 2.61, -4.55), new T.Vector3(-0.87, 0.35, -5.1), 1.41, 0.86, 4.2);
  const wash = downlight(washAt, washTo, 1.22, 0.95, 4.4);
  room.fittings.push(corridor, wash);
  // A lamp that looks white by day looks green beside the globe after dark.
  const fitting = new T.Color(),
    fittingByDay = new T.Color(0xffdcb6),
    fittingAtNight = new T.Color(0xffceaa);
  scene.add(
    key,
    key.target,
    room,
    opal,
    pool,
    pool.target,
  );
  const probe = deskReflections(scene, renderer, lampCentre, emission, key, tier);
  const street = new T.Vector3(1, 0.373, 0.359).normalize();
  // The counter and opal are stationary during this study. Refresh their
  // shadow maps only when the light actually changes direction.
  pool.shadow.autoUpdate = false;
  pool.shadow.needsUpdate = true;
  key.shadow.autoUpdate = false;
  const lastDirection = new T.Vector3();
  const rgb = (c: T.Color, k = 1) => [c.r * k, c.g * k, c.b * k] as const;
  const glow = (light: T.PointLight | T.SpotLight, strength: number): Lamp => {
    const at = light.position.toArray();
    const lamp = { at, reach: light.distance, colour: rgb(light.color, strength) };
    if (!(light instanceof T.SpotLight)) return lamp;
    const aim = light.target.position.clone().sub(light.position).normalize().toArray();
    const cos = [Math.cos(light.angle), Math.cos(light.angle * (1 - light.penumbra))] as const;
    return { ...lamp, aim, cos };
  };
  yield;
  room.setLamp([glow(opal, 0.47), glow(pool, 0.46)]);
  const solved = { el: 999, west: 999, exact: false };
  const setLight = (s: Sun, exact: boolean, look: Look, voice: Voice = silent) => {
    sky(s);
    const el = s.elevation,
      evening = smooth(s.west, -0.38, 0.38);
    const day = smooth(el, -4, 10);
    const dawn = smooth(el, -17, 3);
    const blue = smooth(el, -22, -7);
    const high = smooth(el, 8, 58);
    const warm = 1 - smooth(el, 7, 30);
    const sunlit = smooth(el, -0.5, 2.4) * (exact ? smooth(s.south, 0, 0.065) : 1);
    const streetlit = 1 - smooth(el, -21, -1);
    const direct = sunlit * (6.1 + high * 2.2 + warm * 1.35);
    const ray = new T.Vector3(...incidentDirection(s, exact)).normalize();
    const solarColor = new T.Color(0xfff4e1).lerp(new T.Color(0xffbf87), warm * (0.55 + 0.45 * evening));

    // The distant street fixture uses the shadow map while the sun is down.
    // There is a dark interval between the two sources, with sky light throughout.
    const direction = direct > 0 ? ray : street;
    if (!direction.equals(lastDirection)) {
      key.shadow.needsUpdate = true;
      lastDirection.copy(direction);
    }
    orient(direction, direct > 0 ? 0.00465 + 0.00035 * warm : 0.0088);
    key.color.copy(direct > 0 ? solarColor : new T.Color(0x7faef2));
    key.intensity = direct + 0.46 * streetlit;
    // Expose and balance as a photographer would at each hour. Dawn and dusk
    // stay a little under and cool, so lamplight and low sun read as warm.
    const morning = warm * day * (1 - evening),
      late = warm * day * evening,
      night = 1 - day;
    const dusk = blue * night;
    const clean = day * (1 - warm);
    look.exposure.value =
      1.76 + 0.6 * high * day + 0.3 * clean - 0.4 * morning - 0.02 * late - 0.08 * dusk - 0.34 * night * (1 - blue);
    look.balance.value.set(
      1 - 0.15 * morning - 0.05 * late - 0.13 * dusk - 0.07 * night - 0.025 * clean,
      1,
      1 + 0.27 * morning + 0.13 * late + 0.2 * dusk + 0.16 * night + 0.13 * clean,
    );
    look.contrast.value = 1.26 - 0.05 * high;
    look.saturation.value = 1.05;
    // Beams show best in low sun against a shaded wall. At dawn the sun almost
    // follows the glass, and the same haze would veil the plant.
    look.haze.value = 0.018 + 0.013 * late - 0.012 * morning;
    const skyTint = new T.Color(0x6f9eee)
      .lerp(new T.Color(0xb4cbfc), dawn)
      .lerp(new T.Color(0xe8ecff), day);
    const skylight = 0.139 + 0.445 * blue + 0.017 * dawn + day * (0.25 + 0.785 * high);
    // Diffuse light transmitted through the slat edges as the sky brightens.
    linen.emissive.copy(skyTint).multiplyScalar(0.015 * skylight + 0.002 * direct);
    const lamp = 0.91 * (1 - smooth(el, -11, 15)) + 0.155 * (1 - smooth(el, 14, 35));
    // By day the lamp starts dark and the picture is exposed for the sun, so it
    // needs more to be seen. After dark it is already near its brightest, so it
    // settles lower when Xophie answers and leaves her voice room to lift it.
    // The glass does this more than the room, which should stay readable.
    const rest = voice.call * night;
    const lit = lamp * (1 - 0.4 * rest) + voice.room * (0.62 + 0.38 * day);
    opalLevel.value.copy(opal.color).multiplyScalar(0.47 * lit);
    pool.intensity = 0.46 * lit;
    emission.value = 1.52 * (lamp * (1 - 0.74 * rest) + voice.glass * (1.2 + 0.37 * day));
    fitting.lerpColors(fittingAtNight, fittingByDay, day * (1 - 0.9 * warm * evening));
    const passage = 2.25 + 0.56 * day,
      spill = 0.135 + 0.205 * lamp;
    corridor.colour.value.copy(fitting).multiplyScalar(passage);
    wash.colour.value.copy(fitting).multiplyScalar(spill);
    room.hall.value.copy(fitting).multiplyScalar(0.21 * passage);
    // A quarter of a degree is about a minute of real time.
    if (Math.hypot(el - solved.el, (s.west - solved.west) * 57) > 0.25 || exact !== solved.exact) {
      Object.assign(solved, { el, west: s.west, exact });
      const source = key.color.clone().multiplyScalar(key.intensity);
      const sky = skyTint.clone().multiplyScalar(skylight * (1.9 + 4.6 * dusk));
      const ground = new T.Color(0x8d8f7a)
        .lerp(new T.Color(0xc59a63), day * warm * evening)
        .multiply(skyTint)
        .multiplyScalar(skylight * 0.9)
        .add(solarColor.clone().multiplyScalar(direct * 0.055));
      room.update({
        beam: { towards: rgbAxis(direction), colour: rgb(source), spread: 0.01 },
        sky: rgb(sky),
        ground: rgb(ground),
        passage: rgb(fitting, 0.11 * passage),
        lamps: [
          {
            at: washAt.toArray(),
            aim: washTo.clone().sub(washAt).normalize().toArray(),
            cos: [Math.cos(1.22), Math.cos(1.22 * 0.05)],
            reach: 4.4,
            colour: rgb(fitting, spill),
          },
        ],
      });
    }
    room.level(lit * (1 - 0.45 * dusk));
    ivory.emissiveIntensity = 0.22 + 0.75 * lamp;
    privacy.emissiveIntensity = 0.3 + 0.68 * day;
    probe.look(new T.Vector3(s.south, s.up, s.west), exact);
  };
  // Redraw the shadows and the reflections next time, whatever has changed.
  const forget = () => {
    key.shadow.needsUpdate = pool.shadow.needsUpdate = true;
    probe.forget();
  };
  return { key, setLight, plunger, invite, forget };
}
