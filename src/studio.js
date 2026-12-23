import * as THREE from 'three';
import { U, VPARS, depthMat } from './model.js';
import { FLOOR } from './burnout.js';
const V3 = (x, y, z) => new THREE.Vector3(x, y, z), PI = Math.PI;
// lampu studio, sama kayak di file .blend: baris matrix, watt, ukuran, warna
export const LIGHTS = {
  kick: [[[.991, .004, -.131, -.5], [-.131, .029, -.991, -3.4], [0, 1, .029, .55]], 14, 2.2, .35, [1, .97, .93]],
  fill: [[[-.8, -.132, .585, 2.4], [.6, -.176, .78, 3.2], [0, .976, .22, 1.5]], 60, 1, 2.4, [.92, .96, 1]],
  key: [[[.794, -.249, .555, 2.3], [.608, .326, -.724, -3], [0, .912, .41, 2.3]], 120, 1, 2.4, [1, .965, .92]],
  low: [[[.083, -.055, .995, 3.6], [.997, .005, -.083, -.3], [0, .999, .055, .7]], 12, 1.4, .5, [1, 1, 1]],
  rim2: [[[.447, .289, -.846, -3.4], [-.894, .145, -.423, -1.7], [0, .946, .324, 2]], 60, .8, 2.2, [.88, .94, 1]],
  riml: [[[-.567, .243, -.787, -3.2], [-.824, -.167, .541, 2.2], [0, .955, .295, 1.9]], 40, .8, 2.2, [.88, .94, 1]],
  top: [[[0, -.999, .04, .1], [1, 0, 0, 0], [0, .04, .999, 3]], 95, 3.6, .7, [1, .98, .95]],
};
export const TUNE = { light: 1, env: .7, key: 1.15, top: 1.15, sh: 1.2, floorL: .2 };
const EXT = [2.4, 1.6];
const mat4 = m => new THREE.Matrix4().set(...m[0], ...m[1], ...m[2], 0, 0, 0, 1);
const rad = l => l[1] / (PI * l[2] * l[3]) * TUNE.light;
// iradiasi di titik p dengan normal n dari satu lampu area (disampel 6x6)
function areaE(l, p, n) {
  const m = l[0], L = rad(l); let e = 0; for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
    const u = ((i + .5) / 6 - .5) * l[2], v = ((j + .5) / 6 - .5) * l[3]; let x = m[0][0] * u + m[0][1] * v + m[0][3] - p[0], y = m[1][0] * u + m[1][1] * v + m[1][3] - p[1], z = m[2][0] * u + m[2][1] * v + m[2][3] - p[2];
    const d2 = x * x + y * y + z * z, d = Math.sqrt(d2); x /= d; y /= d; z /= d; const c1 = Math.max(0, x * n[0] + y * n[1] + z * n[2]), c2 = Math.max(0, x * m[0][2] + y * m[1][2] + z * m[2][2]); e += L * c1 * c2 / d2;
  } return e * l[2] * l[3] / 36;
}
export function makeStudio(renderer, scene, tex, smoke) {
  const im = tex.env.image, cv = document.createElement('canvas'); cv.width = 128; cv.height = 64; const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(im, 0, 0, 128, 64); const px = cx.getImageData(0, 0, 128, 64).data, HS = .32;
  // ---- env buat pantulan
  const es = new THREE.Scene(), sky = new THREE.Mesh(new THREE.SphereGeometry(40, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { t: { value: tex.env }, k: { value: HS * 3 } }, vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `uniform sampler2D t; uniform float k; varying vec3 d; void main(){ vec3 e=normalize(d); float c=cos(2.1),s=sin(2.1); e=vec3(c*e.x-s*e.y,s*e.x+c*e.y,e.z); vec2 u=vec2(.5-atan(e.y,e.x)*.15915494,asin(clamp(e.z,-1.,1.))*.31830989+.5); vec3 v=textureLod(t,u,0.).rgb; gl_FragColor=vec4(v*v*k,1.); }` }));
  es.add(sky);
  for (const k in LIGHTS) { const l = LIGHTS[k], L = rad(l), c = l[4], me = new THREE.Mesh(new THREE.PlaneGeometry(l[2], l[3], 8, 8), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { c: { value: V3(c[0] * L, c[1] * L, c[2] * L) } }, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform vec3 c; varying vec2 u; void main(){ gl_FragColor=vec4(c,1.); }' })); me.matrixAutoUpdate = false; me.matrix.copy(mat4(l[0])); es.add(me); }
  const fl = new THREE.Mesh(new THREE.CircleGeometry(12, 64), new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { k: { value: TUNE.floorL } }, vertexShader: 'varying vec2 p; void main(){ p=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform float k; varying vec2 p; void main(){ float r=length(p),b=exp(-dot(p*vec2(.9,2.4),p*vec2(.9,2.4))*1.6); float v=k*(1.-.72*b)/(1.+.10*r*r); gl_FragColor=vec4(vec3(1.,.99,.97)*v+vec3(.012,.013,.014),1.); }' })); es.add(fl);
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(es, 0, .05, 100, { size: 512, position: V3(0, 0, .58) }).texture; scene.environment = env; scene.environmentIntensity = TUNE.env; pm.dispose();
  // ---- cahaya sekitar (SH): langit HDRI + lampu kecuali key dan top + pantulan lantai
  const sh = U.uSH.value, add = (x, y, z, r, g, bl, w) => { const b = [.282095, .488603 * y, .488603 * z, .488603 * x, 1.092548 * x * y, 1.092548 * y * z, .315392 * (3 * z * z - 1), 1.092548 * x * z, .546274 * (x * x - y * y)]; for (let i = 0; i < 9; i++) { const c = sh[i]; c.x += b[i] * r * w; c.y += b[i] * g * w; c.z += b[i] * bl * w; } }; sh.forEach(c => c.set(0, 0, 0));
  for (let j = 0; j < 64; j++) for (let i = 0; i < 128; i++) { const th = (j + .5) / 64 * PI, z = Math.cos(th), s = Math.sin(th), a = (.5 - (i + .5) / 128) * 2 * PI - 2.1, x = s * Math.cos(a), y = s * Math.sin(a), o = (j * 128 + i) * 4, w = s * PI / 64 * 2 * PI / 128; if (z < -.08) { const t = .58 / -z, q = 1 / (1 + .1 * t * t); add(x, y, z, TUNE.floorL * .75 * q, TUNE.floorL * .745 * q, TUNE.floorL * .73 * q, w); } else add(x, y, z, (px[o] / 255) ** 2 * 3 * HS, (px[o + 1] / 255) ** 2 * 3 * HS, (px[o + 2] / 255) ** 2 * 3 * HS, w); }
  for (const k in LIGHTS) { if (k === 'key' || k === 'top') continue; const l = LIGHTS[k], m = l[0], L = rad(l); for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { const u = ((i + .5) / 6 - .5) * l[2], v = ((j + .5) / 6 - .5) * l[3], x = m[0][0] * u + m[0][1] * v + m[0][3], y = m[1][0] * u + m[1][1] * v + m[1][3], z = m[2][0] * u + m[2][1] * v + m[2][3] - .6, r = Math.hypot(x, y, z), c = Math.max(0, (x * m[0][2] + y * m[1][2] + z * m[2][2]) / r); add(x / r, y / r, z / r, L * l[4][0], L * l[4][1], L * l[4][2], c * l[2] * l[3] / 36 / r / r); } }
  sh.forEach(c => c.multiplyScalar(TUNE.sh));
  // ---- key dan top: cahaya langsung + bayangan
  const dl = (k, map, r, up) => { const l = LIGHTS[k], m = l[0], n = V3(m[0][2], m[1][2], m[2][2]), p = V3(m[0][3], m[1][3], m[2][3] - .55).normalize(), E = areaE(l, [0, 0, .6], [p.x, p.y, p.z]) * TUNE[k], L = new THREE.DirectionalLight(new THREE.Color().setRGB(...l[4], THREE.LinearSRGBColorSpace), E); L.position.copy(p).multiplyScalar(5).add(V3(0, 0, .55)); L.target.position.set(0, 0, .55); L.castShadow = true; const s = L.shadow; s.mapSize.set(map, map); s.radius = r; s.bias = -.0008; s.normalBias = .012; const c = s.camera; c.up.copy(up); c.left = -1.5; c.right = 1.5; c.top = 1.5; c.bottom = -1.5; c.near = 2; c.far = 8; s.autoUpdate = false; s.needsUpdate = true; scene.add(L, L.target); return L; };
  const key = dl('key', 2048, 9, V3(0, 0, 1)), top = dl('top', 1024, 8, V3(1, 0, 0)), kd = key.position.clone().sub(key.target.position).normalize();
  // ---- latar
  const BD = `vec3 zxBack(vec2 u){ float r=length(u-vec2(.5,.56))*1.; vec3 a=vec3(.228,.243,.257),b=vec3(.088,.095,.102),c=vec3(.0165,.0182,.0208); return r<.38?mix(a,b,r/.38):mix(b,c,min(1.,(r-.38)/.42)); }`;
  const uRes = { value: new THREE.Vector2(1, 1) };
  const bd = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { uRes, uNt: U.uNt }, vertexShader: 'void main(){ gl_Position=vec4(position.xy,1.,1.); }', fragmentShader: BD + 'uniform vec2 uRes; uniform float uNt; void main(){ gl_FragColor=vec4(zxBack(gl_FragCoord.xy/uRes)*uNt,0.); }' })); bd.frustumCulled = false; bd.renderOrder = -20; scene.add(bd);
  // ---- peta kontak lantai: motor digepengin ke lantai, tegak lurus dan searah key
  const CW = 640, CH = 432, rt = () => new THREE.WebGLRenderTarget(CW, CH, { depthBuffer: false, type: THREE.UnsignedByteType, generateMipmaps: false }), c0 = rt(), c1 = rt(), sq = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), ss = new THREE.Scene(), oc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); sq.frustumCulled = false; ss.add(sq);
  const flat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { ...U, uS: { value: new THREE.Vector2() }, uC: { value: new THREE.Vector4() } }, vertexShader: VPARS + `uniform vec2 uS; varying float h; void main(){ zxInit(); h=max(zxT.z,0.); gl_Position=vec4((zxT.xy-uS*h)/vec2(${EXT[0].toFixed(2)},${EXT[1].toFixed(2)}),0.,1.); }`, fragmentShader: 'varying float h; uniform vec4 uC; void main(){ float a=exp(-h*11.),b=exp(-h*.55); gl_FragColor=vec4(a,b,a,b)*uC; }' });
  const blur = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: null }, d: { value: new THREE.Vector2() } }, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'uniform sampler2D t; uniform vec2 d; varying vec2 u; void main(){ vec4 s=vec4(0.); float w=0.; for(int i=-10;i<=10;i++){ float f=float(i)/10.,g=exp(-f*f*3.2); vec4 a=texture2D(t,u+d*f*.022),b=texture2D(t,u+d*f*.17),c=texture2D(t,u+d*f*.3); s+=g*vec4(a.r,b.g,a.b,c.a); w+=g; } gl_FragColor=s/w; }' });
  const contact = meshes => {
    const vis = []; scene.children.forEach(o => { if (o !== meshes) { vis.push([o, o.visible]); o.visible = false; } }); const hid = []; meshes.children.forEach(m => { if (m.renderOrder > 0 || m.name.startsWith('chain')) { hid.push([m, m.visible]); m.visible = false; } });
    const ov = scene.overrideMaterial, ac = renderer.autoClear, sa = renderer.shadowMap.needsUpdate; scene.overrideMaterial = flat; renderer.setRenderTarget(c0); renderer.setClearColor(0, 0); renderer.clear(); renderer.autoClear = false;
    flat.uniforms.uS.value.set(0, 0); flat.uniforms.uC.value.set(1, 1, 0, 0); flat.uniformsNeedUpdate = true; renderer.render(scene, oc); flat.uniforms.uS.value.set(kd.x / kd.z, kd.y / kd.z); flat.uniforms.uC.value.set(0, 0, 1, 1); flat.uniformsNeedUpdate = true; renderer.render(scene, oc);
    scene.overrideMaterial = ov; hid.forEach(([m, v]) => m.visible = v); vis.forEach(([o, v]) => o.visible = v); sq.material = blur; for (const [a, t, x, y] of [[c0, c1, 1 / EXT[0], 0], [c1, c0, 0, 1 / EXT[1]]]) { blur.uniforms.t.value = a.texture; blur.uniforms.d.value.set(x * .5, y * .5); renderer.setRenderTarget(t); renderer.render(ss, oc); } renderer.setRenderTarget(null); renderer.autoClear = ac;
  };
  // ---- iradiasi lantai (dihitung sekali)
  const G = 48, FX = 6, fd = new Float32Array(G * G * 4); for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const p = [((i + .5) / G * 2 - 1) * FX, ((j + .5) / G * 2 - 1) * FX, 0], n = [0, 0, 1], o = (j * G + i) * 4; fd[o] = areaE(LIGHTS.key, p, n) * TUNE.key; fd[o + 1] = areaE(LIGHTS.top, p, n) * TUNE.top; for (const k in LIGHTS) if (k !== 'key' && k !== 'top') fd[o + 2] += areaE(LIGHTS[k], p, n); }
  let hd = 0; for (let j = 0; j < 32; j++) for (let i = 0; i < 128; i++) { const th = (j + .5) / 64 * PI, o = (j * 128 + i) * 4; hd += ((px[o] + px[o + 1] + px[o + 2]) / 765) ** 2 * 3 * HS * Math.cos(th) * Math.sin(th) * PI / 64 * 2 * PI / 128; } for (let i = 0; i < G * G; i++) fd[i * 4 + 2] += hd;
  const ft = new THREE.DataTexture(fd, G, G, THREE.RGBAFormat, THREE.FloatType); ft.minFilter = ft.magFilter = THREE.LinearFilter; ft.needsUpdate = true;
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy()); for (const n of ['floor_d', 'floor_r', 'floor_n']) { const t = tex[n]; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; }
  const fu = { uFd: { value: tex.floor_d }, uFr: { value: tex.floor_r }, uFn: { value: tex.floor_n }, uFt: { value: ft }, uCt: { value: c0.texture }, uRA: { value: null }, uRB: { value: null }, uRes, uRf: { value: 1 }, uFl: { value: new THREE.Vector4(.68, .78, 1, 1) }, uLt: U.uLt, uNt: U.uNt, uBrk: U.uBrk, uKey: U.uKey, uFire: U.uFire, uHp: { value: Array.from({ length: 7 }, () => V3(0, 0, 0)) }, uHd: { value: [V3(1, 0, 0), V3(0, 1, 0), V3(0, 0, 1)] }, uHk: { value: 1 }, ...smoke };
  const LP = [[.815, 0, .762], [.59, .215, .622], [.59, -.215, .622], [-.91, .18, .805], [-.91, -.18, .805], [-.845, 0, .915], [-.6, -.19, .385]];
  const lamps = (B, k) => { LP.forEach((p, i) => fu.uHp.value[i].set(...p).applyMatrix4(B)); fu.uHd.value.forEach((v, i) => v.setFromMatrixColumn(B, i).normalize()); fu.uHk.value = k; };
  const fm = new THREE.MeshStandardMaterial({ roughness: .4, metalness: 0 }); fm.onBeforeCompile = s => {
    Object.assign(s.uniforms, fu); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=(modelMatrix*vec4(position,1.)).xyz;');
    let f = s.fragmentShader; f = f.slice(0, f.indexOf('void main() {')).replace('#include <common>', `#include <common>\nvarying vec3 vP; uniform sampler2D uFd,uFr,uFn,uFt,uCt,uRA,uRB; uniform vec2 uRes; uniform float uRf,uNt,uBrk,uKey,uHk,uFire; uniform vec4 uFl,uLt; uniform vec3 uHp[7],uHd[3];
${FLOOR.pars}
vec3 zxPt(vec3 L,float s,vec3 c){ vec3 d=L-vP; float q=dot(d,d)+.004,e=sqrt(q); return c*max(d.z,0.)/(q*e)*max(0.,.3-.7*s*dot(d/e,uHd[0])); }
vec3 zxBeam(){ vec3 d=vP-uHp[0]; float D=length(d); d/=D; float f=dot(d,uHd[0]); if(f<=.02) return vec3(0.); float az=atan(dot(d,uHd[1]),f),el=asin(clamp(dot(d,uHd[2]),-1.,1.)),a2=az*az;
  float lo=(exp(-a2/.2)*exp(-(el+.05)*(el+.05)/.02)*smoothstep(.015,-.035,el)*90.+exp(-a2/.32-(el+.24)*(el+.24)/.028)*30.+exp(-a2/.75)*exp(-el*el/.22)*8.),hi=exp(-a2/.07-(el+.015)*(el+.015)/.012)*240.+exp(-a2/.3-el*el/.12)*14.; float b=(uLt.x*lo+uLt.y*hi)*max(uHp[0].z-vP.z,0.)/(D*D*D); return vec3(.84,.92,1.)*b/(1.+b*.22); }
vec3 zxLamps(){ const vec3 A=vec3(1.,.3,.015); vec3 s=zxBeam(); if(uLt.z>.001) s+=zxPt(uHp[1],1.,A*uLt.z*.5)+zxPt(uHp[3],-1.,A*uLt.z*.5); if(uLt.w>.001) s+=zxPt(uHp[2],1.,A*uLt.w*.5)+zxPt(uHp[4],-1.,A*uLt.w*.5); s+=zxPt(uHp[5],-1.,vec3(1.,.012,.006)*uKey*(.06+uBrk*1.5)); if(uFire>.001){ vec3 d=uHp[6]-vP; float q=dot(d,d)+.01; s+=vec3(1.,.4,.09)*uFire*1.6*max(d.z,0.)/(q*sqrt(q)); } return s*uHk; }
${BD}`) + /* glsl */`
void main(){
  float c5=cos(.5),s5=sin(.5); vec2 uv=mat2(c5,s5,-s5,c5)*vP.xy*.42; float al=.055+(texture2D(uFd,uv).r-.05)/.7*.275; float ro=clamp(.2+(texture2D(uFr,uv).r-.25)/.7*.42,.12,.8);
  vec3 tn=texture2D(uFn,uv).xyz*2.-1.; vec2 nx=tn.xy*.55; nx=mat2(c5,-s5,s5,c5)*nx; vec3 N=normalize(vec3(nx,1.)); vec3 Vw=normalize(cameraPosition-vP);
  vec2 cu=vP.xy/vec2(${(EXT[0] * 2).toFixed(2)},${(EXT[1] * 2).toFixed(2)})+.5; vec2 ce=smoothstep(vec2(0.),vec2(.06),cu)*smoothstep(vec2(0.),vec2(.06),1.-cu); vec4 ct=texture2D(uCt,cu)*ce.x*ce.y; vec3 E=texture2D(uFt,vP.xy/${(FX * 2).toFixed(1)}+.5).rgb;
  float sk=1.-(1.-ct.b)*(1.-min(1.,ct.a*1.15)), st=1.-(1.-ct.r*.85)*(1.-min(1.,ct.g*1.05)*.86), ao=1.-(1.-ct.r*.9)*(1.-ct.g*.72);
  ${FLOOR.pre}
  vec3 col=al*vec3(1.,.995,.985)*.31830989*(E.r*(1.-sk)*vec3(1.,.965,.92)+E.g*(1.-st)*vec3(1.,.98,.95)+E.b*(1.-ao)*vec3(.93,.97,1.))*uFl.x*uNt;
  vec3 R=reflect(-Vw,N); R.z=max(R.z,.01); vec3 P=vP-vec3(0.,0.,.58); float bb=dot(P,R),cc=dot(P,P)-3.8*3.8; float t=cc<0.?-bb+sqrt(bb*bb-cc):0.; vec3 Rd=normalize(P+R*t); vec3 er=textureLod(envMap,envMapRotation*Rd,roughnessToMip(ro)).rgb*uFl.y*uNt;
  vec2 su=gl_FragCoord.xy/uRes; su.x=1.-su.x; vec2 of=nx*vec2(-.05,.05); vec4 ra=texture2D(uRA,su+of),rb=texture2D(uRB,su+of); vec4 rf=mix(rb,ra,clamp(ct.r*1.1,0.,1.)*.8); vec3 sp=mix(er,er*(1.-rf.a)+rf.rgb,uRf); ${FLOOR.post}
  float nv=clamp(dot(N,Vw),.02,1.); vec2 ab=textureLod(dfgLUT,vec2(ro,nv),0.).rg; col+=sp*(.04*ab.x+ab.y)*mix(1.,1.-.55*ct.r,.8)*uFl.z;
  float k=smoothstep(1.7,4.6,length(vP.xy)); vec3 lp=(uLt.x+uLt.y+uLt.z+uLt.w+uKey+uFire>.001)?zxLamps()*(1.-smoothstep(5.,8.6,length(vP.xy)))*(al*.35+.02):vec3(0.); gl_FragColor=vec4(mix(col,zxBack(gl_FragCoord.xy/uRes)*uNt,k)+lp*(1.-ct.r*.7),0.);
}`; s.fragmentShader = f; fm.userData.sh = s;
  };
  const floor = new THREE.Mesh(new THREE.CircleGeometry(9, 72), fm); floor.renderOrder = -10; scene.add(floor);
  // ---- pantulan motor di lantai (kamera dicermin) + dua tingkat blur
  const rO = { type: THREE.HalfFloatType, generateMipmaps: false }, ra = new THREE.WebGLRenderTarget(4, 4, { ...rO, depthBuffer: true }), rA = new THREE.WebGLRenderTarget(4, 4, { ...rO, depthBuffer: false }), rA2 = rA.clone(), rB = rA.clone(), rB2 = rA.clone(); fu.uRA.value = rA.texture; fu.uRB.value = rB.texture;
  const vc = new THREE.PerspectiveCamera(), Fx = new THREE.Matrix4().makeScale(-1, 1, 1), Mz = new THREE.Matrix4().makeScale(1, 1, -1); vc.matrixAutoUpdate = false; vc.matrixWorldAutoUpdate = false;
  const bl2 = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: null }, d: { value: new THREE.Vector2() } }, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'uniform sampler2D t; uniform vec2 d; varying vec2 u; void main(){ vec4 s=vec4(0.); float w=0.; for(int i=-8;i<=8;i++){ float f=float(i)/8.,g=exp(-f*f*2.8); s+=g*min(texture2D(t,u+d*f),vec4(6.)); w+=g; } gl_FragColor=s/w; }' });
  const pass = (src, dst, x, y) => { sq.material = bl2; bl2.uniforms.t.value = src.texture; bl2.uniforms.d.value.set(x, y); renderer.setRenderTarget(dst); renderer.render(ss, oc); };
  const reflect = cam => {
    vc.matrixWorldInverse.copy(cam.matrixWorldInverse).multiply(Mz).premultiply(Fx); vc.matrixWorld.copy(vc.matrixWorldInverse).invert(); vc.projectionMatrix.copy(cam.projectionMatrix).multiply(Fx).premultiply(Fx); vc.projectionMatrixInverse.copy(vc.projectionMatrix).invert();
    floor.visible = bd.visible = false; U.uPass.value = 1; renderer.setRenderTarget(ra); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, vc); U.uPass.value = 0; floor.visible = bd.visible = true;
    const a = ra.height / ra.width; pass(ra, rA2, .006 * a, 0); pass(rA2, rA, 0, .011); pass(rA, rB2, .03 * a, 0); pass(rB2, rB, 0, .055);
  };
  const resize = (w, h, q) => { uRes.value.set(w, h); const k = q > 1 ? .5 : .33, x = Math.max(2, w * k | 0), y = Math.max(2, h * k | 0); ra.setSize(x, y); rA.setSize(x, y); rA2.setSize(x, y); rB.setSize(x >> 1, y >> 1); rB2.setSize(x >> 1, y >> 1); };
  return { lamps, env, key, top, floor, bd, contact, reflect, resize, fu, uRes, shadows() { key.shadow.needsUpdate = top.shadow.needsUpdate = true; }, clearReflect() { for (const t of [rA, rB]) { renderer.setRenderTarget(t); renderer.setClearColor(0, 0); renderer.clear(); } renderer.setRenderTarget(null); } };
}
