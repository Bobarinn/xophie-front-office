import * as T from 'three/webgpu';
import { deskReflections } from './materials';
import type { Surfaces } from './surfaces';
import { RectAreaLightTexturesLib } from 'three/addons/lights/RectAreaLightTexturesLib.js';
import { architecture, lampCentre } from './architecture';
import { incidentDirection, smooth, type Sun } from './sun';
import { exteriorShade, daylightReturn } from './daylight';
import { windowSky } from './sky';
import { daylightShadow } from './penumbra';

export function lightStudy(scene: T.Scene, renderer: T.WebGPURenderer, surfaces: Surfaces) {
  const { brightness: emission, ivory, linen, privacy } = architecture(scene, surfaces);
  const sky = windowSky(scene);
  const key = new T.DirectionalLight();
  const orient = daylightShadow(key);
  const ambient = new T.HemisphereLight();
  T.RectAreaLightNode.setLTC(RectAreaLightTexturesLib.init());
  exteriorShade(scene);
  const reflect = daylightReturn(scene);
  const windowFill = new T.RectAreaLight(0xffffff, 1, 3.29, 1.98);
  windowFill.position.set(2.79, 1.53, 0.1);
  windowFill.lookAt(0, 1.53, 0.1);
  const fill = new T.PointLight(0xffdeb8, 1, 6, 1.8);
  fill.position.set(-0.75, 1.7, 2.35);

  const opal = new T.PointLight(0xffb269, 1, 4.2, 2);
  opal.position.copy(lampCentre);
  const pool = new T.SpotLight(0xffc177, 1, 2.55, 1.43, 0.61, 2);
  pool.position.copy(lampCentre);
  pool.target.position.copy(lampCentre).setY(0);
  pool.castShadow = true;
  pool.shadow.camera.near = 0.07;
  pool.shadow.mapSize.set(1024, 1024);
  pool.shadow.radius = 7;
  pool.shadow.normalBias = 0.001;
  pool.shadow.bias = -0.00018;
  // Ceiling wash from daylight reflected by the polished, horizontal top.
  const ceiling = new T.SpotLight(0xffffff, 1, 5.8, 1.32, 0.99, 1.64);
  ceiling.position.set(-0.31, 1.18, 0.29);
  scene.add(ceiling, ceiling.target);
  const corridor = new T.SpotLight(0xffdbab, 1, 4.2, 1.41, 0.86, 1.75);
  corridor.position.set(-0.89, 2.61, -4.55);
  corridor.target.position.set(-0.87, 0.35, -5.1);
  const wash = new T.SpotLight(0xffd5a1, 1, 4.4, 1.22, 0.95, 2);
  wash.position.set(1.05, 2.72, -1.26);
  wash.target.position.set(1.05, 1.2, -2.15);
  scene.add(
    key,
    key.target,
    ambient,
    windowFill,
    fill,
    opal,
    pool,
    pool.target,
    corridor,
    corridor.target,
    wash,
    wash.target,
  );
  const probe = deskReflections(scene, renderer, lampCentre, emission, key, fill);
  const street = new T.Vector3(1, 0.373, 0.359).normalize();
  // The counter and opal are stationary during this study. Refresh their
  // shadow maps only when the light actually changes direction.
  pool.shadow.autoUpdate = false;
  pool.shadow.needsUpdate = true;
  key.shadow.autoUpdate = false;
  const lastDirection = new T.Vector3();
  return (s: Sun, exact: boolean) => {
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
    const solarColor = new T.Color(0xfff4e1).lerp(new T.Color(0xffa247), warm * (0.46 + 0.54 * evening));
    reflect(ray, solarColor, direct);
    ceiling.color.copy(solarColor).multiply(new T.Color(0xffedcd));
    ceiling.target.position.set(-0.62, 2.74, -0.15 - 0.98 * ray.z);
    ceiling.intensity = direct * 0.325 * smooth(ray.x, 0.1, 0.62) * (1 - smooth(ray.y, 0.67, 0.88));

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
    renderer.toneMappingExposure = 1.23 - 0.225 * day - 0.048 * high;
    const skyTint = new T.Color(0x559ef5)
      .lerp(new T.Color(0xa7ccff), dawn)
      .lerp(new T.Color(0xbfdfff), day);
    const skylight = 0.139 + 0.445 * blue + 0.017 * dawn + day * (0.25 + 0.785 * high);
    // Upward faces indoors look at a pale ceiling and lime walls, with only a
    // slice of sky. Without this the concrete takes on the full blue of the sky.
    ambient.color.copy(skyTint).lerp(new T.Color(0xf6e6d2), 0.2 + 0.2 * dawn + 0.24 * day);
    ambient.groundColor
      .set(0x879dcc)
      .lerp(new T.Color(0xf3c7a2), dawn)
      .lerp(solarColor, day * 0.6);
    ambient.intensity = skylight * (0.42 + 0.085 * high);
    windowFill.color
      .copy(skyTint)
      .lerp(new T.Color(0xfff6ea), 0.12 * dawn + 0.3 * day)
      .lerp(new T.Color(0xffd497), day * warm * evening * 0.73);
    windowFill.intensity = skylight * 1.76;
    fill.color
      .set(0x7097d9)
      .lerp(new T.Color(0xffdfbb), dawn)
      .lerp(solarColor, day * 0.55);
    fill.intensity = skylight * 0.82 + 0.13 * (1 - dawn);
    // Diffuse light transmitted through the slat edges as the sky brightens.
    linen.emissive.copy(skyTint).multiplyScalar(0.015 * skylight + 0.002 * direct);
    const lamp = 0.91 * (1 - smooth(el, -11, 15)) + 0.155 * (1 - smooth(el, 14, 35));
    opal.intensity = 0.47 * lamp;
    pool.intensity = 0.46 * lamp;
    emission.value = lamp * 1.52;
    corridor.intensity = 2.25 + 0.56 * day;
    wash.intensity = 0.135 + 0.205 * lamp;
    ivory.emissiveIntensity = 0.22 + 0.75 * lamp;
    privacy.emissiveIntensity = 0.3 + 0.68 * day;
    probe(new T.Vector3(s.south, s.up, s.west), exact);
  };
}
