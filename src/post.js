import * as THREE from 'three';
// Hasil akhir: blur putaran roda, akumulasi antar frame, bloom lampu, warna AgX (Medium High Contrast) kayak di Blender.
const VS = 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }';
const AGX = THREE.ShaderChunk.tonemapping_pars_fragment.slice(THREE.ShaderChunk.tonemapping_pars_fragment.indexOf('const mat3 LINEAR_REC2020')).split('vec3 AgXToneMapping')[0];
export function makePost(renderer) {
  const sq = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), ss = new THREE.Scene(), oc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); sq.frustumCulled = false; ss.add(sq);
  const HF = { type: THREE.HalfFloatType, generateMipmaps: false }, nd = { ...HF, depthBuffer: false }; let main, h0, h1, b = [], W = 0, H = 0, first = true;
  const M = (u, f) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: u, vertexShader: VS, fragmentShader: f });
  const spin = M({ t: { value: null }, z: { value: null }, hist: { value: null }, vp: { value: new THREE.Matrix4() }, iv: { value: new THREE.Matrix4() }, cF: { value: new THREE.Vector4() }, cR: { value: new THREE.Vector4() }, ax: { value: new THREE.Vector3() }, axF: { value: new THREE.Vector3() }, k: { value: 1 } }, `
uniform sampler2D t,z,hist; uniform mat4 vp,iv; uniform vec4 cF,cR; uniform vec3 ax,axF; uniform float k; varying vec2 u;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
void main(){ vec4 c=texture2D(t,u); vec3 col=min(c.rgb,vec3(40.)); float m=c.a;
  if(m>.02){ vec4 w=iv*vec4(vec3(u,texture2D(z,u).r)*2.-1.,1.); vec3 P=w.xyz/w.w; bool f=distance(P,cF.xyz)<distance(P,cR.xyz); vec4 C=f?cF:cR; vec3 A=f?axF:ax; vec3 d=P-C.xyz; float h=dot(d,A); vec3 r=d-A*h; float R=length(r);
    if(C.w>.004&&R<.345&&m>.75){ vec3 q=cross(A,r); vec3 s=col; float n=1.; float j=ign(gl_FragCoord.xy)-.5; for(int i=0;i<16;i++){ float a=((float(i)+.5+j)/16.-.5)*C.w; vec4 e=vp*vec4(C.xyz+A*h+r*cos(a)+q*sin(a),1.); vec2 v=e.xy/e.w*.5+.5; vec4 x=texture2D(t,v); float g=step(.75,x.a); s+=min(x.rgb,vec3(12.))*g; n+=g; } col=mix(col,s/n,m); }
    col=mix(texture2D(hist,u).rgb,col,mix(1.,k,min(1.,m*2.))); }
  gl_FragColor=vec4(col,m); }`);
  const down = M({ t: { value: null }, p: { value: new THREE.Vector2() }, th: { value: 0 } }, 'uniform sampler2D t; uniform vec2 p; uniform float th; varying vec2 u; vec3 s(vec2 o){ vec3 c=min(texture2D(t,u+o*p).rgb,vec3(30.)); if(th>0.){ float m=max(c.r,max(c.g,c.b)); c*=smoothstep(th,th*2.2,m); } return c; } void main(){ gl_FragColor=vec4((s(vec2(-1.,-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.))+s(vec2(1.,1.)))*.25,1.); }');
  const up = M({ t: { value: null }, s: { value: null }, p: { value: new THREE.Vector2() } }, 'uniform sampler2D t,s; uniform vec2 p; varying vec2 u; void main(){ vec3 c=texture2D(s,u).rgb*4.; for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++) c+=texture2D(s,u+vec2(float(i),float(j))*p).rgb*(i==0||j==0?1.5:1.); gl_FragColor=vec4(texture2D(t,u).rgb+c/15.5,1.); }');
  const out = M({ t: { value: null }, bl: { value: null }, bk: { value: .045 }, ex: { value: 1 }, dbg: { value: 0 } }, `uniform sampler2D t,bl; uniform float bk,ex,dbg; varying vec2 u; ${AGX}
vec3 agx(vec3 c){ const mat3 I=mat3(vec3(.856627153315983,.137318972929847,.11189821299995),vec3(.0951212405381588,.761241990602591,.0767994186031903),vec3(.0482516061458583,.101439036467562,.811302368396859)); const mat3 O=mat3(vec3(1.1271005818144368,-.1413297634984383,-.14132976349843826),vec3(-.11060664309660323,1.157823702216272,-.11060664309660294),vec3(-.016493938717834573,-.016493938717834257,1.2519364065950405));
  c=I*(LINEAR_SRGB_TO_LINEAR_REC2020*max(c,0.)); c=.18*pow(max(c,1e-10)/.18,vec3(1.2)); c=clamp((log2(max(c,1e-10))+12.47393)/16.499999,0.,1.); c=agxDefaultContrastApprox(c); c=O*c; c=pow(max(c,0.),vec3(2.2)); return clamp(LINEAR_REC2020_TO_LINEAR_SRGB*c,0.,1.); }
float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){ vec3 c=texture2D(t,u).rgb+texture2D(bl,u).rgb*bk; c=agx(c*ex); c=mix(c*12.92,1.055*pow(max(c,1e-6),vec3(1./2.4))-.055,step(.0031308,c)); gl_FragColor=vec4(c+(h(gl_FragCoord.xy)-.5)/255.,1.); }`);
  const go = (m, t) => { sq.material = m; renderer.setRenderTarget(t); renderer.render(ss, oc); };
  const resize = (w, h, samples) => {
    [main, h0, h1, ...b].forEach(t => t && t.dispose()); W = w; H = h; first = true; main = new THREE.WebGLRenderTarget(w, h, { ...HF, samples, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) }); h0 = new THREE.WebGLRenderTarget(w, h, nd); h1 = new THREE.WebGLRenderTarget(w, h, nd); b = []; for (let i = 0, x = w, y = h; i < 6; i++) { x = Math.max(2, x >> 1); y = Math.max(2, y >> 1); b.push(new THREE.WebGLRenderTarget(x, y, nd), new THREE.WebGLRenderTarget(x, y, nd)); }
  };
  const render = (scene, cam, s) => {
    renderer.setRenderTarget(main); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, cam);
    const q = spin.uniforms; q.t.value = main.texture; q.z.value = main.depthTexture; q.hist.value = h0.texture; q.vp.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); q.iv.value.copy(q.vp.value).invert(); q.cF.value.set(s.cF.x, s.cF.y, s.cF.z, s.aF); q.cR.value.set(s.cR.x, s.cR.y, s.cR.z, s.aR); q.ax.value.copy(s.nR); q.axF.value.copy(s.nF); q.k.value = first ? 1 : s.k; first = false;
    go(spin, h1); [h0, h1] = [h1, h0]; let im = h0; if (s.smoke && s.smoke.act) { s.smoke.pass(cam, h0.texture, main.depthTexture, h1); im = h1; } // asap ditimpa di gambar terpisah, h0 tetap bersih buat akumulasi
    let src = im; for (let i = 0; i < 6; i++) { down.uniforms.t.value = src.texture; down.uniforms.p.value.set(.5 / src.width, .5 / src.height).multiplyScalar(i ? 2 : 1); down.uniforms.th.value = i ? 0 : 1.6; go(down, b[i * 2]); src = b[i * 2]; }
    let acc = b[10]; for (let i = 4; i >= 0; i--) { up.uniforms.t.value = b[i * 2].texture; up.uniforms.s.value = acc.texture; up.uniforms.p.value.set(1 / acc.width, 1 / acc.height); go(up, b[i * 2 + 1]); acc = b[i * 2 + 1]; }
    out.uniforms.t.value = im.texture; out.uniforms.bl.value = acc.texture; go(out, null);
  };
  return { resize, render, out, get main() { return main; } };
}
