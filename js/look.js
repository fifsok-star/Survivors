// Survivors - the look: detailed rock and ground, softer toon light with a rim, plants moving in the wind,
// shaded clouds, bloom + sun rays + colour grading, dust and sparks. SET.fx = 0 switches the post effects off.
'use strict';
const LOOK = { uT: { value: 0 }, uRim: { value: new THREE.Color(0xcfeaff) }, uSun: { value: new THREE.Vector3(.4, .8, -.3) }, rt: null, post: null };
const NOISE_GLSL = `
float lh3(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float ln3(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(lh3(i),lh3(i+vec3(1,0,0)),f.x),mix(lh3(i+vec3(0,1,0)),lh3(i+vec3(1,1,0)),f.x),f.y),mix(mix(lh3(i+vec3(0,0,1)),lh3(i+vec3(1,0,1)),f.x),mix(lh3(i+vec3(0,1,1)),lh3(i+vec3(1,1,1)),f.x),f.y),f.z); }
vec3 lh33(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
// chunky facets: nearest of 8 jittered cells -> random vector of the cell, distance to the edge in w
vec4 lfacet(vec3 x){ vec3 b=floor(x-.5); float d1=9.,d2=9.; vec3 id=vec3(0.); for(int i=0;i<2;i++)for(int j=0;j<2;j++)for(int k=0;k<2;k++){ vec3 c=b+vec3(float(i),float(j),float(k)); vec3 h=lh33(c+vec3(37.,11.,5.)); vec3 r=c+.5+(h-.5)*.7-x; float d=dot(r,r); if(d<d1){ d2=d1; d1=d; id=h; } else if(d<d2) d2=d; } return vec4(id,sqrt(d2)-sqrt(d1)); }`;
// ---------------------------------------------------------------- materials
function softRamp() {                            // four toon steps with soft edges instead of hard bands
  const n = 64, a = new Uint8Array(n), st = [[0, 96], [.3, 150], [.55, 206], [.8, 255]];
  for (let i = 0; i < n; i++) { const t = i / (n - 1); let v = st[0][1]; for (let k = 1; k < 4; k++) v += (st[k][1] - st[k - 1][1]) * sstep(st[k][0] - .045, st[k][0] + .045, t); a[i] = v; }
  const x = new THREE.DataTexture(a, n, 1, THREE.LuminanceFormat); x.minFilter = x.magFilter = THREE.LinearFilter; x.needsUpdate = true; return x;
}
// toon material + rim light from the sky; sway > 0 bends instanced plants in the wind
function stylize(m, sway) {
  m.onBeforeCompile = s => {
    s.uniforms.uLT = LOOK.uT; s.uniforms.uRim = LOOK.uRim;
    if (sway) {
      s.vertexShader = 'uniform float uLT;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
 { vec2 q=vec2(instanceMatrix[3].x,instanceMatrix[3].z); float a=min(max(position.y,0.)*max(position.y,0.)*${sway.toFixed(4)},${sway > .02 ? '.16' : '.34'});
   float w=sin(uLT*1.5+q.x*.21+q.y*.17)+.45*sin(uLT*3.7+q.x*.9+position.x*1.3)+.25*sin(uLT*6.1+position.z*2.);
   transformed.x+=w*a*.55; transformed.z+=cos(uLT*1.2+q.y*.3+position.y*.4)*a*.4; }
#endif`);
      if (sway < .02) {                          // bark up close: grooves along the trunk and pale scars, only on brown surfaces within a few metres
        s.vertexShader = 'varying vec3 vBP;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vBP=position;\n#include <begin_vertex>');
        s.fragmentShader = 'varying vec3 vBP;\n' + NOISE_GLSL + '\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
 { float bd=length(vViewPosition), bn=(1.-smoothstep(7.,14.,bd))*smoothstep(1.2,1.5,diffuseColor.r/max(diffuseColor.g,.001));
   if(bn>0.){ float wv=ln3(vBP*vec3(2.,1.1,2.)), g1=ln3(vec3(vBP.x*13.,vBP.y*1.3+wv*1.6,vBP.z*13.)), g2=ln3(vec3(vBP.x*31.,vBP.y*3.2,vBP.z*31.)), kn=ln3(vBP*vec3(3.,2.2,3.)+7.);
     float gr=smoothstep(.30,.52,g1); diffuseColor.rgb*=mix(1.,(.62+.5*gr)*(.86+.28*g2)*(.88+.3*wv),bn); diffuseColor.rgb+=bn*gr*smoothstep(.68,.86,kn)*vec3(.10,.075,.045); } }`);
      }
    }
    s.fragmentShader = 'uniform vec3 uRim;\n' + s.fragmentShader.replace('#include <tonemapping_fragment>', `{ float rf=1.-clamp(dot(normalize(vViewPosition),normalize(normal)),0.,1.); float rm=smoothstep(.55,1.,rf); gl_FragColor.rgb+=uRim*rm*(.10+.55*diffuseColor.rgb)*.55; }
#include <tonemapping_fragment>`);
  };
  m.customProgramCacheKey = () => 'sty' + (sway || 0); return m;
}
function terrainMaterial() {
  const m = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 0, specular: 0x000000 });
  m.extensions = { derivatives: true };
  m.onBeforeCompile = s => {
    s.vertexShader = 'varying vec3 vWP; varying vec3 vWN;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWP=position; vWN=normal;');
    s.fragmentShader = ('varying vec3 vWP; varying vec3 vWN; float tBump; vec3 tFac;\n' + NOISE_GLSL + '\n' + s.fragmentShader).replace('#include <color_fragment>', `#include <color_fragment>
 { float dist=length(vViewPosition), near=1.-smoothstep(18.,70.,dist), mid=1.-smoothstep(70.,260.,dist);
   #ifdef LITE
   near=0.; mid=min(mid,.3);
   #endif
   float steep=1.-smoothstep(.62,.8,normalize(vWN).y);
   float big=ln3(vWP*vec3(.16,.22,.16)), med=ln3(vWP*vec3(.9,1.5,.9)), fin=near>0.?ln3(vWP*4.3):.5;
   // rock: big and small chiselled facets, faint layers
   vec3 wp=vWP+(med-.5)*vec3(.5,.3,.5); vec4 F1=lfacet(wp*vec3(.34,.5,.34)), F2=mid>.35?lfacet(wp*vec3(1.05,1.5,1.05)+9.):vec4(.5,.5,.5,1.);
   float e1=1.-smoothstep(0.,.10,F1.w), e2=(1.-smoothstep(0.,.13,F2.w))*mid, lay=sin(vWP.y*1.15+big*7.)*.5+.5;
   vec3 rc=diffuseColor.rgb*(.72+.34*big)*(.86+.28*F1.x)*(1.+(F2.x-.5)*.2*mid)*(.93+.12*lay)*(1.-e1*.16)*(1.-e2*.1); rc*=1.+(fin-.5)*.22*near;
   tFac=((F1.xyz-.5)*.85+(F2.xyz-.5)*.6*mid)*steep;
   // ground: patches, blades of colour, small ripples on the sand
   float bl=near>0.?ln3(vWP*vec3(7.,1.,7.)):.5; vec3 gc=diffuseColor.rgb*(.82+.36*ln3(vWP*vec3(.35,.1,.35)))*(1.+(bl-.5)*.34*near+(med-.5)*.22);
   float sand=smoothstep(.42,.62,diffuseColor.r)*(1.-smoothstep(.25,.6,abs(diffuseColor.r-diffuseColor.g)*4.))*(1.-smoothstep(28.,44.,vWP.z)); gc*=1.+sand*near*.07*sin(vWP.z*7.+vWP.x*1.5+big*14.);
   diffuseColor.rgb=mix(gc,rc,steep);
   tBump=mix((bl-.5)*.05*near+(med-.5)*.05, (fin-.5)*.06*near, steep); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
 { vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition); vec3 fn=normalize(cross(sx,sy)); float st2=1.-smoothstep(.62,.8,normalize(vWN).y);
   if(dot(fn,normal)<0.) fn=-fn; normal=normalize(mix(normal,fn,.3*st2)+(viewMatrix*vec4(tFac,0.)).xyz*.62);
   vec2 dH=vec2(dFdx(tBump),dFdy(tBump)); vec3 R1=cross(sy,normal), R2=cross(normal,sx); float det=dot(sx,R1); vec3 gr=sign(det)*(dH.x*R1+dH.y*R2);
   vec3 bn=abs(det)*normal-gr; float bl2=length(bn); if(bl2>1e-7) normal=normalize(mix(normal,bn/bl2,.85)); }`);
  };
  m.customProgramCacheKey = () => 'terrain3'; return m;
}
const CLOUD_FS = `uniform vec3 uTop; uniform vec3 uBot; uniform vec3 uSunC; uniform vec3 uSun; varying vec3 vN; varying vec3 vP; void main(){ vec3 n=normalize(vN); float t=smoothstep(-.7,.75,n.y); vec3 c=mix(mix(uTop,uBot,.55),uTop,t); c+=uSunC*pow(max(dot(n,normalize(uSun)),0.),2.)*.16; float e=abs(dot(normalize(vP-cameraPosition),n)); gl_FragColor=vec4(c,1.); }`;
function cloudMaterial() { return new THREE.ShaderMaterial({ fog: false, uniforms: { uTop: { value: new THREE.Color(0xffffff) }, uBot: { value: new THREE.Color(0xb9cfe6) }, uSunC: { value: new THREE.Color() }, uSun: LOOK.uSun }, vertexShader: 'varying vec3 vN; varying vec3 vP; void main(){ vN=normalize(mat3(modelMatrix)*(normal/vec3(1.))); vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: CLOUD_FS }); }

// ---------------------------------------------------------------- post: bloom, sun rays, grading
function buildPost() {
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const VS = 'varying vec2 vU; void main(){ vU=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }';
  const mk = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false });
  const q = new THREE.Mesh(tri, null); q.frustumCulled = false; const sc = new THREE.Scene(); sc.add(q);
  LOOK.post = { q, sc, cam: new THREE.Camera(),
    bright: mk(`uniform sampler2D tC; uniform vec2 uPx; varying vec2 vU; void main(){ vec3 c=(texture2D(tC,vU+uPx*vec2(1.,1.)).rgb+texture2D(tC,vU+uPx*vec2(-1.,1.)).rgb+texture2D(tC,vU+uPx*vec2(1.,-1.)).rgb+texture2D(tC,vU-uPx).rgb)*.25; float l=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(c*smoothstep(.80,1.,l),1.); }`, { tC: { value: null }, uPx: { value: new THREE.Vector2() } }),
    blur: mk(`uniform sampler2D tC; uniform vec2 uD; varying vec2 vU; void main(){ vec3 c=texture2D(tC,vU).rgb*.227; c+=(texture2D(tC,vU+uD*1.385).rgb+texture2D(tC,vU-uD*1.385).rgb)*.316; c+=(texture2D(tC,vU+uD*3.231).rgb+texture2D(tC,vU-uD*3.231).rgb)*.0703; gl_FragColor=vec4(c,1.); }`, { tC: { value: null }, uD: { value: new THREE.Vector2() } }),
    rays: mk(`uniform sampler2D tC; uniform vec2 uS; varying vec2 vU; void main(){ vec2 d=(uS-vU)/22.; vec2 p=vU+d*fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.23)))*43758.5); vec3 c=vec3(0.); float w=1.; for(int i=0;i<20;i++){ p+=d; float r=1.-smoothstep(.0,.55,length((p-uS)*vec2(1.6,1.))); c+=texture2D(tC,p).rgb*w*r; w*=.94; } gl_FragColor=vec4(c/11.,1.); }`, { tC: { value: null }, uS: { value: new THREE.Vector2() } }),
    fin: mk(`uniform sampler2D tC; uniform sampler2D tB; uniform sampler2D tR; uniform float uB; uniform float uR; uniform vec3 uTint; varying vec2 vU; void main(){ vec3 c=texture2D(tC,vU).rgb; vec3 b=texture2D(tB,vU).rgb*uB, r=texture2D(tR,vU).rgb*uR*uTint; c=1.-(1.-c)*(1.-min(b,vec3(.9)))*(1.-min(r,vec3(.9)));
      float l=dot(c,vec3(.299,.587,.114)); c=mix(vec3(l),c,1.12); c=mix(c,c*c*(3.-2.*c),.22); c=mix(c*vec3(.96,1.,1.06),c*vec3(1.035,1.,.965),smoothstep(.15,.75,l));
      vec2 v=(vU-.5); c*=1.-dot(v,v)*.42; c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.; gl_FragColor=vec4(c,1.); }`, { tC: { value: null }, tB: { value: null }, tR: { value: null }, uB: { value: .5 }, uR: { value: .5 }, uTint: { value: new THREE.Color(1, 1, 1) } }) };
}
const _ls = new THREE.Vector2(), _lv = new THREE.Vector3();
function lookTargets() {
  renderer.getDrawingBufferSize(_ls); const w = Math.max(2, _ls.x | 0), h = Math.max(2, _ls.y | 0); if (LOOK.rt && LOOK.w === w && LOOK.h === h) return;
  if (LOOK.rt) [LOOK.rt, LOOK.b1, LOOK.b2, LOOK.r1].forEach(t => t.dispose());
  LOOK.w = w; LOOK.h = h; const o = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, generateMipmaps: false }, s = d => new THREE.WebGLRenderTarget(Math.max(2, w / d | 0), Math.max(2, h / d | 0), Object.assign({ depthBuffer: false }, o));
  LOOK.rt = new THREE.WebGLMultisampleRenderTarget(w, h, o); LOOK.rt.samples = 4; LOOK.rt.texture.encoding = THREE.sRGBEncoding; LOOK.b1 = s(4); LOOK.b2 = s(4); LOOK.r1 = s(4);
}
function renderLook() {
  if (!SET.fx || SET.lap > 1 || !renderer.capabilities.isWebGL2) { renderer.render(scene, camera); return; }
  if (!LOOK.post) buildPost(); lookTargets(); const P = LOOK.post, sh = renderer.shadowMap.autoUpdate;
  renderer.setRenderTarget(LOOK.rt); renderer.render(scene, camera);
  renderer.shadowMap.autoUpdate = false;
  const pass = (m, to) => { P.q.material = m; renderer.setRenderTarget(to); renderer.render(P.sc, P.cam); };
  P.bright.uniforms.tC.value = LOOK.rt.texture; P.bright.uniforms.uPx.value.set(1 / LOOK.w, 1 / LOOK.h); pass(P.bright, LOOK.b1);
  _lv.copy(LOOK.uSun.value).normalize().multiplyScalar(500).add(camera.position).project(camera); const on = _lv.z < 1 && Math.abs(_lv.x) < 1.6 && Math.abs(_lv.y) < 1.7;
  if (on) { P.rays.uniforms.tC.value = LOOK.b1.texture; P.rays.uniforms.uS.value.set(_lv.x * .5 + .5, _lv.y * .5 + .5); pass(P.rays, LOOK.r1); }
  for (let i = 0; i < 2; i++) { P.blur.uniforms.tC.value = LOOK.b1.texture; P.blur.uniforms.uD.value.set((1 + i * 1.6) * 4 / LOOK.w, 0); pass(P.blur, LOOK.b2); P.blur.uniforms.tC.value = LOOK.b2.texture; P.blur.uniforms.uD.value.set(0, (1 + i * 1.6) * 4 / LOOK.h); pass(P.blur, LOOK.b1); }
  const u = P.fin.uniforms, bz = phase === 'play' ? biomeW(ME.z, B_SNOW) : 0; u.tC.value = LOOK.rt.texture; u.tB.value = LOOK.b1.texture; u.tR.value = LOOK.r1.texture; u.uB.value = lerp(.42, .16, bz); u.uR.value = on ? .75 * (1 - Math.max(0, Math.max(Math.abs(_lv.x), Math.abs(_lv.y)) - 1) / .7) : 0; u.uTint.value.copy(sun.color);
  pass(P.fin, null); renderer.shadowMap.autoUpdate = sh;
}
function updateLook(dt) {
  LOOK.uT.value = GFX.t; LOOK.uSun.value.copy(skyMat.uniforms.uSun.value); LOOK.uRim.value.copy(skyMat.uniforms.uHor.value).multiplyScalar(.55 + sun.intensity * .3);
  const c = GFX.cloudMat; if (c) { c.uniforms.uTop.value.setHex(0xffffff).lerp(skyMat.uniforms.uHor.value, .28); c.uniforms.uBot.value.copy(skyMat.uniforms.uTop.value).lerp(skyMat.uniforms.uHor.value, .55); c.uniforms.uSunC.value.copy(sun.color); }
  updatePuffs(dt);
}

// ---------------------------------------------------------------- dust, sparks, leaves: one pool of soft points
const PF = { n: 360, i: 0, m: null, d: [] };
function buildPuffs() {
  const g = new THREE.BufferGeometry(), N = PF.n; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute('pc', new THREE.BufferAttribute(new Float32Array(N * 4), 4)); g.setAttribute('ps', new THREE.BufferAttribute(new Float32Array(N), 1));
  PF.m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uH: { value: 500 } }, vertexShader: 'attribute vec4 pc; attribute float ps; uniform float uH; varying vec4 vC; void main(){ vC=pc; vec4 p=modelViewMatrix*vec4(position,1.); gl_PointSize=pc.a<.01?0.:ps*uH/max(-p.z,.2); gl_Position=projectionMatrix*p; }', fragmentShader: 'varying vec4 vC; void main(){ float d=length(gl_PointCoord-.5); if(d>.5||vC.a<.01) discard; gl_FragColor=vec4(vC.rgb*(1.06-d*.35),vC.a*smoothstep(.5,.14,d)); }' }));
  PF.m.frustumCulled = false; PF.m.renderOrder = 5; scene.add(PF.m); PF.d = Array.from({ length: N }, () => ({ l: 0 }));
}
function dust(x, y, z, n, hex, o) {
  if (!PF.m) buildPuffs(); o = o || {}; const c = new THREE.Color(hex), sp = o.sp == null ? 1.2 : o.sp;
  for (let k = 0; k < n; k++) { const a = Math.random() * 6.28, r = Math.random(), q = PF.d[PF.i = (PF.i + 1) % PF.n]; Object.assign(q, { x: x + Math.cos(a) * r * (o.r || .2), y: y + Math.random() * .1, z: z + Math.sin(a) * r * (o.r || .2), vx: Math.cos(a) * sp * (.4 + r), vy: (o.up == null ? .9 : o.up) * (.5 + Math.random()), vz: Math.sin(a) * sp * (.4 + r), g: o.g || 0, s: (o.s || .22) * (.7 + Math.random() * .7), gr: o.gr == null ? .5 : o.gr, l: 1, k: 1 / ((o.life || .7) * (.7 + Math.random() * .6)), a: o.a || .75, c0: c.r * (.92 + Math.random() * .16), c1: c.g * (.92 + Math.random() * .16), c2: c.b * (.92 + Math.random() * .16) }); }
}
function updatePuffs(dt) {
  if (!PF.m) buildPuffs(); const g = PF.m.geometry, P = g.attributes.position.array, C = g.attributes.pc.array, S = g.attributes.ps.array; let live = 0; PF.m.material.uniforms.uH.value = renderer.domElement.height * .9;
  PF.d.forEach((q, i) => { if (q.l <= 0) { C[i * 4 + 3] = 0; return; } live++; q.l -= q.k * dt; q.vy -= q.g * dt; const d = Math.exp(-dt * 2.2); q.vx *= d; q.vz *= d; if (!q.g) q.vy *= d; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.s += q.gr * dt; P[i * 3] = q.x; P[i * 3 + 1] = q.y; P[i * 3 + 2] = q.z; C[i * 4] = q.c0; C[i * 4 + 1] = q.c1; C[i * 4 + 2] = q.c2; C[i * 4 + 3] = Math.max(0, q.a * Math.min(1, q.l * 2)); S[i] = q.s; });
  PF.m.visible = live > 0; g.attributes.position.needsUpdate = g.attributes.pc.needsUpdate = g.attributes.ps.needsUpdate = true;
}
function dustColor(x, z) { const b = biomeAt(z); return z < 40 ? 0xeadcae : b < 0 ? 0x9c8a62 : [0xa89c7c, 0x6e6a50, 0xe0a070, 0xf6fbff, 0xb4bcc6, 0x5a5052][b]; }
