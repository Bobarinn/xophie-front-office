// X/Z centre and rotation around vertical. A local +Z axis points forward.
export type Placement = {x:number;z:number; yaw:number};
export const chairs: Placement[]=[
  {x:2.079,z:-.524,yaw:-1.335},
  {x:2.021,z:.129,yaw:-1.555},
];
export const phone: Placement={x:-.40,z:-.314,yaw:2.037};
export const planter: Placement={x:1.991,z:-1.227,yaw:0};

export const chairFeet = [-1,1].flatMap(side=>[
  [side*.25,.212], [side*.235,-.234]
] as const);
