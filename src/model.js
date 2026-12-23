import * as THREE from 'three';
import { MeshoptDecoder } from 'meshoptimizer';
// uniform bersama semua material motor
export const U = {
  uB: { value: Array.from({ length: 22 }, () => new THREE.Matrix4()) }, uOff: { value: null }, uQ: { value: new THREE.Vector4() }, uEx: { value: 0 },
  uKey: { value: 0 }, uBrk: { value: 0 }, uPass: { value: 0 }, uLCD: { value: null }, uOn: { value: 1 }, uSH: { value: Array.from({ length: 9 }, () => new THREE.Vector3()) },
  // lampu: uLt = (dekat, jauh, sein kiri, sein kanan), uNt = terang studio (1 = normal). Aero: uAe = kuat warna tekanan, uCp = peta tekanan, uCm = (pose a, pose b, campur)
  uLt: { value: new THREE.Vector4() }, uNt: { value: 1 }, uFire: { value: 0 }, uBI: { value: new THREE.Matrix4() }, uAe: { value: 0 }, uCp: { value: null }, uCm: { value: new THREE.Vector4(2, 2, 0, 0) }, uYw: { value: new THREE.Matrix4() }, // uYw: buntut motor geser waktu burnout (cuma dipakai rantai, bagian lain sudah ikut uB)
};
const VPARS = /* glsl */`
#ifdef ZX_CHAIN
attribute vec4 aLink; uniform vec4 uChainOff;
#else
attribute float aPart; attribute vec2 aBone; uniform mat4 uB[22]; uniform sampler2D uOff; uniform vec4 uQ;
#endif
attribute float aW; attribute vec2 aAO; uniform float uEx; uniform mat4 uBI; varying vec3 vBo;
#ifdef ZX_CHAIN
uniform mat4 uB0,uYw;
#endif
varying vec3 vR; varying float vAO; varying float vSpin; varying vec3 vWn; varying float vWz; varying float vHl;
mat4 zxM; vec3 zxR; vec3 zxT; float zxE;
void zxInit(){
#ifdef ZX_CHAIN
  vec2 e=aLink.zw-aLink.xy; e/=max(length(e),1e-6); zxR=position; vec2 n=vec2(-e.y,e.x); vec2 q=aLink.xy+e*position.x+n*position.z;
  zxM=mat4(vec4(e.x,0.,e.y,0.),vec4(0.,1.,0.,0.),vec4(n.x,0.,n.y,0.),vec4(0.,0.,0.,1.)); zxM=uYw*zxM; zxT=(uYw*vec4(q.x,position.y,q.y,1.)).xyz+mat3(uB0)*uChainOff.xyz; zxE=length(uChainOff.xyz); vSpin=.5; vHl=0.;
#else
  zxR=position*uQ.w+uQ.xyz; int a=int(aBone.x+.5), b=int(aBone.y+.5); zxM=aW>.996?uB[a]:uB[a]*aW+uB[b]*(1.-aW); int i=int(aPart+.5); vec4 o=texelFetch(uOff,ivec2(i%64,i/64),0);
  vec3 d=vec3(o.x,o.y+o.w*(zxR.y>0.?1.:-1.),o.z); zxE=length(d); zxT=(zxM*vec4(zxR,1.)).xyz+mat3(uB[0])*d; vSpin=(a==3||a==5||a==6)?1.:0.; vHl=texelFetch(uOff,ivec2(i%64,i/64+32),0).x;
#endif
  vR=zxR; vAO=mix(aAO.x,aAO.y,max(smoothstep(.0,.3,zxE),uEx*.65)); vWz=zxT.z; vBo=(uBI*vec4(zxT,1.)).xyz;
}`;
const FPARS = /* glsl */`
varying vec3 vR; varying float vAO; varying float vSpin; varying vec3 vWn; varying float vWz; varying float vHl; uniform float uPass,uKey,uBrk,uOn,uNt,uAe,uEx,uFire; uniform vec4 uLt,uCm; uniform vec3 uSH[9]; varying vec3 vBo; uniform highp sampler3D uCp;
// cahaya lampu motor yang mantul ke part di sekitarnya (posisi lampu di koordinat badan motor)
vec3 zxL(vec3 l,vec3 n,vec3 c,float r){ vec3 d=l-vBo; float q=dot(d,d),e=sqrt(q); return c*max(0.,dot(n,d)/e*.8+.2)/(q+.0012)*(1.-smoothstep(r*.4,r,e)); }
vec3 zxSpill(vec3 n){ vec3 s=vec3(0.); const vec3 A=vec3(1.,.3,.015); float y=abs(vBo.y);
  float g=vBo.y>0.?uLt.z:uLt.w; if(g>.001) s+=zxL(vec3(.575,sign(vBo.y)*.2,.622),n,A*g*.011,.5)+zxL(vec3(-.9,sign(vBo.y)*.18,.805),n,A*g*.011,.5);
  if(uBrk>.001) s+=zxL(vec3(-.845,0.,.905),n,vec3(1.,.012,.006)*uBrk*uKey*.05,.6); if(uLt.x+uLt.y>.001) s+=zxL(vec3(.8,sign(vBo.y)*.05,.765),n,vec3(.86,.93,1.)*(uLt.x*.008+uLt.y*.012),.2);
  if(uFire>.001) s+=zxL(vec3(-.6,-.19,.385),n,vec3(1.,.4,.09)*uFire*.16,1.1);
  return s*(1.-min(1.,uEx*3.)); }
vec3 zxCp(float c){ const vec3 a=vec3(.03,.05,.6),b=vec3(.02,.27,.92),d=vec3(.02,.6,.72),g=vec3(.2,.64,.2),e=vec3(.92,.62,.04),f=vec3(.86,.05,.014); return c<-.55?mix(a,b,clamp((c+1.05)/.5,0.,1.)):c<-.28?mix(b,d,(c+.55)/.27):c<-.02?mix(d,g,(c+.28)/.26):c<.28?mix(g,e,(c+.02)/.3):mix(e,f,clamp((c-.28)/.4,0.,1.)); }
vec3 zxSH(vec3 n){ return max(.886227*uSH[0]+1.023328*(uSH[1]*n.y+uSH[2]*n.z+uSH[3]*n.x)+.858086*(uSH[4]*n.x*n.y+uSH[5]*n.y*n.z+uSH[7]*n.x*n.z)+uSH[6]*(.743125*n.z*n.z-.247708)+.429043*uSH[8]*(n.x*n.x-n.y*n.y),0.); }
float zxH(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
vec3 zxH3(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
float zxN(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(zxH(i),zxH(i+vec3(1,0,0)),f.x),mix(zxH(i+vec3(0,1,0)),zxH(i+vec3(1,1,0)),f.x),f.y),mix(mix(zxH(i+vec3(0,0,1)),zxH(i+vec3(1,0,1)),f.x),mix(zxH(i+vec3(0,1,1)),zxH(i+vec3(1,1,1)),f.x),f.y),f.z); }
vec3 zxBump(vec3 N,float h,float s){ vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition),r1=cross(dy,N),r2=cross(N,dx); float det=dot(dx,r1); vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2); vec3 o=abs(det)*N-s*g; float l=dot(o,o); return l>1e-24?o*inversesqrt(l):N; }
float zxFade(float freq){ float w=length(fwidth(vR))*freq; return 1.-smoothstep(.22,.75,w); }
float zxFacing(vec3 N){ float f=1.-pow(abs(dot(N,normalize(vViewPosition))),.76); return clamp((f-.18)/.74,0.,1.); }
`;
const patchVert = s => s
  .replace('#include <common>', '#include <common>\n' + VPARS)
  .replace('#include <beginnormal_vertex>', 'zxInit(); vec3 objectNormal=mat3(zxM)*normal; vWn=mat3(uBI)*objectNormal;')
  .replace('#include <begin_vertex>', 'vec3 transformed=zxT;');
// AO dipakai buat cahaya sekitar dan sebagian cahaya langsung. Kilau lampu udah ada di env, jadi specular langsung dimatiin.
const AOF = /* glsl */`
{ float ao=vAO, nv=saturate(dot(normal,normalize(vViewPosition)));
  reflectedLight.indirectDiffuse*=computeMultiBounceOcclusion(ao,material.diffuseContribution); reflectedLight.directDiffuse*=mix(smoothstep(.0,.55,ao),1.,.25); reflectedLight.directSpecular*=0.;
  float so=saturate(pow(nv+ao,exp2(-16.*material.roughness-1.))-1.+ao); so=mix(so,1.,.06); reflectedLight.indirectSpecular*=computeMultiBounceOcclusion(so,material.specularColorBlended);
  #ifdef USE_CLEARCOAT
  clearcoatSpecularDirect*=0.; clearcoatSpecularIndirect*=saturate(pow(nv+ao,exp2(-1.4))-1.+ao);
  #endif
}`;
const OUT = /* glsl */`
#include <opaque_fragment>
#ifdef ZX_GLASS
{ float F=.04+.96*pow(1.-saturate(abs(dot(normal,normalize(vViewPosition)))),5.); float T=uT*(1.-F);
#ifdef ZX_SIG
T*=1.-(gl_FrontFacing?.34:.5)*sgV; float sa=0.; vec3 sc=vec3(0.);
// bohlam dilihat lewat alur kaca: arah pandang dibelokin per alur, jadi bohlamnya kepecah kayak lensa asli
if(gl_FrontFacing&&uEx<.05&&uAe<.99){ vec3 o=sgP(), d=sgD(); float t=fract(sgF())-.5, f=zxFade(vR.x>0.?192.:277.); vec2 h=f>.01?sgHit(o,normalize(d+sgU()*t*.85))*f:vec2(0.); if(f<.99){ vec2 q=vec2(0.); for(int i=-3;i<4;i++) q+=sgHit(o,normalize(d+sgU()*float(i)*.13)); h+=q/7.*(1.-f); }
 sa=h.x*(1.-smoothstep(.0,.05,uEx))*(1.-uAe); float fc=h.y/max(h.x,.001); sc=mix(vec3(.16,.016,0.),vec3(1.,.3,.016),smoothstep(.15,1.,fc))*(zxSH(normal*mat3(viewMatrix))*.3183*.85)*uNt+vec3(1.,.27,.012)*(vR.y>0.?uLt.z:uLt.w)*(1.6+6.*fc*fc); }
#endif
 vec3 c=reflectedLight.indirectSpecular*uGs;
#ifdef ZX_SIG
 if(!gl_FrontFacing) c*=2.2;
#endif
 vec3 tn=mix(uTint,vec3(dot(uTint,vec3(.333))),uAe); gl_FragColor=vec4((c+tn*(1.-T))*uNt+totalEmissiveRadiance*(1.-.92*uAe),1.-T);
#ifdef ZX_SIG
 gl_FragColor.rgb+=sc*sa*T; gl_FragColor.a=1.-T*(1.-sa);
#endif
}
#elif !defined(ZX_ALPHA)
gl_FragColor.a=uPass>.5?1.:vSpin;
#endif
#ifndef ZX_GLASS
{ vec3 e=totalEmissiveRadiance, b=max(gl_FragColor.rgb-e,0.);
  if(uAe>.001){ vec3 n=normalize(vWn)*(gl_FrontFacing?1.:-1.); vec3 q=clamp((vBo+n*.026-CP0)/CP1,0.,1.); float z=clamp(q.z*CPN,.5,CPN-.5); float cp=mix(texture(uCp,vec3(q.xy,(uCm.x*CPN+z)/(5.*CPN))).r,texture(uCp,vec3(q.xy,(uCm.y*CPN+z)/(5.*CPN))).r,uCm.z)*2.6-1.6; float sh=.3+.42*max(0.,dot(n,normalize(vec3(.35,-.55,.8))))+.2*max(0.,dot(n,normalize(vec3(.5,.8,.3))));
    b=mix(b,zxCp(cp)*sh*(.35+.65*vAO)+min(dot(b,vec3(.2,.6,.2)),.6)*.25,uAe); e*=1.-uAe*.8; }
  gl_FragColor.rgb=b*uNt+e; }
#endif
if(vHl>.002){ float hf=.35+.65*pow(1.-saturate(abs(dot(normal,normalize(vViewPosition)))),1.5); gl_FragColor.rgb+=vec3(.04,.62,.015)*vHl*hf; }
if(!(dot(gl_FragColor.rgb,vec3(1.))<1e4)) gl_FragColor.rgb=vec3(.01);
`;
export const CPB = { lo: [-1.08, -.46, 0], sz: [2.16, .92, 1.36], n: [72, 31, 46] }; // kotak peta tekanan
const g3 = a => 'vec3(' + a.map(v => v.toFixed(3)).join() + ')';
function patch(mat, kind, frag = {}, uni = {}, def = {}) {
  Object.assign(mat.defines ||= {}, { CP0: g3(CPB.lo), CP1: g3(CPB.sz), CPN: CPB.n[2].toFixed(1) }, def);
  mat.onBeforeCompile = sh => {
    for (const k in U) sh.uniforms[k] = U[k]; for (const k in uni) sh.uniforms[k] = uni[k];
    sh.vertexShader = patchVert(sh.vertexShader);
    let f = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FPARS + (frag.pars || ''));
    f = f.replace('#include <color_fragment>', '#include <color_fragment>\n' + (frag.color || ''));
    f = f.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + (frag.surf || ''));
    f = f.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (frag.normal || ''));
    f = f.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#ifndef ZX_CHAIN\nif(uLt.x+uLt.y+uLt.z+uLt.w+uBrk+uFire>.001) totalEmissiveRadiance+=diffuseColor.rgb*zxSpill(normalize(vWn)*(gl_FrontFacing?1.:-1.));\n#endif\n' + (frag.emis || ''));
    f = f.replace('#include <lights_fragment_maps>', THREE.ShaderChunk.lights_fragment_maps.replace('irradiance += getIBLIrradiance( geometryNormal );', 'irradiance += zxSH( inverseTransformDirection( geometryNormal, viewMatrix ) );'));
    f = f.replace('#include <aomap_fragment>', AOF).replace('#include <opaque_fragment>', OUT);
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => 'zx-' + kind; return mat;
}
export const depthMat = (() => { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); m.onBeforeCompile = sh => { for (const k in U) sh.uniforms[k] = U[k]; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VPARS).replace('#include <begin_vertex>', 'zxInit(); vec3 transformed=zxT;'); }; m.customProgramCacheKey = () => 'zx-depth'; return m; })();
export { VPARS };
export const IND = { value: new THREE.Vector3() }; // netral, ABS, OIL

const C = (r, g, b) => new THREE.Color().setRGB(r, g === undefined ? r : g, b === undefined ? r : b, THREE.LinearSRGBColorSpace);
// nama: [r,g,b, metal, rough, bump halus]
const STD = {
  abs: [.8, .81, .8, 1, .33, 0], alloy: [.62, .63, .65, 1, .32, .25], belly: [.015, .016, .018, .1, .36, .1], blockblk: [.031, .031, .031, 0, .4, .4], bore: [.019, .019, .019, .4, .7, 0], bulb: [1, .33, .02, 0, .12, 0], calip: [.031, .031, .031, .6, .4, .3],
  cast: [.5, .505, .51, 1, .42, .8], cast_dk: [.052, .052, .052, .75, .44, .7], castblk: [.036, .0385, .043, .55, .42, .7], castgrey: [.127, .127, .127, .8, .5, .8], chrome: [.9, .9, .9, 1, .06, 0], facetlt: [.81, .81, .81, .8, .24, 0], fin: [.205, .205, .205, .9, .42, .2],
  forkblk: [.0125, .0125, .0125, .5, .24, .08], frame: [.044, .0475, .053, .6, .4, .35], gloss: [.0105, .0105, .0105, 0, .16, 0], gold: [.75, .38, .07, 1, .3, 0], grip: [.014, .014, .014, 0, .62, .5], hl_dark: [.017, .017, .017, 0, .34, 0], hl_drl: [.23, .23, .23, 0, .16, 0], hl_drl_mid: [.83, .83, .83, 0, .16, 0],
  hl_facet: [.43, .43, .43, 1, .1, 0], hl_line: [.46, .46, .46, 0, .2, 0], keygrey: [.36, .36, .36, 0, .45, 0], leverblk: [.014, .014, .014, .6, .34, .1], mesh: [.01, .01, .01, .3, .5, 0], mirror: [.92, .92, .92, 1, .02, 0], needle: [1, .09, .01, 0, .4, 0], nickel: [.6, .585, .56, 1, .22, 0], padcopper: [.33, .165, .085, .75, .46, .3],
  padlining: [.092, .092, .092, .2, .85, .8], plastic: [.012, .0126, .0134, 0, .52, .55], plastic_tail: [.012, .0126, .0134, 0, .52, .55], redano: [.42, .006, .01, 1, .26, 0], refl: [.34, .012, .012, 0, .16, 0], reservoir: [.78, .77, .72, 0, .35, 0], rubber: [.014, .014, .014, 0, .72, .35], satin: [.013, .0142, .0162, .1, .4, .2],
  satinal: [.23, .23, .23, 1, .42, .3], shieldal: [.505, .505, .505, 1, .38, .2], sight: [.022, .022, .022, 0, .08, 0], steel: [.34, .34, .355, 1, .3, .1], studblk: [.033, .033, .033, .85, .4, 0], tankunder: [.127, .127, .127, 0, .5, .2], titan: [.2, .195, .185, 1, .42, .2], tl_dark: [.1, .004, .004, 0, .16, 0], tl_deep: [.018, .004, .004, .2, .25, 0],
  tl_facet: [.3, .01, .008, .9, .2, 0], tl_frame: [.0068, .0068, .0068, 0, .22, 0], weld: [.36, .33, .29, 1, .42, .5], wheelblk: [.0115, .0115, .0115, .3, .3, .05], zinc: [.68, .69, .69, 1, .3, 0], zinc_sprk: [.66, .66, .66, 1, .34, 0],
  keyano: [.012, .66, .055, 1, .27, 0], gunmetal: [.135, .132, .128, 1, .25, .05], lensrim: [.3, .31, .32, 0, .1, 0], sigrefl: [.86, .865, .875, 1, .09, 0],
  hl_led: [.05, .05, .05, 0, .2, 0], hl_drl_hot: [.9, .92, .95, 0, .3, 0], tl_glow: [.55, .02, .01, 0, .18, 0], tl_line: [.7, .012, .008, 0, .3, 0],
};
const EMI = { hl_led: ['uKey', .88, .94, 1, 16], bulb: ['uKey', 1, .34, .02, 34], hl_drl_hot: ['uKey', .9, .95, 1, 6], tl_glow: ['uTail', 1, .03, .012, 1.4], tl_line: ['uTail', 1, .03, .01, 1.6], needle: ['uKey', 1, .09, .01, .25] };
// kaca lampu: ikut nyala sesuai lampu di belakangnya
const SIGC = 'vec3(1.,.31,.015)', SIGA = 'vec3(1.,.2,.0)', LAMP = {
  lens: `{ if(vR.x<-.9&&abs(vR.y)<.03) totalEmissiveRadiance+=vec3(1.,.94,.84)*uKey*1.5; if(vR.x>.7) totalEmissiveRadiance+=vec3(.86,.93,1.)*(uLt.x*.05+uLt.y*.08); }`,
  hl_glass: `if(vR.x>.5){ float d=1.-smoothstep(.0,.02,abs(vR.z-.776)); totalEmissiveRadiance+=vec3(.88,.94,1.)*uLt.y*(5.+22.*d); }`,
};
// sein: sumbu lensa (rata kanan, ke atas), jarak alur dan ukuran sel reflektor, posisi bohlam. x depan = lampu depan
const SG = `uniform mat4 uBI; float sgV; vec3 sgU(){ return vR.x>0.?vec3(-.8081,.589,0.):vec3(-.0787,-.9969,0.); } vec3 sgW(){ return vR.x>0.?vec3(.1892,.2596,.947):vec3(-.1741,.0137,.9846); } vec3 sgP(){ return vec3(vR.x,abs(vR.y),vR.z); } vec3 sgB(){ return vR.x>0.?vec3(.5711,.2044,.6222):vec3(-.8935,.153,.806); }
 vec3 sgE(vec3 a){ a.y*=sign(vR.y); return mat3(viewMatrix)*(a*mat3(uBI)); } float sgF(){ return dot(sgP(),sgU())/(vR.x>0.?.0052:.0036); }
 vec3 sgM(vec3 v){ v=mat3(uBI)*(v*mat3(viewMatrix)); v.y*=sign(vR.y); return v; } vec3 sgD(){ return normalize(sgM(-vViewPosition)); }
 vec2 sgHit(vec3 o,vec3 d){ float r=vR.x>0.?.0088:.0068; vec3 L=sgB()-o; float a=dot(L,d); if(a<0.) return vec2(0.); float q=dot(L,L)-a*a, k=sqrt(max(q,0.))/r; float h=1.-smoothstep(.93,1.03,k); return vec2(h,h*sqrt(max(0.,1.-k*k))); }`;
const SIG = {
  lens: { pars: SG, normal: `{ float f=zxFade(vR.x>0.?192.:277.),t=fract(sgF())-.5; sgV=pow(abs(t*2.),5.)*f; if(!gl_FrontFacing) normal=normalize(normal+sgE(sgU())*t*.62*f); }`,
    emis: `{ totalEmissiveRadiance=vec3(0.); float g=vR.y>0.?uLt.z:uLt.w; if(g>.001){ float d=distance(sgP(),sgB()),r=vR.x>0.?.021:.015; totalEmissiveRadiance+=${SIGA}*g*(gl_FrontFacing?.05:(.1+.75*exp(-d*d/(r*r)))*(1.3-1.1*sgV)); } }` },
  refl: { pars: SG, normal: `vec2 sgc; { bool F=vR.x>0.; float f=zxFade(F?95.:135.),t=fract(sgF())-.5; vec3 P=sgP(); vec2 c=vec2(dot(P,sgU()),dot(P,sgW()))/(F?vec2(.0115,.0098):vec2(.0075)); c.x+=t*.5*zxFade(F?192.:277.); sgc=fract(c)-.5; normal=normalize(normal+sgE(sgU()*sgc.x+sgW()*sgc.y)*.85*f); }`,
    emis: `{ totalEmissiveRadiance=vec3(0.); float g=vR.y>0.?uLt.z:uLt.w; vec2 h=sgHit(sgP(),reflect(sgD(),normalize(sgM(normal)))); float d=distance(sgP(),sgB()),r=vR.x>0.?.034:.024,q=exp(-d*d/(r*r)); totalEmissiveRadiance+=vec3(.42,.075,.003)*(h.y*.8+q*.06)*vAO; if(g>.001) totalEmissiveRadiance+=${SIGA}*g*(.2+1.5*q*(1.-1.8*dot(sgc,sgc))+3.2*h.y); }` },
};
const LMP = { hl_led: 'max(uLt.x,uLt.y*.8)', bulb: '(vR.y>0.?uLt.z:uLt.w)', hl_drl_hot: 'uKey', needle: 'uKey' };
const DEC = { 'river': ['river', .82, .82, .82, 0, .38], 'kblock': ['kblock', .05, .52, .025, 0, .4], 'KAWASAKI_CASE': ['KAWASAKI_CASE', .103, .103, .103, .3, .5], 'Kawasaki': ['Kawasaki', .43, .43, .43, 0, .4], 'Kawasaki.001': ['Kawasaki', .82, .82, .82, 0, .38], 'Kawasaki.002': ['Kawasaki', .02, .02, .02, 0, .6], 'NISSIN_cast': ['NISSIN', .108, .108, .108, 0, .42], 'RacingTeam': ['RacingTeam', .02, .02, .02, 0, .6], 'up': ['up', .02, .02, .02, 0, .6], 'down': ['down', .02, .02, .02, 0, .6], 'forkcap': ['forkcap', .42, .2, .03, 1, .55], 'hazard': ['hazard', .75, .03, .02, 0, .4], 'ign_r': ['ign_r', .75, .03, .02, 0, .4] };
const GLASS = { siglens: [.94, .07, .07, .073], glass: [.96, 1, 1, 1], lens: [.985, 1, 1, 1], hl_glass: [.92, 1, 1, 1], screen: [.66, .012, .0125, .013], tl_lens: [.55, .32, .006, .004], sight: [.5, .02, .02, .02] };
const K = {
  std: { pars: 'uniform float uBm;', surf: `if(uBm>.001){ roughnessFactor*=1.+.3*(zxN(vR*28.)-.5)*min(uBm*2.,1.); }`, normal: `{ float f=zxFade(230.)*uBm; if(f>.01) normal=zxBump(normal,zxN(vR*230.)*.6+zxN(vR*520.)*.4*zxFade(520.),.0005*f); }` },
  paint: { pars: 'uniform vec3 uA,uC,uG;', color: `float zf=zxFacing(normalize(vNormal)); diffuseColor.rgb=mix(uA,uC,zf); vec3 fk=zxH3(floor(vR*1500.)); float ff=zxFade(1500.); diffuseColor.rgb=mix(diffuseColor.rgb,uG,step(.93,fk.x)*ff*.55);`, normal: `normal=normalize(normal+(fk-.5)*.3*ff);` },
};
const LIV = {
  pars: 'uniform sampler2D uL; varying vec2 vUvL;',
  color: `vec3 lt=texture2D(uL,vUvL).rgb; float zf=zxFacing(normalize(vNormal)); float mx=max(lt.r,max(lt.g,lt.b)),mn=min(lt.r,min(lt.g,lt.b)),lm=dot(lt,vec3(.333));
   float gr=smoothstep(.06,.24,lt.g-max(lt.r,lt.b)), rd=smoothstep(.05,.2,lt.r-3.*max(lt.g,lt.b)), si=smoothstep(.15,.24,lm)*(1.-smoothstep(.45,.6,lm))*(1.-smoothstep(.05,.12,mx-mn)), bk=1.-smoothstep(.03,.07,mx);
   vec3 fk=zxH3(floor(vR*1500.)); float ff=zxFade(1500.); vec3 col=lt,gl=lt; float me=0.; float ro=.36;
   col=mix(col,mix(vec3(.0085,.0088,.0098),vec3(.003,.003,.0036),zf),bk); gl=mix(gl,vec3(.16,.17,.2),bk); me=mix(me,.4,bk);
   col=mix(col,mix(vec3(.4,.41,.43),vec3(.16,.165,.18),zf),si); gl=mix(gl,vec3(.95,.96,1.),si); me=mix(me,1.,si); ro-=.05*si;
   col=mix(col,mix(vec3(.105,.6,.006),vec3(.018,.235,.012),zf),gr); gl=mix(gl,vec3(.42,.95,.05),gr); me=mix(me,.62,gr);
   col=mix(col,mix(vec3(.44,.008,.006),vec3(.1,.002,.003),zf),rd); gl=mix(gl,vec3(.9,.1,.06),rd); me=mix(me,.6,rd);
   diffuseColor.rgb=mix(col,gl,step(.92,fk.x)*ff*.5);`,
  surf: 'metalnessFactor=me; roughnessFactor=ro;', normal: `normal=normalize(normal+(fk-.5)*.3*ff*max(me,.0));`,
};
const uvPatch = (mat, key) => { const o = mat.onBeforeCompile; mat.onBeforeCompile = sh => { o(sh); sh.uniforms.uUV = mat.userData.uUV; sh.vertexShader = sh.vertexShader.replace('void main() {', 'attribute vec2 aUv; uniform vec4 uUV; varying vec2 vUvL;\nvoid main() { vUvL=aUv*uUV.zw+uUV.xy;'); }; mat.customProgramCacheKey = () => 'zx-' + key; return mat; };
// lampu indikator di speedometer: < > N HI ABS OIL, posisinya di gambar 1600 x 782
const METER = `{ vec2 p=vec2(vUvL.x*1600.,(1.-vUvL.y)*782.); float a=-1.; float sg=p.x<578.?-1.:1.; vec2 q=vec2((p.x-578.)*sg-338.,abs(p.y-214.)); if(q.x>-21.&&q.x<25.&&q.y<(q.x>0.?(25.-q.x)*.95:8.5)){ a=sg<0.?uLt.z:uLt.w; mt=vec3(.05,.72,.16); diffuseColor.rgb=vec3(.02,.09,.03); } else if(p.x<205.&&p.y>190.&&p.y<470.){ if(p.y<230.) a=uInd.x; else if(p.y<310.) a=uLt.y; else if(p.y<390.) a=uInd.y; else a=uInd.z; }
 if(a>=0.){ diffuseColor.rgb*=.3; totalEmissiveRadiance+=max(mt-.022,0.)*uKey*a*7.; } else totalEmissiveRadiance+=mt*uKey*.55; }`;
export async function loadModel({ json, bin, tex, link, onProgress }) {
  await MeshoptDecoder.ready; const root = new THREE.Group(), all = [], glass = [], decals = []; const T = n => tex[n];
  U.uQ.value.set(json.c[0], json.c[1], json.c[2], json.s / 32767);
  const off = new Float32Array(64 * 64 * 4), offT = new THREE.DataTexture(off, 64, 64, THREE.RGBAFormat, THREE.FloatType); offT.needsUpdate = true; U.uOff.value = offT;
  const mk = m => {
    const n = m.m.replace(/^ZX_/, ''), P = (o, phys) => new (phys ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ side: THREE.DoubleSide, ...o });
    if (n.startsWith('Livery_')) { const mat = P({ clearcoat: 1, clearcoatRoughness: .07, roughness: .36, metalness: .6 }, 1); patch(mat, 'liv', LIV, { uL: { value: T('liv_' + n.slice(7)) } }); return uvPatch(mat, 'liv'); }
    if (n.startsWith('Decal_')) {
      const d = DEC[n.slice(6)] || [n.slice(6), .82, .82, .82, 0, .38]; const mat = P({ color: C(d[1], d[2], d[3]), metalness: d[4], roughness: d[5], transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
      patch(mat, 'dec', { pars: 'uniform sampler2D uL; varying vec2 vUvL;', color: 'diffuseColor.a=texture2D(uL,vUvL).r; if(diffuseColor.a<.02) discard;' }, { uL: { value: T('dec_' + d[0]) } }, { ZX_ALPHA: 1 }); mat.userData.kind = 'decal'; return uvPatch(mat, 'dec');
    }
    if (GLASS[n]) {
      const g = GLASS[n], mat = P({ color: C(0), roughness: .03, metalness: 0, transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
      patch(mat, 'glass', { emis: LAMP[n], ...(n === 'siglens' ? SIG.lens : 0), pars: 'uniform float uT,uGs; uniform vec3 uTint;' + (n === 'siglens' ? SG : '') }, { uT: { value: g[0] }, uGs: { value: n === 'screen' ? .4 : n === 'siglens' ? 2.3 : .8 }, uTint: { value: C(g[1] > .99 ? 0 : g[1], g[1] > .99 ? 0 : g[2], g[1] > .99 ? 0 : g[3]) } }, n === 'siglens' ? { ZX_GLASS: 1, ZX_SIG: 1 } : { ZX_GLASS: 1 }); if (LAMP[n] || n === 'siglens') mat.customProgramCacheKey = () => 'zx-glass-' + n; mat.userData.kind = 'glass'; return mat;
    }
    if (n === 'carbon') { const mat = P({ color: C(.02), roughness: .3, clearcoat: .6, clearcoatRoughness: .12 }, 1); patch(mat, 'carbon', { pars: 'uniform sampler2D uL; varying vec2 vUvL;', color: 'float cb=texture2D(uL,vUvL).r; diffuseColor.rgb=mix(vec3(.0045,.0045,.005),vec3(.042,.043,.046),cb);', normal: '{ float f=1.-smoothstep(.02,.1,length(fwidth(vUvL))); if(f>.01) normal=zxBump(normal,cb,.00009*f); }' }, { uL: { value: T('carbon') } }); return uvPatch(mat, 'carbon'); }
    if (n === 'sigrefl') { const s = STD[n]; return patch(P({ color: C(s[0], s[1], s[2]), metalness: 1, roughness: s[4] }), 'sigrefl', SIG.refl); }
    if (n === 'black') { const mat = P({ clearcoat: 1, clearcoatRoughness: .08, roughness: .34, metalness: .4 }, 1); return patch(mat, 'paint', K.paint, { uA: { value: C(.0087, .0089, .0098) }, uC: { value: C(.003, .003, .0036) }, uG: { value: C(.16, .17, .2) } }); }
    if (n === 'meterface') { const mat = P({ roughness: .35 }); patch(mat, 'meter', { pars: 'uniform sampler2D uL,uLCD; uniform vec3 uInd; varying vec2 vUvL;', color: 'vec3 mt=texture2D(uL,vUvL).rgb; vec2 lq=(vec2(vUvL.x*2160.,(1.-vUvL.y)*1056.)-vec2(1344.,228.))/vec2(744.,636.); if(lq.x>.02&&lq.x<.98&&lq.y>.025&&lq.y<.975) mt=mix(vec3(.13,.155,.14)*.55,texture2D(uLCD,vec2(lq.x,1.-lq.y)).rgb,.15+.85*uKey); diffuseColor.rgb=mt;', emis: METER }, { uL: { value: T('meter') }, uInd: IND }); return uvPatch(mat, 'meter'); }
    if (n === 'tape') { const mat = P({ color: C(.02, .42, .05), roughness: .35, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor }); patch(mat, 'tape', { pars: 'varying vec2 vUvL;', color: 'diffuseColor.a=smoothstep(.4,.44,vUvL.x); if(diffuseColor.a<.02) discard;' }); mat.userData.kind = 'tape'; return uvPatch(mat, 'tape'); }
    if (n === 'tyreF' || n === 'tyreR') {
      const F = n === 'tyreF'; return patch(P({ color: C(.0092, .0093, .01), roughness: .58 }), n, { pars: 'uniform sampler2D uL; uniform vec4 uWh;', color: `{ vec2 q=vR.xz-uWh.xy; float r=length(q)*1000., v=(r-uWh.z)/(uWh.w-uWh.z), a=atan(q.y,q.x)*.1591549*sign(vR.y), b=fract(a+1.); float u=fwidth(a)<fwidth(b)+1e-5?a:b; vec2 uv=vec2(u,v); float t=(v>0.&&v<1.)?textureGrad(uL,vec2(fract(u),v),dFdx(uv),dFdy(uv)).r:0.; float d=zxN(vR*9.)*zxN(vR*45.); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.03),smoothstep(.2,.7,d)*.35); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.055),t); }`, surf: 'roughnessFactor+=.12*(zxN(vR*60.)-.5);' }, { uL: { value: T(F ? 'tyre_F' : 'tyre_R') }, uWh: { value: F ? new THREE.Vector4(.7006, .293, 226, 245) : new THREE.Vector4(-.69, .3057, 228.5, 247.5) } });
    }
    if (n === 'discF' || n === 'discR') { const c = n === 'discF' ? [.7006, .293] : [-.69, .3057]; return patch(P({ color: C(.44), metalness: 1, roughness: .3 }), 'disc', { pars: 'uniform vec2 uWh;', color: 'float dr=length(vR.xz-uWh); float dn=zxN(vec3(dr*1800.,0.,0.))*zxFade(1800.)+.5*(1.-zxFade(1800.)); diffuseColor.rgb*=.82+.36*dn;', surf: 'roughnessFactor=.27+.12*dn;', normal: '{ float a=atan(vR.z-uWh.y,vR.x-uWh.x); normal=normalize(normal+vNormal*0.+(dn-.5)*.05*vec3(cos(a),sin(a),0.)); }' }, { uWh: { value: new THREE.Vector2(...c) } }); }
    if (n === 'exhaust') return patch(P({ metalness: 1, roughness: .24 }), 'exh', { color: 'float ez=clamp((vR.z-.22)/.4,0.,1.)*.52; vec3 ec=ez<.34?mix(vec3(.55,.53,.5),vec3(.5,.46,.38),ez/.34):mix(vec3(.5,.46,.38),vec3(.4,.31,.21),(ez-.34)/.28); diffuseColor.rgb=ec*(.9+.2*zxN(vR*40.));', surf: 'roughnessFactor=.2+.12*zxN(vR*vec3(30.,30.,90.));' });
    if (n === 'vinyl' || n === 'vinyl_strap') return patch(P({ color: n === 'vinyl' ? C(.022, .0222, .023) : C(.012), roughness: .56 }), 'vinyl', { normal: '{ float f=zxFade(620.); if(f>.01) normal=zxBump(normal,zxN(vR*620.),.0007*f); }' });
    const s = STD[n]; if (!s) { console.warn('material?', n); return P({ color: 0xff00ff }); }
    const e = EMI[n], mat = P({ color: C(s[0], s[1], s[2]), metalness: s[3], roughness: s[4] }), fr = { ...K.std };
    if (n === 'zinc_sprk') fr.color = 'float sr=length(vR.xz-vec2(-.69,.3057)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.09,.08,.07),smoothstep(.1145,.12,sr));';
    if (n === 'chrome' || n === 'mirror') return patch(mat, 'std', K.std, { uBm: { value: 0 } });
    if (n === 'bulb') { fr.color = 'float bn=abs(dot(normalize(vNormal),normalize(vViewPosition))); diffuseColor.rgb=mix(vec3(.2,.022,.0),vec3(1.,.31,.018),smoothstep(.05,.8,bn));'; mat.roughness = .06; fr.surf = (fr.surf || '') + '\nif(uEx<.001&&uAe<.5) discard;'; }
    if (e) { fr.pars += ' uniform vec3 uEm;'; fr.emis = `totalEmissiveRadiance+=uEm*${LMP[n] || 'uKey*(.3+.3*min(1.,uLt.x+uLt.y)+uBrk*8.)'};`; return patch(mat, 'emi-' + (LMP[n] ? n : 'tail'), fr, { uBm: { value: 0 }, uEm: { value: C(e[1] * e[4], e[2] * e[4], e[3] * e[4]) } }); }
    return patch(mat, n === 'zinc_sprk' ? 'sprk' : 'std', fr, { uBm: { value: s[5] } });
  };
  const dec = (r, n, st, type) => { const o = new Uint8Array(n * st); type === 'i' ? MeshoptDecoder.decodeIndexBuffer(o, n, st, bin.subarray(r[0], r[0] + r[1])) : MeshoptDecoder.decodeVertexBuffer(o, n, st, bin.subarray(r[0], r[0] + r[1])); return o.buffer; };
  let k = 0; for (const m of json.mats) {
    const g = new THREE.BufferGeometry(), P = new THREE.InterleavedBuffer(new Int16Array(dec(m.P, m.nv, 8)), 4), N = new THREE.InterleavedBuffer(m.ns === 8 ? new Int16Array(dec(m.N, m.nv, 8)) : new Int8Array(dec(m.N, m.nv, 4)), 4), A = new THREE.InterleavedBuffer(new Uint8Array(dec(m.A, m.nv, 4)), 4), I = (b, n, o, z) => new THREE.InterleavedBufferAttribute(b, n, o, z);
    g.setAttribute('position', I(P, 3, 0, false)); g.setAttribute('aPart', I(P, 1, 3, false)); g.setAttribute('normal', I(N, 3, 0, true)); g.setAttribute('aW', I(N, 1, 3, true)); g.setAttribute('aAO', I(A, 2, 0, true)); g.setAttribute('aBone', I(A, 2, 2, false));
    const ix = new Uint32Array(dec(m.I, m.ni, 4, 'i')); g.setIndex(new THREE.BufferAttribute(m.nv < 65536 ? new Uint16Array(ix) : ix, 1)); if (m.uv) g.setAttribute('aUv', new THREE.BufferAttribute(new Uint16Array(dec(m.U, m.nv, 4)), 2, true));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, .55), 3);
    const mat = mk(m); if (m.uv) mat.userData.uUV = { value: new THREE.Vector4(...m.uv) };
    const me = new THREE.Mesh(g, mat); me.name = m.m; me.frustumCulled = false; const kd = mat.userData.kind; me.customDepthMaterial = depthMat; me.castShadow = !kd; me.receiveShadow = kd !== 'glass'; me.renderOrder = kd === 'glass' ? 6 : kd ? 4 : 0; (kd === 'glass' ? glass : kd ? decals : all).push(me); root.add(me);
    if (!(++k % 12)) { onProgress && onProgress(k / json.mats.length); await new Promise(r => setTimeout(r)); }
  }
  // rantai: 110 mata, instancing
  const cu = { uChainOff: { value: new THREE.Vector4() }, uB0: { value: U.uB.value[0] }, uYw: U.uYw }, cm = patch(new THREE.MeshStandardMaterial({ metalness: 1, roughness: .38, side: THREE.DoubleSide }), 'chain', { color: 'diffuseColor.rgb=mix(vec3(.115,.098,.082),vec3(.31,.3,.285),smoothstep(.35,.8,vAO)*.8+.2*zxN(vR*300.));' }, cu, { ZX_CHAIN: 1 });
  const links = [0, 1].map(q => { const L = json.chain.links[q], g = new THREE.InstancedBufferGeometry(), N = new THREE.InterleavedBuffer(new Int8Array(dec(L.N, L.nv, 4)), 4), A = new THREE.InterleavedBuffer(new Uint8Array(dec(L.A, L.nv, 4)), 4); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(dec(L.P, L.nv, 12)), 3)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(N, 3, 0, true)); g.setAttribute('aW', new THREE.InterleavedBufferAttribute(N, 1, 3, true)); g.setAttribute('aAO', new THREE.InterleavedBufferAttribute(A, 2, 0, true)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(dec(L.I, L.ni, 4, 'i')), 1)); const at = new THREE.InstancedBufferAttribute(new Float32Array(55 * 4), 4); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aLink', at); g.instanceCount = 55; const me = new THREE.Mesh(g, cm); me.name = 'chain' + q; me.frustumCulled = false; root.add(me); all.push(me); return at; });
  const setChain = l => { for (let i = 0; i < 110; i++) { const a = links[i & 1].array, j = (i >> 1) * 4; a[j] = l[i * 4]; a[j + 1] = l[i * 4 + 1]; a[j + 2] = l[i * 4 + 2]; a[j + 3] = l[i * 4 + 3]; } links[0].needsUpdate = links[1].needsUpdate = true; };
  return { root, all, glass, decals, off, offT, chainOff: cu.uChainOff.value, setChain, parts: json.parts };
}
