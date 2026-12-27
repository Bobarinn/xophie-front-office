// The measurements that both the page and the room need. World space is metres.
// The floor is y=0 and the south glazing is on +X. Nothing here may import
// three.js, so the words can be placed before it has arrived.
export type Point = readonly [x: number, y: number, z: number];
export const room = { width: 5, depth: 4, height: 2.8 };
export const counter = { x: 0.33, z: -0.195, width: 2.25, depth: 0.715, height: 1.03, radius: 0.345 };
export const curveRadius = 3.45;
export const lamp: Point = [0.605, 1.31, -0.24];
export const bell = [0.028, 0.025] as const;
