import * as T from 'three/webgpu';
import { texture } from 'three/tsl';
import { chairs,chairFeet } from './layout.ts';
import { V,PI,tau,abs,sin,cos,rounded,seeded,finish,patch,type Parts,type Mat,type Point } from './craft.ts';

// Heathered wool in a plain weave. Each yarn is spun from pale and dark
// fibres, so the cloth has no single flat colour. Broad, faint variation in
// the nap keeps the cushions from shading like moulded plastic.
function textile(){
 const random=seeded(55193), w=512, yarns=w/4;
 const spin=()=>Float32Array.from({length:yarns*2},()=>random()-.5);
 const weight=spin(),heather=spin();
 // Slubs run a short way along one yarn, alternately in warp and weft.
 const slub=Float32Array.from({length:yarns*2*32},()=>Math.max(0,random()-.86)*5);
 const nap=(x:number,y:number)=>sin(tau*x+1.7*sin(tau*y))*.5+sin(tau*(2*y-x)+2.1*cos(tau*x))*.32+sin(tau*(3*x+2*y))*.18;
 const data=new Uint8Array(w*w*4);
 for(let j=0;j<w;j++)for(let i=0;i<w;i++){
   const row=j>>2,col=i>>2;
   const weft=(row+col)%2===0;
   const id=weft?col:yarns+row;
   const along=weft?j:i;
   const ridge=cos((weft?i:j)*PI/2-.8);
   const fibre=random()-.5;
   const light=.79+ridge*.052+weight[id]*.13+fibre*.21+nap(i/w,j/w)*.035+slub[id*32+(along>>4)]*.09;
   // Pale oat fibres are warmer than the dyed wool they are carded with.
   const oat=T.MathUtils.clamp(heather[id]*.34+fibre*.46,-.3,.34);
   const k=(j*w+i)*4;
   data[k]=T.MathUtils.clamp(255*(light+oat*.21),0,255);
   data[k+1]=T.MathUtils.clamp(255*(light+oat*.13),0,255);
   data[k+2]=T.MathUtils.clamp(255*(light+oat*.05),0,255);
   data[k+3]=255;
 }
 const t=new T.DataTexture(data,w,w);
 t.wrapS=t.wrapT=T.RepeatWrapping;
 t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;
 t.anisotropy=8;t.needsUpdate=true;
 const fabric=new T.MeshPhysicalNodeMaterial({color:0x8f9680,roughness:.96,vertexColors:true,
   map:t,bumpMap:t,bumpScale:.24,sheen:.3,sheenColor:0xcfcbb4,sheenRoughness:.68});
 fabric.name='Sage upholstery';
 fabric.shadowSide=T.DoubleSide;
 return fabric;
}
function piping(parts:Parts,m:Mat,ring:(u:number)=>Point,shade:number){
  const points=Array.from({length:88},(_,i)=>ring(i/88));
  parts.wire(m,points,.00195,136,6,shade,true);
}

// A lightly crowned cushion pulled into a welt at the top and bottom.
// The cover is under more tension where it rounds a corner.
function pads(parts:Parts,fabric:Mat,thread:Mat,phase:number){
  const course=[
    [.001,.362],[.62,.362],[.92,.363],[.96,.365],[.977,.369],
    [.985,.373],[.994,.381],[1,.403],[.999,.422],[.993,.434],
    [.984,.444],[.968,.45],[.943,.455],[.89,.46],[.78,.464],[.61,.466],
    [.48,.467],[.30,.4665],[.15,.466],[.001,.466]
  ];
  const seat=(u:number,j:number)=>{
    const [r,y]=course[j],a=u*tau;
    const x=rounded(sin(a),.54),z=rounded(cos(a),.54);
    const tension=(.0013*sin(17*a+phase+1.4*sin(3*a))+.0009*sin(29*a-2.3*phase)+.0004*sin(57*a))*(r**7);
    const worn=T.MathUtils.smoothstep(y,.44,.466)*.0065*Math.exp(-(((x*r)/.6)**2+((z*r+.18)/.52)**2)*1.9)*(1+.18*sin(5*a+phase)*r);
    return V(x*r*(.248+.009*z),y+.012*r*z*T.MathUtils.smoothstep(y,.37,.464)+tension-worn,.013+z*r*.234);
  };
  parts.add(fabric,patch(88,course.length-1,(u,v,i,j)=>{
    const p=seat(u,j);
    const soft=1-.54*Math.exp(-((p.z+.20)**2)/.014)-.24*Math.pow(abs(p.x)/.259,5);
    return {p,s:(p.x+.47*p.y)*3+phase,t:(p.z+.95*p.y)*3,
      shade:soft*(j<6?.65:j===11?.78:1)};
  },true));
  piping(parts,thread,u=>seat(u,11),.92);
  piping(parts,thread,u=>seat(u,5),.68);

  // Bent padded back. The sides roll toward the sitter and the upholstered
  // top curves down to meet the ends of the two arm rails.
  const edge=[
    [.001,.515],[.82,.516],[.94,.52],[.983,.529],[.997,.541],
    [1,.557],[1,.61],[1,.686],[1,.758],[.998,.814],
    [.993,.831],[.98,.844],[.945,.854],[.85,.86],[.63,.863],[.25,.864],[.001,.864]
  ];
  const back=(u:number,j:number)=>{
    const a=u*tau,[r,h]=edge[j];
    const x=rounded(sin(a),.57)*r,depth=rounded(cos(a),.57)*r;
    const f=(h-.515)/.349;
    const splay=.236+f*.038;
    const pinch=.0011*sin(23*a+phase+1.2*sin(4*a))+.0006*cos(16*a-phase);
    return V(x*splay,h-(.013+.041*f)*x*x+pinch*r,-.19-.077*f+.122*x*x + depth*(.035+.01*sin(f*PI))+.008*sin(PI*f));
  };
  parts.add(fabric,patch(92,edge.length-1,(u,v,i,j)=>{
    const p=back(u,j);
    return {p,shade:(.6+.4*Math.min(v*3,1))*(j===11?.77:1)*(1-.38*Math.exp(-((p.y-.61)**2+(abs(p.x)-.215)**2)/.0036)),
      s:p.x*3+phase,t:(p.y+.72*p.z)*3};
  },true));
  piping(parts,thread,u=>back(u,11),.97);
  piping(parts,thread,u=>back(u,4),.87);
}

function frame(parts:Parts,wood:Mat,pad:Mat,phase:number){
 // A taper and short fillet either end keep the legs from reading as poles.
 const leg=(base:Point,end:Point,width:number,offset:number)=>{
   const axis=end.clone().sub(base);
   const rings=[[0,.77],[.004,.79],[.005,.84],[.012,.88],[.41,1.03],[.81,1.19],[.988,1.13],[.997,.95],[1,.0001]];
   parts.add(wood,patch(18,rings.length-1,(u,v,i,j)=>{
     const [t,r]=rings[j],a=tau*u;
     const p=base.clone().addScaledVector(axis,t);
     p.x+=sin(a)*width*r;
     p.z+=cos(a)*width*r*1.23-.005*sin(PI*t);
     return {p,s:offset+u*.147,t:p.y*.56+phase,shade:(.62+.32*t)*(1-.26*Math.exp(-abs(p.y-.344)/.05))};
   },true));
 };
 for(const side of [-1,1]){
   const i=side===-1?0:2;
   const front=V(chairFeet[i][0],.006,chairFeet[i][1]);
   const rear=V(chairFeet[i+1][0],.006,chairFeet[i+1][1]);
   for(const foot of [front,rear]){
     parts.lathe(pad,[[0,0],[.012,0],[.013,.002],[.013,.006],[.011,.008],[0,.008]],18,V(foot.x,0,foot.z));
   }
   leg(front,V(side*.23,.351,.164),.017,side*.23);
   leg(rear,V(side*.224,.596,-.146),.018,side*.7);
   // Continuous steam-bent rail, oval cross section. The small extension
   // at its front stops the hand above the raked leg.
   const curve=new T.CatmullRomCurve3([
     V(side*.23,.338,.164),V(side*.253,.425,.18),V(side*.266,.55,.184),
     V(side*.268,.61,.177),V(side*.269,.63,.15),V(side*.27,.631,.075),
     V(side*.269,.624,-.022),V(side*.254,.615,-.101),V(side*.21,.607,-.127)
    ]);
   parts.add(wood,patch(20,36,(u,t)=>{
     const centre=curve.getPointAt(t);
     const tangent=curve.getTangentAt(t);
     const n=V(1,0,0).cross(tangent).normalize();
     const lateral=tangent.clone().cross(n).normalize();
     const a=tau*u;
     const grip=T.MathUtils.smoothstep(t,.36,.55);
     const p=centre.addScaledVector(lateral,rounded(sin(a),.76)*(.014+.008*grip))
       .addScaledVector(n,rounded(cos(a),.76)*(.0155-.002*grip));
     return {p,s:u*.133+side*.34,t:phase+t*.366,shade:.8+.17*sin(PI*t)};
   },true));
 }
 const rail=[
    [.001,.316],[.83,.316],[.958,.317],[.992,.32],[1,.328],[1,.35],[.992,.36],[.969,.365],[.01,.365]
 ];
 parts.add(wood,patch(60,rail.length-1,(u,v,i,j)=>{
   const [scale,h]=rail[j],a=tau*u;
   const p=V(rounded(sin(a),.56)*scale*.248,h,.015+rounded(cos(a),.56)*scale*.223);
   return {p,s:h*.93,t:u*.84+phase,shade:j>5?.25:.65};
 },true));
}
export function* waitingChairs(parts:Parts,oak:Mat){
 const fabric=textile();
 yield;
 const thread=finish('Sewn piping',0x79806a,.94);
 const glides=finish('Rubber glides',0x302922,.74);
 // The same pale oak as the desk, a shade deeper from handling. The map is
 // already warm, so keep the tint close to neutral.
 const wood=finish('Steam-bent oak',0xe6d9c8,.5);
 wood.map=oak.map;wood.normalMap=oak.normalMap;
 wood.roughnessNode=texture(oak.normalMap!).a.mul(1.08).clamp(.3,.95);
 wood.normalScale.setScalar(.95);
 for(const [index,placement] of chairs.entries()){
   parts.frame(placement);
   pads(parts,fabric,thread,.592*index);
   yield;
   frame(parts,wood,glides,.35*index);
   yield;
 }
}
