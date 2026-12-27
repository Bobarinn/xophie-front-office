import * as T from 'three/webgpu';
import {float,mix,normalWorld,texture,uv,vec2,vec3} from 'three/tsl';
import {planter} from './layout.ts';
import {V,PI,tau,sin,cos,abs,pow,seeded,finish,patch,type Parts,type Mat,type Point} from './craft.ts';

// The pale central rib tapers into the tip. Secondary veins run outwards
// and slightly forward, sharing the curvature of the edges of a torn leaf.
function waxyLeaf(){
 const w=384,h=1024, data=new Uint8Array(w*h*4);
 const random=seeded(31298);
 const veins=Float32Array.from({length:400},()=>random()-.5);
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
   const v=j/h, x=2*i/w-1, u=abs(x);
   const y=v*114+sin(u*2.6+v*17)*.14+sin(v*43)*.26+(x>0?.44:0);
   const groove=sin(tau*y);
   const striae=veins[Math.floor(y)+10+(x>0?140:0)];
   const stripe=groove*.058+sin(3*y*tau)*.024+striae*.164;
   const marbling=sin(x*21+v*51)*sin(29*v-x*37)*.055+sin(19*v+sin(x*6))*.061;
   const body=.82+.12*v+stripe+marbling+(random()-.5)*.10;
   const edge=T.MathUtils.smoothstep(u,.936,1);
   const rib=1-T.MathUtils.smoothstep(u,.008*(1-v),.011+.019*(1-v));
   const sheen=x<0?.96:1;
   const p=(j*w+i)*4;
   data[p]=Math.min(255,(103*body+87*rib+38*edge)*sheen);
   data[p+1]=Math.min(255,(142*body+57*rib+9*edge)*sheen);
   data[p+2]=Math.min(255,(72*body+25*rib-8*edge)*sheen);
   data[p+3]=255;
 }
 const map=new T.DataTexture(data,w,h);
 map.colorSpace=T.SRGBColorSpace;map.magFilter=T.LinearFilter;
 map.minFilter=T.LinearMipmapLinearFilter;map.generateMipmaps=true;map.anisotropy=4;map.needsUpdate=true;
 const leaf=new T.MeshSSSNodeMaterial({map,vertexColors:true,roughness:.42,side:T.DoubleSide,
    bumpMap:map,bumpScale:.055,clearcoat:.12,clearcoatRoughness:.37});
 leaf.shadowSide=T.DoubleSide;
 leaf.thicknessColorNode=texture(map).rgb.mul(vec3(1.28,1,.6));
 leaf.thicknessPowerNode=float(1.38);
 leaf.thicknessScaleNode=float(1.55);
 leaf.thicknessDistortionNode=float(.19);
 leaf.thicknessAmbientNode=float(.12);
 leaf.thicknessAttenuationNode=float(.18);
 leaf.name='Strelitzia blades';
 // Dust settles on faces that look up and dulls the wax in uneven patches.
 const patchy=texture(map,uv().mul(vec2(2.3,.41)).add(vec2(.37,.12))).g.mul(1.9).clamp(0,1);
 const settled=normalWorld.y.clamp(0,1).pow(1.4).mul(patchy.mul(.6).add(.4));
 leaf.colorNode=mix(texture(map).rgb,vec3(.42,.41,.35),settled.mul(.17));
 leaf.roughnessNode=float(.33).add(patchy.mul(.17)).add(settled.mul(.22));
 leaf.clearcoatRoughnessNode=float(.24).add(patchy.mul(.2)).add(settled.mul(.3));
 return leaf;
}

const spread=(x:number,h:number,d:number)=>V(.73*x+.683*d,h,.683*x-.73*d);
const forward=V(-.683,0,.73);
// Base of the blade, its tip, width, arch, roll, twist, and natural slits.
// Height and orientation vary with age. Younger leaves stand more upright.
type Leaf=[Point,Point,number,number,number,number,number[]];
const crown:Leaf[]=[
 [spread(-.169,1.73,.056),spread(-.452,2.238,-.051),.218,.125,-.73,.43,[-33]],
 [spread(.11,1.75,.067),spread(.133,2.461,.123),.212,.096,.72,-.78,[]],
 [spread(.26,1.555,-.04),spread(.687,1.997,-.17),.226,.182,-.1,1.6,[-21,36]],
 [spread(-.26,1.563,.052),spread(-.834,1.846,.088),.21,.16,.4,-1.52,[15,-24,32]],
 [spread(-.024,1.462,-.172),spread(-.142,2.067,-.405),.239,.142,.86,-1.31,[-38]],
 [spread(.082,1.401,.22),spread(.249,2.053,.336),.195,.085,.79,-.96,[30]],
 [spread(.284,1.277,-.102),spread(.817,1.441,-.311),.217,.194,-.83,.27,[17,-28,36]],
 [spread(-.27,1.468,-.105),spread(-.756,1.621,-.41),.214,.136,.7,-.53,[-13,21,29,-39]],
 [spread(.13,1.152,-.213),spread(.274,1.376,-.582),.252,.143,-1.04,1.02,[14,-19,35]],
 [spread(-.179,1.07,.122),spread(-.292,1.48,.104),.152,.153,1.2,.67,[-18,22]],
 [spread(-.012,1.137,-.19),spread(-.096,1.532,-.533),.191,.14,-.12,1.45,[16,-30,37]],
 [spread(.234,.95,.007),spread(.49,1.145,.031),.178,.113,.79,-.53,[23]],
 [spread(.028,1.671,.029),spread(-.018,2.148,.10),.073,.049,-.26,1.13,[]]
];

function blade(parts:Parts,leaf:Mat,stem:Mat,def:Leaf,k:number){
 const [root,tip,width,lift,roll,twist,splits]=def;
 const random=seeded(1271+k*2119);
 const bend=root.clone().lerp(tip,.52).add(V(0,lift*2,0));
 const curve=new T.QuadraticBezierCurve3(root,bend,tip);
 const foot=V(.17*root.x+.032*(random()-.5),.364,.17*root.z+.04*(random()-.5));
 const stalk=new T.CubicBezierCurve3(foot,foot.clone().add(V(0,.37,0)),root.clone().addScaledVector(curve.getTangent(0),-.221),root);
 const shade=.63+random()*.36;
 parts.add(stem,patch(10,18,(u,t)=>{
    const a=u*tau;
    const axis=stalk.getTangent(t);
    const left=axis.clone().cross(forward).normalize();
    const n=left.clone().cross(axis);
    const w=.007+.016*(1-t)**3;
    return {p:stalk.getPoint(t).addScaledVector(left,w*sin(a)).addScaledVector(n,w*.87*cos(a)),
      shade:(.43+.44*t+.12*sin(a))*shade};
 },true));
 const base=new T.Color(k===12?0xfff6bb:k%3===1?0xd8ede3:0xfaffcf).multiplyScalar(shade);
 const tears=splits.map(s=>({side:Math.sign(s),row:Math.abs(s),start:.154+random()*.57,edge:.032*(random()-.5),gap:.32+random()*.87}));
 const nx=28,ny=50;
 const g=patch(nx,ny,(u,v,i,j)=>{
    const x=u*2-1,r=abs(x),a=PI*v;
    // A tear follows a lateral vein. It starts as a hairline fracture
    // and opens progressively toward the uneven edge of the blade.
    let shift=0;
    for(const slit of tears)if(Math.sign(x)===slit.side){
      const d=j-slit.row-.5;
      const split=Math.max(0,(r-slit.start)/(1-slit.start));
      if(abs(d)<1 && r>slit.start-.05)
        shift+=d*(split**1.55*slit.gap-.94)/ny;
    }
    const t=v+shift+.09*r**1.16*sin(a);
    const axis=curve.getTangent(t);
    const wide=axis.clone().cross(forward).normalize().applyAxisAngle(axis,roll+twist*(t-.4)+.1*sin(t*7+k));
    const n=wide.clone().cross(axis);
    const envelope=.005+.995*pow(Math.max(0,sin(a)),.54)*(1.08-.21*v)*(1-.62*T.MathUtils.smoothstep(v,.915,1));
    const edgeRipple=.018*sin(t*35+k)+.034*sin(t*14-k)+.012*sin(t*87+k);
    const lateral=x*width*.5*envelope*(1+edgeRipple*r+.051*x);
    const pleat=.003*sin((t*22+sin(8*t))*PI)*r;
    let curl=envelope*(.035*r-.058*x*x+.008*sin(35*v+2*k)*r**4+pleat)+.007*cos(v*12+k)*x*x;
    for(const slit of tears)if(Math.sign(x)===slit.side){
      const d=j-slit.row-.5;
      curl+=Math.sign(d)*slit.edge*Math.exp(-abs(d)*.62)*T.MathUtils.smoothstep(r,slit.start,1);
    }
    const p=curve.getPoint(t).addScaledVector(wide,lateral).addScaledVector(n,curl);
    const age=T.MathUtils.smoothstep(v,.87,1);
    const tone=base.clone().multiplyScalar(.64+.24*sin(a)+.11*r+.19*v);
    tone.r+=age*.22+.13*r**8;
    tone.g*=1-.14*(r**16)*sin(42*v+k);
    tone.b*=1-.28*age;
    return {p,shade:tone};
 });
 // Gaps are holes in the mesh. They break up both silhouette and shadow.
 const idx=g.index!.array;
 const keep:number[]=[];
 for(let f=0;f<idx.length;f+=3){
   const j=Math.floor(f/(nx*6));
   const x=((Math.floor(f/6)%nx+.5)/nx)*2-1;
   if(!tears.some(q=>j===q.row&&x*q.side>q.start))keep.push(idx[f],idx[f+1],idx[f+2]);
 }
 g.setIndex(keep);
 g.computeVertexNormals();
 parts.add(leaf,g);
 // Raised central vein, on the underside of the blade.
 parts.add(stem,patch(6,24,(u,v)=>{
   const a=tau*u,b=curve.getTangent(v);
   const e=b.clone().cross(forward).normalize(),n=e.clone().cross(b),r=.0054*(1-v)**1.45+.0003;
   return {p:curve.getPoint(v).addScaledVector(e,r*sin(a)).addScaledVector(n,r*(cos(a)-.55)),shade:shade+.07};
 },true));
}
export function* birdOfParadise(parts:Parts,plaster:Mat){
  parts.frame(planter);
  const vessel=finish('Thrown stoneware',0xd3c0a7,.7);
  vessel.normalMap=plaster.normalMap;vessel.normalScale.setScalar(1.18);
  parts.lathe(vessel,[[0,0],[.153,0],[.153,.009],[.166,.011],[.173,.019],[.188,.074],[.207,.24],[.211,.419],[.207,.426],[.196,.427],[.192,.423],[.19,.39],[.176,.055],[0,.055]],64);
  const loam=finish('Soil',0x352822,.94);
  parts.lathe(loam,[[0,.38],[.191,.38],[.19,.389],[.095,.392],[0,.393]],64);
  const stem=finish('Leaf stems',0x7d9545,.51);
  yield;
  const leaf=waxyLeaf();
  for(const [k,def] of crown.entries()){
    yield;
    blade(parts,leaf,stem,def,k);
  }
}
