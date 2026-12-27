import * as T from 'three/webgpu';
import { phone } from './layout.ts';
import { V,PI,tau,abs,sin,cos,rounded,finish,patch,type Parts,type Mat } from './craft.ts';

// The head and mouth cups share a moulded grip, with separate bezels on the
// underside. All dimensions include the clearance above the cradle.
function handset(parts:Parts,body:Mat,dark:Mat){
 // X station, half depth, centre height, half thickness. The local y-axis
 // of the grip is flattened at the inner face near each end.
 const stations=[
   [0,.021,.141,.013],[.028,.0214,.14,.013],[.052,.0234,.137,.0135],[.067,.025,.133,.0143],
   [.073,.026,.129,.016],[.077,.027,.12,.0225],[.081,.029,.115,.026],
   [.086,.031,.114,.026],[.096,.033,.114,.024],[.104,.033,.113,.0225],
   [.112,.032,.112,.021],[.119,.029,.111,.019],[.124,.024,.111,.016],
   [.128,.016,.11,.012],[.13,.009,.11,.008],[.131,.0001,.11,.0001]
 ];
 const last=stations.length-1;
 parts.add(body,patch(36,2*last,(u,v,i,j)=>{
   const [x,halfZ,h,halfY]=stations[abs(j-last)];
   const a=tau*u,ny=rounded(cos(a),.68),nz=rounded(sin(a),.69);
   return {p:V(Math.sign(j-last)*x,h+halfY*ny,-.069+halfZ*nz),
    shade:.76+.22*ny-.19*(1-T.MathUtils.smoothstep(abs(x-.077),.002,.009))};
 },true));
 for(const side of [-1,1]){
   const centre=V(side*.103,.095,-.069);
   const gasket=new T.CylinderGeometry(.029,.029,.004,40);
   parts.add(dark,gasket.rotateZ(.12*side).translate(centre.x,centre.y,centre.z));
   const cap=new T.LatheGeometry([[0,-.009],[.024,-.009],[.028,-.007],[.03,-.005],[.03,-.003],[.028,0],[0,0]].map(q=>new T.Vector2(...q)),40);
   parts.add(body,cap.rotateZ(.12*side).translate(centre.x,centre.y-.001,centre.z),.75);
 }
}
function curlyLead(parts:Parts,rubber:Mat){
 const spine=new T.CatmullRomCurve3([
    V(-.129,.089,-.08),V(-.162,.035,-.089),V(-.172,.0075,-.058),
    V(-.175,.007,.002),V(-.153,.007,.066),V(-.12,.007,.075),
    V(-.11,.011,.039),V(-.106,.017,.025)
 ]);
 const turns=45,n=turns*12;
 const frames=spine.computeFrenetFrames(n,false);
 const wire=Array.from({length:n+1},(_,i)=>{
   const t=i/n;
   const a=tau*turns*t;
   const r=.0055*Math.min(1,i/9,(n-i)/9);
   const centre=spine.getPointAt(t);
   centre.y=Math.max(.00731,centre.y);
   return centre.addScaledVector(frames.normals[i],r*cos(a)).addScaledVector(frames.binormals[i],r*sin(a));
 });
 parts.wire(rubber,wire,.00153,n,7);
 parts.wire(rubber,[V(-.112,.102,-.069),V(-.124,.101,-.077),wire[0]],.00225,9);
 parts.wire(rubber,[wire[n],V(-.103,.018,.021),V(-.09,.018,.02)],.00225,8);
 parts.box(rubber,V(.013,.009,.009),V(-.097,.018,.02),.001);
}

export function telephone(parts:Parts,height:number){
 parts.frame(phone,height);
 const body=finish('Telephone resin',0x424341,.237);
 const dark=finish('Cradle and vents',0x151616,.57);
 const keys=finish('Ivory key caps',0xdad3c6,.36);
 const cord=finish('Curled cord',0x282826,.44);
 // Sloped upper shell on a separate rubber foot, with an open cradle behind
 // the keypad. The joint between mouldings is recessed all around the case.
 const shell=(mat:Mat,rings:number[][])=>{
   parts.add(mat,patch(60,rings.length-1,(u,v,i,j)=>{
     const [rx,rz,front,back]=rings[j];
     const a=tau*u;
     const z=rounded(cos(a),.235);
     return {p:V(rx*rounded(sin(a),.235),(front+back)*.5+z*(front-back)*.5,rz*z),shade:.6+.4*v};
   },true));
 };
 shell(dark,[[.001,.001,.0002,.0002],[.084,.096,.0002,.0002],[.091,.102,.006,.006],
 [.096,.106,.013,.013],[.096,.106,.015,.015],[.094,.104,.016,.016],[.094,.104,.019,.019],[.001,.001,.019,.019]]);
 shell(body,[[.092,.104,.017,.017],[.095,.106,.017,.017],[.096,.107,.019,.019],[.096,.107,.025,.074],
 [.095,.105,.03,.078],[.092,.102,.034,.082],[.087,.097,.035,.081],[.083,.092,.036,.08],
 [.001,.001,.0578,.0582]]);
 for(const side of [-1,1]){
   for(const z of [-.099,-.04]){
     parts.box(body,V(.023,.032,.014),V(side*.068,.085,z),.006);
   }
   parts.box(dark,V(.026,.009,.055),V(side*.077,.078,-.068),.004);
   parts.box(body,V(.025,.008,.037),V(side*.08,.082,-.066),.003);
 }
 const tilt=Math.atan(.238);
 const surface=(x:number,z:number,rise:number)=>V(x,.058-.238*z+rise,z);
 parts.box(dark,V(.093,.004,.113),surface(0,.032,.002),.002,tilt);
 for(let row=0;row<4;row++)for(let col=0;col<3;col++){
   const x=(col-1)*.026,z=.031+.024*(row-1.5);
   parts.box(keys,V(.021,.009,.0185),surface(x,z,.0062),.0027,tilt,row===3?.73:1);
 }
 // Thin grille perforations, no logo or printed characters.
 for(const side of [-1,1])for(let i=0;i<6;i++){
   parts.box(dark,V(.026,.002,.002),surface(.067*side,.027+.005*i,.0004),.0008,tilt);
 }
 for(let i=-6;i<=6;i++){
   parts.box(dark,V(.002,.018,.0015),V(i*.006,.041,-.107),.0006);
 }
 handset(parts,body,dark);
 curlyLead(parts,cord);
}
