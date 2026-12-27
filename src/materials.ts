import { chairs,chairFeet,planter,phone,type Placement } from './furnishings/layout';
import { layers } from './camera';
import * as T from 'three/webgpu';
import {
  cameraPosition,
  positionWorld,
  texture,
  uniform,
  vec3,
  normalWorld,
  normalView,
  positionViewDirection,
  reflector,
  screenUV,
  smoothstep,
  float,
  vec2,
  reflect,
  cubeTexture,
  lights,
  mix,
  materialEmissive,
  screenSize,
} from 'three/tsl';
import type { Surface, Surfaces, FinishName } from './surfaces';
import { counter } from './plan';
import type { Tier } from './quality';

// Balance the two largest surfaces across separate workers on multicore
// devices. Only raw bytes cross threads and nothing is regenerated per frame.
export async function generateMaterials(size: number) {
  const names: FinishName[] = ['stone', 'oak', 'plaster', 'concrete', 'brass'];
  const concurrency = navigator.hardwareConcurrency || 2;
  const batches =
    concurrency >= 6
      ? [names.slice(0, 1), names.slice(1, 2), names.slice(2)]
      : concurrency >= 4
        ? [
            [names[0], names[2]],
            [names[1], names[3], names[4]],
          ]
        : [names];
  const result = {} as Surfaces;
  const workers: Worker[] = [];
  try {
    await Promise.all(
      batches.map(
        (batch) =>
          new Promise<void>((resolve, reject) => {
            const worker = new Worker(new URL('./surfaces.worker.ts', import.meta.url), {
              type: 'module',
            });
            workers.push(worker);
            let remaining = batch.length;
            worker.onmessage = ({ data }: MessageEvent<{ name: FinishName; surface: Surface }>) => {
              result[data.name] = data.surface;
              if (--remaining === 0) resolve();
            };
            worker.onerror = (e) => reject(new Error(e.message || 'Surface synthesis failed'));
            worker.postMessage({ names: batch, size });
          }),
      ),
    );
    return result;
  } finally {
    for (const worker of workers) worker.terminate();
  }
}

function maps(surface: Surface) {
  const make = (data: Uint8Array<ArrayBuffer>, colour: boolean) => {
    const tex = new T.DataTexture(data, surface.width, surface.height);
    if (colour) tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.magFilter = T.LinearFilter;
    tex.minFilter = T.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    return tex;
  };
  return { map: make(surface.colour, true), normalMap: make(surface.normalFinish, false) };
}
export type Finish = T.MeshStandardNodeMaterial;
function mapped(textures: ReturnType<typeof maps>, colour = 0xffffff, normalScale = 1, roughness = 1) {
  const m = new T.MeshStandardNodeMaterial({ color: colour, vertexColors: true, ...textures });
  m.normalScale.setScalar(normalScale);
  m.roughnessNode = texture(textures.normalMap).a.mul(roughness).clamp(0.09, 0.99);
  return m;
}

function opalGlass() {
  const brightness = uniform(0);
  const material = new T.MeshPhysicalNodeMaterial({
    color: 0xf6f2e9,
    roughness: 0.44,
    ior: 1.49,
    clearcoat: 1,
    clearcoatRoughness: 0.084,
  });
  // Milk glass transmits the interior source through a thin scattering wall.
  // A longer path toward the silhouette warms and dims the edge. A lower
  // source makes a broad hot spot in the lower half above the metal collar.
  const facing = normalWorld.dot(cameraPosition.sub(positionWorld).normalize()).clamp(0.001, 1);
  const rim = float(0.42).div(facing.add(0.12)).negate().exp();
  const source = normalWorld.y.mul(0.5).add(1.16).pow(-1.62);
  const socket = smoothstep(-0.95, -0.64, normalWorld.y).mul(0.67).add(0.33);
  const light = brightness.mul(source).mul(socket).mul(rim);
  // A lamp turned down glows amber, and whitens as it rises.
  const rising = smoothstep(0.35, 2.41, brightness);
  const filament = mix(vec3(1, 0.59, 0.26), vec3(1, 0.81, 0.52), rising);
  const tint = filament.mul(vec3(1, rim.mul(0.47).add(0.53), rim.mul(0.73).add(0.27)));
  // Keep the brightest part of the shell just under the shoulder of the tone
  // curve. It holds its form at night and leaves room for the voice to lift it.
  material.emissiveNode = tint.mul(light).mul(0.86);
  material.shadowSide = T.FrontSide;
  return { material, brightness };
}

// The smooth tops reflect the room through a mirrored camera. Mip filtering
// widens the reflection with roughness. The cut edges retain their own finish.
function polish(scene: T.Scene, height: number, scale: number, finish: T.DataTexture) {
  const plane = reflector({ resolutionScale: scale, generateMipmaps: true, bounces: false });
  plane.target.rotation.x = -Math.PI / 2;
  plane.target.position.y = height;
  scene.add(plane.target);
  const tex = texture(finish);
  const uv = screenUV.flipX().add(tex.rg.sub(0.5).mul(0.065));
  const blur = tex.a
    .mul(8.4)
    .add(height > 0 ? 0.18 : 0.9)
    .add(screenSize.y.div(1200).log2())
    .sub(0.36)
    .max(0);
  const radiance = plane.sample(uv).level(blur).rgb;
  const facing = normalView.dot(positionViewDirection).clamp(0, 1);
  const fresnel = facing.oneMinus().pow(5).mul(0.94).add(0.046);
  const weight = smoothstep(0.82, 0.995, normalWorld.y).mul(
    smoothstep(height - 0.004, height, positionWorld.y),
  );
  return radiance.mul(fresnel).mul(weight).mul(tex.a.mul(-0.65).add(1.06));
}

type Footprint = readonly [x: number, z: number, radius: number];
function groundObject([x, z, r]: Footprint) {
  // Two length scales for the foot contacting the slab and the wider occlusion
  // of the room by the object. Per pixel to avoid triangulation under the base.
  const gap = positionWorld.xz.sub(vec2(x, z)).length().sub(r).max(0);
  return gap.mul(-245).exp().mul(0.54).add(gap.mul(-34).exp().mul(0.39)).oneMinus();
}

// Evaluate broad occlusion from each seat and the short, sharper contact
// under its feet in the same local frame used for the timber geometry.
function footprint({x,z,yaw}:Placement) {
  const d=positionWorld.xz.sub(vec2(x,z));
  const c=Math.cos(yaw),s=Math.sin(yaw);
  return vec2(d.dot(vec2(c,-s)),d.dot(vec2(s,c)));
}
function seatingContact(){
  const radius=footprint(planter).length().sub(.152).max(0);
  let occlusion=radius.mul(-13).exp().mul(.72).oneMinus();
  for (const chair of chairs){
    const p=footprint(chair);
    const shade=p.sub(vec2(0,.117));
    const cast=shade.dot(shade).mul(-6.9).exp().mul(.52).oneMinus();
    occlusion=occlusion.mul(p.dot(p).mul(-10).exp().mul(.6).oneMinus()).mul(cast);
    for(const [x,z] of chairFeet){
      const d=p.sub(vec2(x,z)).length().sub(.013).max(0);
      const leg=p.sub(vec2(x,z+.069)).div(vec2(.041,.103));
      const taper=leg.dot(leg).negate().exp().mul(.31).oneMinus();
      occlusion=occlusion.mul(d.mul(-92).exp().mul(.64).add(d.mul(-17).exp().mul(.31)).oneMinus()).mul(taper);
    }
  }
  return occlusion;
}
function phoneContact(){
  const p=footprint(phone);
  const d=p.abs().sub(vec2(.079,.09)).max(0).length().sub(.012).max(0);
  const cord=p.sub(vec2(-.154,.022)).div(vec2(.038,.077));
  return d.mul(-200).exp().mul(.62).add(d.mul(-31).exp().mul(.32))
    .add(cord.dot(cord).negate().exp().mul(.24)).oneMinus().max(.02);
}

export function finishes(
  scene: T.Scene,
  surfaces: Surfaces,
  counterHeight: number,
  lamp: Footprint,
  bell: Footprint,
  { mirror }: Tier,
) {
  const wood = maps(surfaces.oak),
    quartz = maps(surfaces.stone),
    lime = maps(surfaces.plaster);
  const cement = maps(surfaces.concrete),
    metal = maps(surfaces.brass);
  const plaster = mapped(lime);
  const ceiling = mapped(lime, 0xfffdfb, 0.4, 1.03);
  // Years of trowelling, sun and passing hands. Broad patches come from the
  // same map read at a larger scale. Scuffs gather at the skirting, and the
  // arch darkens a little at shoulder height where people turn the corner.
  const broad = (scale: number, x: number, y: number) =>
    texture(lime.map, positionWorld.xy.add(positionWorld.zz.mul(vec2(0.7, 0.2))).mul(scale).add(vec2(x, y)))
      .level(float(2.5))
      .g.div(0.75);
  const patches = broad(0.115, 0.13, 0.61).pow(1.6).mul(broad(0.31, 0.71, 0.27).pow(0.9));
  const low = positionWorld.y.sub(0.09).max(0);
  const scuff = low.mul(-5.5).exp().mul(broad(1.7, 0.4, 0.2).oneMinus().mul(3.4).add(0.2).clamp(0, 1)).mul(0.2);
  const corner = positionWorld.xz.sub(vec2(-0.345, -2)).length().mul(-13).exp();
  const touch = positionWorld.y.sub(1.22).div(0.3);
  const hands = corner.mul(touch.mul(touch).negate().exp()).mul(0.13);
  plaster.colorNode = texture(lime.map)
    .rgb.mul(patches.clamp(0.9, 1.06))
    .mul(vec3(scuff.add(hands)).mul(vec3(0.85, 1, 1.2)).oneMinus());
  const oak = mapped(wood),
    ash = mapped(wood, 0xd4cbc3, 0.82, 1.08);
  const stone = mapped(quartz),
    floor = mapped(cement);
  const brass = mapped(metal);
  brass.metalness = 0.996;
  const { material: globe, brightness } = opalGlass();
  // The bell catches a little more light while a pointer rests on it.
  const invite = uniform(0);
  const cup = positionWorld.sub(vec3(bell[0], counterHeight + 0.03, bell[1])).length();
  const onBell = smoothstep(0.07, 0.1, cup).oneMinus();
  brass.userData.onBell = onBell;
  brass.userData.invite = onBell.mul(invite).mul(0.3).add(1);
  const basic = (color: number, roughness = 0.83, metalness = 0) =>
    new T.MeshStandardNodeMaterial({ color, roughness, metalness, vertexColors: true });
  const bronze = basic(0x56483a, 0.42, 0.28),
    shadow = basic(0x312821),
    gap = basic(0x71583f, 0.7), // the stained edge under the worktop, always in its shade
    linen = basic(0x968979, 0.7);
  const ivory = basic(0xf6efdf, 0.3),
    cove = basic(0xf0d9bb),
    privacy = basic(0xdeccb5);
  // A fluted privacy panel diffuses light across the door. The dark frame
  // absorbs light at the edges, with a softer loss toward the foot.
  privacy.emissive.set(0xffdfbe).multiplyScalar(0.15);
  const across = positionWorld.x.add(1.14);
  const height = positionWorld.y.sub(1.206);
  const inset = smoothstep(0.048, 0.078, across.abs())
    .oneMinus()
    .mul(smoothstep(0.749, 0.825, height.abs()).oneMinus());
  const reeds = across.mul((2 * Math.PI) / 0.01283).sin();
  // The room behind is brightest near its ceiling, and has a worktop in it.
  const wash = smoothstep(-0.8, 0.75, height)
    .mul(0.5)
    .add(0.32)
    .mul(smoothstep(-0.36, -0.2, height).mul(0.3).add(0.7));
  privacy.emissiveNode = materialEmissive
    .mul(wash)
    .mul(reeds.mul(0.18).add(1))
    .mul(inset.mul(0.59).add(0.41));
  cove.emissive.set(0xffd29e).multiplyScalar(0.36);
  ivory.emissive.set(0xffd8a4).multiplyScalar(0.68);

  const stoneRadiance = polish(scene, counterHeight, 0.34 * mirror, quartz.normalMap);
  const contact = groundObject(lamp).mul(groundObject(bell)).mul(phoneContact());
  stone.colorNode = texture(quartz.map).rgb.mul(contact);
  stone.emissiveNode = stoneRadiance.mul(contact);
  const floorShade=seatingContact();
  // Grey cement. The aggregate carries what warmth there is.
  floor.colorNode=texture(cement.map).rgb.mul(vec3(.95,1,1.13)).mul(floorShade);
  floor.emissiveNode = polish(scene, 0, 0.22 * mirror, cement.normalMap).mul(floorShade);
  const materials = {
    oak,
    ash,
    stone,
    floor,
    plaster,
    ceiling,
    brass,
    globe,
    bronze,
    shadow,
    gap,
    linen,
    ivory,
    cove,
    privacy,
  };
  for (const [name, m] of Object.entries(materials)) m.name = name;
  return { ...materials, brightness, invite };
}

// Per-piece coordinates in physical units. Cut stone uses an oblique projection
// through its thickness to keep mineral bands continuous across eased edges.
export function coordinates(g: T.BufferGeometry, m: Finish) {
  const p = g.getAttribute('position');
  const uv = new Float32Array(p.count * 2);
  const generated = g.getAttribute('uv');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    let u = x,
      v = y;
    switch (m.name) {
      case 'oak':
        return; // board-local coordinates set before bending.
      case 'ash':
        u = (x + 0.85 * z) / 0.84;
        v = y / 2.2;
        break;
      case 'plaster':
        u = (x - 0.76 * z) / 3.56 + 0.44;
        v = (y + 0.32 * z) / 3.56 + 0.19;
        break;
      case 'ceiling':
        u = x / 3.56;
        v = z / 3.56;
        break;
      case 'floor':
        u = x / 3.26;
        v = z / 3.26;
        break;
      case 'stone':
        u = (x + 0.62 * (y - 1.03)) / 2.72 + 0.38;
        v = (z - 0.87 * (y - 1.03)) / 1.36 + 0.69;
        break;
      case 'brass':
        u = generated.getX(i);
        v = (y + 0.05 * generated.getY(i)) / 0.14;
        break;
    }
    uv[2 * i] = u;
    uv[2 * i + 1] = v;
  }
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
}

// A conductor sees the room, including the panels between lights. The area
// emitters in the diffuse lighting rig represent these same panels, so count
// the sun directly and obtain the rest of the specular response from the room.
function brassReflection(
  m: Finish,
  environment: T.CubeTexture,
  lamp: T.Vector3,
  level: T.Node<'float'>,
  finer: number,
) {
  const eye = cameraPosition.sub(positionWorld).normalize();
  const ray = reflect(eye.negate(), normalWorld);
  const brushed = smoothstep(0.12, 0.135, positionWorld.xz.sub(vec3(lamp).xz).length()).oneMinus();
  // Hands keep the bell brighter than the rest of the metalwork.
  const handled = m.userData.onBell as T.Node<'float'>;
  const polish = texture(m.normalMap!).a.add(brushed.mul(0.09)).add(0.024).mul(handled.mul(-0.42).add(1));
  const spread = polish.mul(polish);
  const centre = vec3(lamp);
  // Project reflections back to the room envelope. For downward rays that
  // land on the worktop, use the shorter intersection with the stone.
  const inverse = ray.abs().max(0.00001).reciprocal();
  const toWall = vec3(2.5, 1.4, 2)
    .sub(positionWorld.sub(vec3(0, 1.4, 0)).mul(ray.sign()))
    .mul(inverse);
  const wall = toWall.x.min(toWall.y).min(toWall.z).max(0.02);
  const plane = positionWorld.y.sub(1.03).div(ray.y.negate().max(0.00001)).clamp(0.001, 10);
  const point = positionWorld.add(ray.mul(plane));
  const onDesk = smoothstep(0.24, 0.49, point.z.add(0.2).abs())
    .oneMinus()
    .mul(smoothstep(0.98, 1.12, point.x.sub(0.33).abs()).oneMinus())
    .mul(smoothstep(0, 0.02, ray.y.negate()))
    .mul(smoothstep(1.027, 1.03, positionWorld.y));
  const reflected = positionWorld.add(ray.mul(wall)).sub(centre).normalize();
  const reflectedStone = point.sub(centre).normalize();
  const lod = spread.mul(295 * finer).add(mix(1.5, 1.05, handled)).log2();
  // Fade between reflection directions instead of sweeping a razor-thin
  // feature across the foot when the ray crosses the stone edge.
  const room = mix(
    cubeTexture(environment, reflected).level(lod).rgb,
    cubeTexture(environment, reflectedStone).level(lod.add(0.5)).rgb,
    onDesk,
  );
  // The probe lives inside the glass. Insert its finite silhouette separately
  // so curved metal reflects a broad soft lamp in the correct position.
  const toGlobe = centre.sub(positionWorld);
  const along = toGlobe.dot(ray);
  const miss = toGlobe.sub(ray.mul(along)).length();
  const feather = spread.mul(toGlobe.length()).mul(2.3).add(0.009);
  const glass = smoothstep(float(0.112).sub(feather), float(0.112).add(feather), miss)
    .oneMinus()
    .mul(smoothstep(0, 0.09, along));
  const bulb = vec3(1, 0.65, 0.35).mul(level);
  const glow = bulb.mul(1.8).add(room.mul(0.78));
  // The rougher component of a satin finish returns a broad, dimmer
  // reflection proportional to the projected solid angle of the lamp.
  const incident = normalWorld.dot(toGlobe.normalize()).max(0);
  const solidAngle = float(0.112 * 0.112)
    .div(toGlobe.dot(toGlobe))
    .min(1);
  const satin = incident.mul(solidAngle).mul(brushed.mul(0.57).add(0.19));
  const lobe = miss
    .div(toGlobe.length())
    .mul(-6.5)
    .exp()
    .mul(smoothstep(0, 0.11, along));
  const scatter = bulb.mul(satin.add(lobe.mul(0.42)));
  const fresnel = normalWorld.dot(eye).clamp(0, 1).oneMinus().pow(5);
  const f0 = texture(m.map!).rgb;
  const reflectedColor = mix(f0, vec3(1), fresnel);
  const window = smoothstep(0.54, 0.94, reflected.x).mul(onDesk.oneMinus());
  const foot = positionWorld.xz.sub(centre.xz).length();
  const socket = smoothstep(0.021, 0.044, foot)
    .oneMinus()
    .mul(smoothstep(1.047, 1.063, positionWorld.y).oneMinus());
  return mix(room.mul(window.mul(1.3).add(0.94)), glow, glass)
    .add(scatter)
    .mul(reflectedColor)
    .mul(socket.mul(-0.62).add(1));
}

// The visitor sees the full finishes on layer 1. In the three planar
// reflections and the HDR probe, layer 2 provides diffuse versions instead.
// This keeps every reflection single-bounce, including the first frame after
// a resize, when a different reflector's old texture is no longer valid.
export function singleBounce(scene: T.Scene, visitor: T.Camera) {
  scene.onBeforeRender = (_renderer, _scene, camera) => {
    if (camera !== visitor) {
      camera.layers.disable(layers.plane);
      camera.layers.enable(layers.diffusePlane);
    }
  };
}

// The cube camera sees the sun and room but excludes the reflective brass
// and globe themselves. Their silhouettes remain in the shadow maps.
export function deskReflections(
  scene: T.Scene,
  renderer: T.WebGPURenderer,
  lamp: T.Vector3,
  level: T.Node<'float'>,
  key: T.DirectionalLight,
  { probe }: Tier,
) {
  const target = new T.CubeRenderTarget(probe, {
    type: T.HalfFloatType,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  });
  const camera = new T.CubeCamera(0.025, 18, target);
  // The levels of a smaller map hold the same blur one step earlier.
  const shift = Math.log2(probe / 256);
  camera.position.copy(lamp);
  const proxies: T.Mesh[] = [];
  scene.traverse((o) => {
    if (!(o instanceof T.Mesh)) return;
    const m = o.material as Finish;
    if (!['stone', 'floor', 'brass', 'globe','Telephone resin'].includes(m.name)) return;
    const proxy = new T.MeshStandardNodeMaterial({
      map: m.map,
      color: m.color,
      vertexColors: m.vertexColors,
      roughness: 0.55,
    });
    proxy.shadowSide = m.shadowSide;
    const copy = new T.Mesh(o.geometry, proxy);
    copy.castShadow = o.castShadow;
    copy.receiveShadow = o.receiveShadow;
    proxies.push(copy);
    if (m.name === 'stone' || m.name === 'floor') {
      o.layers.set(layers.plane);
      copy.layers.set(layers.diffusePlane);
      return;
    }
    o.layers.set(layers.probe);
    copy.layers.set(layers.diffuseProbe);
    if(m.name==='Telephone resin'){
      const eye=cameraPosition.sub(positionWorld).normalize();
      const ray=reflect(eye.negate(),normalWorld);
      // Straight down, the probe sees the bright pool under the lamp. A metre
      // away the stone is much dimmer, so fade that part of the reflection.
      const down=smoothstep(.02,.4,ray.y.negate()).mul(level.clamp(0,1)).mul(.93).oneMinus();
      const room=cubeTexture(target.texture,ray).level(float(3.23 + shift)).rgb.mul(down);
      const glancing=normalWorld.dot(eye).clamp(0,1).oneMinus().pow(5);
      // The reflection camera sits inside the opal. Integrate its visible
      // area separately, including the soft tail of the moulded resin.
      const lampRay=vec3(lamp).sub(positionWorld).normalize();
      const incidence=lampRay.dot(ray).clamp(0,1);
      const highlight=incidence.pow(74).mul(.54).add(incidence.pow(10).mul(.12));
      // The slab hides the lamp from faces that turn down toward it.
      const clear=smoothstep(-.25,.2,normalWorld.y).mul(smoothstep(1.052,1.066,positionWorld.y));
      const glow=vec3(1,.69,.4).mul(level).mul(highlight).mul(clear);
      // Lamplight returned by the pale stone fills the shaded side of the case.
      const facingStone=normalWorld.y.mul(-.5).add(.5);
      const nearStone=positionWorld.y.sub(1.03).mul(-5.2).exp();
      const bounce=vec3(1,.74,.5).mul(level).mul(facingStone).mul(nearStone.mul(.6).add(.4))
        .mul(normalWorld.x.mul(.4).add(.6)).mul(.2);
      // The joint above the rubber foot is recessed, so it reflects nothing.
      const joint=smoothstep(counter.height+.0185,counter.height+.027,positionWorld.y);
      m.emissiveNode=room.add(glow).mul(glancing.mul(.48).add(.061)).mul(joint).add(bounce.mul(vec3(m.color.r,m.color.g,m.color.b)));
    }
    if (m.name === 'brass') {
      m.lightsNode = lights([key]);
      m.emissiveNode = brassReflection(m, target.texture, lamp, level, probe / 256).mul(m.userData.invite as T.Node<'float'>);
      proxy.colorWrite = false;
      proxy.depthWrite = false;
    }
    if (m.name === 'globe') {
      // Retain narrow window reflections on the polished outer glass.
      const eye = cameraPosition.sub(positionWorld).normalize();
      const reflected = reflect(eye.negate(), normalWorld);
      const fresnel = normalWorld.dot(eye).clamp(0, 1).oneMinus().pow(5).mul(0.27).add(0.1);
      // Below its middle the globe faces the stone. Milk glass shows that as a
      // soft tone. The stripes of sun on the stone would make it look clear.
      const above = smoothstep(-0.3, 0.25, reflected.y);
      const specular = cubeTexture(target.texture, reflected)
        .level(mix(float(4.6 + shift), float(1.95 + shift), above))
        .rgb.mul(above.mul(0.6).add(0.4));
      // A cloudy inner layer picks up broad illumination through the wall
      // of the bulb, even on the side facing away from the window.
      const scattered = cubeTexture(target.texture, vec3(0.93, 0.19, -0.04))
        .level(float(6.7 + shift))
        .rgb.mul(normalWorld.x.mul(0.11).add(normalWorld.y.mul(0.035)).add(0.27))
        .mul(vec3(1, 0.965, 0.91));
      m.emissiveNode = (m.emissiveNode as T.Node<'vec3'>).add(specular.mul(fresnel)).add(scattered);
    }
  });
  scene.add(...proxies);
  camera.layers.enable(layers.diffuseProbe);
  const last = new T.Vector3(9, 9, 9);
  let lastExact = false;
  return {
    look(sun: T.Vector3, exact: boolean) {
      if (lastExact === exact && last.distanceToSquared(sun) < 0.000001) return;
      camera.update(renderer, scene);
      last.copy(sun);
      lastExact = exact;
    },
    // Look again next time, even if the sun has not moved.
    forget: () => last.setScalar(9),
  };
}
