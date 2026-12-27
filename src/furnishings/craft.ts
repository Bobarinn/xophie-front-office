import * as T from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type {Placement} from './layout.ts';

export const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
export type Point=T.Vector3;
export type Mat=T.MeshStandardNodeMaterial;
export const { PI,sin,cos,pow,sqrt,abs }=Math;
export const tau=PI*2;
export const rounded=(v:number,e:number)=>Math.sign(v)*pow(abs(v),e);
export function seeded(seed:number){
  return ()=>(seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
}

export function finish(name:string, colour:number, roughness:number){
 const mat=new T.MeshStandardNodeMaterial({vertexColors:true,color:colour,roughness});
 mat.name=name; mat.shadowSide=T.DoubleSide;
 return mat;
}

// Parts use local coordinates. Fold the transforms into the vertices once so
// all pieces of a given finish, including the two chairs, share one draw call.
export class Parts{
  private groups=new Map<Mat,T.BufferGeometry[]>();
  private origin=V();
  private yaw=0;
  frame(where:Placement,y=0){
    this.origin.set(where.x,y,where.z);
    this.yaw=where.yaw;
  }
  add(m:Mat,geo:T.BufferGeometry,tone:number|T.Color=1){
    const pos=geo.getAttribute('position');
    if(!geo.hasAttribute('color')){
      const colours=new Float32Array(pos.count*3);
      if(typeof tone==='number')colours.fill(tone);
      else for(let i=0;i<pos.count;i++)tone.toArray(colours,3*i);
      geo.setAttribute('color',new T.BufferAttribute(colours,3));
    }
    if(!geo.index)geo.setIndex(Array.from({length:pos.count},(_,i)=>i));
    geo.rotateY(this.yaw);
    geo.translate(this.origin.x,this.origin.y,this.origin.z);
    if(!this.groups.has(m))this.groups.set(m,[]);
    this.groups.get(m)!.push(geo);
  }
  box(m:Mat,size:Point,at:Point,bevel:number,tilt=0,tone=1){
    const g=new RoundedBoxGeometry(size.x,size.y,size.z,2,bevel);
    this.add(m,g.rotateX(tilt).translate(at.x,at.y,at.z),tone);
  }
  wire(m:Mat,points:Point[],radius:number,segments:number,sides=8,tone:number|T.Color=1,loop=false){
    const path=new T.CatmullRomCurve3(points,loop);
    const g=new T.TubeGeometry(path,segments,radius,sides,loop);
    this.add(m,g,tone);
  }
  lathe(m:Mat,rings:[number,number][],sides=48,at=V(),tone=1){
    const g=new T.LatheGeometry(rings.map(([r,h])=>new T.Vector2(r,h)),sides);
    this.add(m,g.translate(at.x,at.y,at.z),tone);
  }
  *commit(scene:T.Scene){
    for(const [mat,geos] of this.groups){
      yield;
      const geo=mergeGeometries(geos);
      const obj=new T.Mesh(geo,mat);
      obj.name=mat.name;
      obj.castShadow=obj.receiveShadow=true;
      scene.add(obj);
      geos.forEach(g=>g.dispose());
    }
    this.groups.clear();
  }
}

type Sample = (u:number,v:number,i:number,j:number)=>{p:Point; s?:number;t?:number;shade?:number|T.Color};
// Parametric patch with optional periodic first coordinate. Keep the UV seam
// for the grain, averaging its two normals for a continuous highlight.
export function patch(nx:number,ny:number,sample:Sample,wrap=false,flip=false){
  const g=new T.BufferGeometry();
  const count=(nx+1)*(ny+1);
  const pos=new Float32Array(3*count),uv=new Float32Array(2*count),colour=new Float32Array(3*count);
  const faces:number[]=[];
  for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
    const u=i/nx,v=j/ny,k=j*(nx+1)+i;
    const {p,s=u,t=v,shade=1}=sample(u,v,i,j);
    p.toArray(pos,3*k);
    uv[2*k]=s;uv[2*k+1]=t;
    if(typeof shade==='number')colour.fill(shade,3*k,3*k+3);
    else shade.toArray(colour,k*3);
    if(i&&j){
      const a=k-nx-2,b=a+1,c=k-1;
      if(flip)faces.push(a,c,b,b,c,k);
      else faces.push(a,b,c,b,k,c);
    }
  }
  g.setAttribute('position',new T.BufferAttribute(pos,3));
  g.setAttribute('uv',new T.BufferAttribute(uv,2));
  g.setAttribute('color',new T.BufferAttribute(colour,3));
  g.setIndex(faces);
  g.computeVertexNormals();
  if(wrap){
    const n=g.getAttribute('normal');
    for(let j=0;j<=ny;j++){
      const a=j*(nx+1),b=a+nx;
      const avg=V().fromBufferAttribute(n,a).add(V().fromBufferAttribute(n,b)).normalize();
      n.setXYZ(a,avg.x,avg.y,avg.z);n.setXYZ(b,avg.x,avg.y,avg.z);
    }
  }
  return g;
}
