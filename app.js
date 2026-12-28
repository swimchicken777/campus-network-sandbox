'use strict';
{
const $ = id => document.getElementById(id), T = THREE, net = SIM.build(CAMPUS), byId = new Map(net.map(b => [b.id, b]));
const q = new URLSearchParams(location.hash.slice(1)), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const st = { scene: SIM.SCENES[q.get('s')] ? q.get('s') : 'normal', t: q.has('t') ? Math.min(287, Math.max(0, +q.get('t') * 12 || 0)) : 114, play: !q.has('t') && !calm, sel: null, caps: {}, wifi: true, wire: true, names: true, fx: !q.has('lite'), tour: !calm && !q.has('t') };
const FLOOR = 3.8, gbps = v => v >= 1000 ? (v / 1000).toFixed(1) + ' Gbps' : Math.round(v) + ' Mbps', pct = u => Math.round(u * 100) + '%';

// 負載顏色：順暢灰白 → 警示黃 → 橘 → 紅
const STOPS = [[0, '#dfe4e2'], [.6, '#dde0c8'], [.8, '#fff000'], [.95, '#ff8a1c'], [1.05, '#f0290f']].map(([v, c]) => [v, new T.Color(c)]);
function heat(u, out = new T.Color()) {
  for (let i = 1; i < STOPS.length; i++) if (u <= STOPS[i][0]) { const [a, ca] = STOPS[i - 1], [b, cb] = STOPS[i]; return out.lerpColors(ca, cb, Math.max(0, (u - a) / (b - a))); }
  return out.copy(STOPS[STOPS.length - 1][1]);
}
let gl;
try { gl = new T.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'low-power' }); }
catch (e) { $('err').style.display = 'grid'; $('err').textContent = '這個瀏覽器沒辦法顯示 3D，請開啟硬體加速或換用 Chrome、Edge。'; throw e; }
gl.setPixelRatio(Math.min(devicePixelRatio, 1.5)); gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap; gl.shadowMap.autoUpdate = false; gl.info.autoReset = false; window.SANDBOX = { info: gl.info }; gl.toneMapping = T.LinearToneMapping; gl.toneMappingExposure = 1.1;
const scene = new T.Scene(), cam = new T.PerspectiveCamera(42, 1, 5, 4000), ctl = new T.OrbitControls(cam, gl.domElement);
ctl.enableDamping = true; ctl.maxPolarAngle = 1.42; ctl.minDistance = 120; ctl.maxDistance = 1300;
function home() { cam.position.set(-330, 420, 560); ctl.target.set(0, 0, 20); ctl.update(); } home();
scene.fog = new T.Fog('#0b0e0f', 620, 1750); scene.background = new T.Color();
const hemi = new T.HemisphereLight('#ffffff', '#5a5f60', 1.4), sun = new T.DirectionalLight('#fffdf2', 2.4);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -420, right: 420, top: 420, bottom: -420, near: 10, far: 1500 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = 1; scene.add(hemi, sun);

// 共用 shader 參數；patch() 在內建材質裡插入自己的發光效果
const U = { time: { value: 0 }, night: { value: 0 } };
const HASH = 'float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}';
function patch(mat, uni, body) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uTime: U.time, uNight: U.night }, uni);
    sh.vertexShader = 'varying vec3 vP;varying vec3 vNo;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position;vNo=normal;');
    const decl = Object.entries(uni).map(([k, u]) => `uniform ${typeof u.value === 'number' ? 'float' : 'vec3'} ${k};`).join('');
    sh.fragmentShader = `varying vec3 vP;varying vec3 vNo;uniform float uTime;uniform float uNight;${decl}${HASH}\n` + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + body);
  };
  mat.customProgramCacheKey = () => body; return mat;
}
const WIN = `float side=1.-step(.5,abs(vNo.y));float along=abs(vNo.x)>abs(vNo.z)?vP.z:vP.x;vec2 cell=vec2(along/3.2,vP.y/3.8),ce=floor(cell),fr=fract(cell);
float aa=clamp(1.5-max(fwidth(cell.x),fwidth(cell.y))*2.2,0.,1.);float win=side*mix(.35,step(.16,fr.x)*step(fr.x,.84)*step(.28,fr.y)*step(fr.y,.78),aa);`;
// 地面：格線＋從核心往外掃的波
const groundMat = c => patch(new T.MeshLambertMaterial({ color: c }), {}, `vec2 g=vP.xz/100.,h=vP.xz/20.;vec2 gd=abs(fract(g-.5)-.5)/fwidth(g),hd=abs(fract(h-.5)-.5)/fwidth(h);
float far=smoothstep(1300.,200.,length(vP.xz));float a=1.-min(min(gd.x,gd.y),1.),b=(1.-min(min(hd.x,hd.y),1.))*smoothstep(600.,150.,length(vP.xz));
float R=length(vP.xz),w=mod(uTime*170.,1700.),d=w-R,wave=(exp(-d*d/90.)+step(0.,d)*exp(-d/70.)*.22)*smoothstep(1100.,100.,R);
totalEmissiveRadiance+=vec3(.55,.62,.64)*(a*.16+b*.045)*far+vec3(1.,.9,.05)*wave*(.16+.9*a+.35*b);`);
// 地圖座標 (東, 北) → 3D (x, -z)
const shape = (o, holes = []) => { const s = new T.Shape(o.map(p => new T.Vector2(...p))); s.holes = holes.map(h => new T.Path(h.map(p => new T.Vector2(...p)))); return s; };
const solid = (sh, h) => new T.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2);
function merge(gs) {
  let n = 0; gs = gs.map(g => g.index ? g.toNonIndexed() : g); gs.forEach(g => n += g.attributes.position.count);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); let o = 0;
  for (const g of gs) { pos.set(g.attributes.position.array, o); nor.set(g.attributes.normal.array, o); o += g.attributes.position.array.length; g.dispose(); }
  const r = new T.BufferGeometry(); r.setAttribute('position', new T.BufferAttribute(pos, 3)); r.setAttribute('normal', new T.BufferAttribute(nor, 3)); return r;
}
const add = (g, c, y = 0) => { const m = new T.Mesh(g, new T.MeshLambertMaterial({ color: c })); m.position.y = y; m.receiveShadow = true; scene.add(m); return m; };
const plate = (g, m, y) => { const o = add(g, '#fff', y); o.material.dispose(); o.material = m; };
plate(new T.PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2), groundMat('#1c2122'), -.6); plate(new T.ShapeGeometry(shape(CAMPUS.campus)).rotateX(-Math.PI / 2), groundMat('#31383a'), .1);
{ // 校區外框
  const P = CAMPUS.campus.map(p => new T.Vector3(p[0], 3, -p[1])); for (let i = 1; i < P.length; i++) { const l = P[i].distanceTo(P[i - 1]), m = new T.Mesh(new T.BoxGeometry(1.6, 2.5, l + 1.4), new T.MeshBasicMaterial({ color: new T.Color('#fff000').multiplyScalar(1.5) })); m.position.lerpVectors(P[i], P[i - 1], .5); m.lookAt(P[i]); scene.add(m); }
}
{ // 道路
  const v = [];
  for (const r of CAMPUS.roads) for (let i = 1; i < r.p.length; i++) { const [a, b] = [r.p[i - 1], r.p[i]], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l * r.w / 2, ny = dx / l * r.w / 2;
    const P = [[a[0] + nx, a[1] + ny], [a[0] - nx, a[1] - ny], [b[0] - nx, b[1] - ny], [b[0] + nx, b[1] + ny]]; for (const k of [0, 1, 2, 0, 2, 3]) v.push(P[k][0], 0, -P[k][1]); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(v.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); add(g, '#2b3234', .5);
}
const city = add(merge(CAMPUS.around.map(a => solid(shape(a.p), a.h))), '#fff'); city.castShadow = true;
city.material = patch(new T.MeshLambertMaterial({ color: '#2a3032' }), {}, WIN + `float on=step(1.-.16*uNight-.03,hash(ce+floor(vNo.xz*7.)));totalEmissiveRadiance+=vec3(1.,.86,.62)*win*on*(.12+.5*uNight);diffuseColor.rgb*=mix(.45,1.25,smoothstep(0.,45.,vP.y));`);
{ const v = []; city.geometry.computeBoundingSphere(); for (const a of CAMPUS.around) a.p.forEach((p, i) => { const n = a.p[(i + 1) % a.p.length]; v.push(p[0], a.h, -p[1], n[0], a.h, -n[1]); }); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); scene.add(new T.LineSegments(g, new T.LineBasicMaterial({ color: '#8fa0a3', transparent: true, opacity: .28 }))); }

// 無線：屋頂上的掃描圈
{ // 屋頂設備：水塔、空調、管線（裝飾，位置不是真的）
  const inside = (x, y, P) => { let k = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) k = !k; } return k; };
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, box = [], tank = [], pipe = [];
  const roof = (o, holes, h, step, dense) => { const X = o.map(p => p[0]), Y = o.map(p => p[1]);
    for (let x = Math.min(...X) + 4; x < Math.max(...X); x += step) for (let y = Math.min(...Y) + 4; y < Math.max(...Y); y += step) { if (rnd() > dense) continue; const px = x + rnd() * 3, py = y + rnd() * 3;
      if (![[4, 0], [-4, 0], [0, 4], [0, -4]].every(d => inside(px + d[0], py + d[1], o) && !holes.some(q => inside(px + d[0], py + d[1], q)))) continue;
      const k = rnd(); if (k < .3) tank.push([px, h, -py, 1.3, 3.2, 1.3]); else if (k < .85) box.push([px, h, -py, 2.4 + rnd() * 3, 1.4 + rnd() * 1.8, 2 + rnd() * 2]); else pipe.push([px, h, -py, .5, .8, 6]); } };
  for (const c of CAMPUS.buildings) if (byId.has(c.id)) roof(c.outer, c.holes, c.levels * FLOOR, 9, .4);
  for (const a of CAMPUS.around) roof(a.p, [], a.h, 11, .35);
  const M = new T.Matrix4(), Q = new T.Quaternion(), put = (list, g, color) => { const m = new T.InstancedMesh(g.translate(0, .5, 0), new T.MeshLambertMaterial({ color }), list.length); list.forEach((v, i) => m.setMatrixAt(i, M.compose(new T.Vector3(v[0], v[1], v[2]), Q, new T.Vector3(v[3], v[4], v[5])))); m.castShadow = m.receiveShadow = true; scene.add(m); };
  put(box, new T.BoxGeometry(1, 1, 1), '#59646a'); put(pipe, new T.BoxGeometry(1, 1, 1), '#7d888c'); put(tank, new T.CylinderGeometry(1, 1, 1, 10), '#a9b3b6');
}
const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.strokeStyle = '#fff'; x.fillStyle = '#ffffff30'; x.beginPath(); x.arc(128, 128, 122, 0, 7); x.fill(); for (const [r, w] of [[122, 7], [88, 3], [54, 3]]) { x.lineWidth = w; x.beginPath(); x.arc(128, 128, r, 0, 7); x.stroke(); } x.lineWidth = 14; for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(128, 128, 108, i * Math.PI / 2 - .2, i * Math.PI / 2 + .2); x.stroke(); } return new T.CanvasTexture(c); })(), disc = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const B = [], picks = [], zonePos = [0, 1, 2].map(() => new T.Vector3()), core = new T.Vector3(0, 105, 0), out = new T.Vector3(330, 190, -330);
for (const z of [0, 1, 2]) { const m = net.filter(b => b.zone === z).map(b => CAMPUS.buildings.find(c => c.id === b.id).c); zonePos[z].set(m.reduce((s, c) => s + c[0], 0) / m.length, 78, -m.reduce((s, c) => s + c[1], 0) / m.length); }
for (const c of CAMPUS.buildings) {
  const h = c.levels * FLOOR, uni = { uH: { value: h }, uFill: { value: 0 }, uLoad: { value: 0 }, uSel: { value: 0 }, uCol: { value: new T.Color('#dfe4e2') } }, m = new T.Mesh(solid(shape(c.outer, c.holes), h), !byId.has(c.id) ? new T.MeshLambertMaterial({ color: '#4a5254' }) : patch(new T.MeshLambertMaterial({ color: '#3d4649' }), uni, WIN + `
    float top=uFill*uH,lit=step(vP.y,top),hot=smoothstep(.62,1.,uLoad),jam=step(.975,uLoad),beat=1.+jam*.35*sin(uTime*4.);
    float line=side*exp(-abs(vP.y-top)*1.3),rim=pow(max(.0001,1.-abs(dot(normalize(vViewPosition),normalize(vNormal)))),2.5);
    float roof=(1.-side)*(.06+.3*hot),stripe=(1.-side)*hot*.3*step(.5,fract((vP.x+vP.z)/14.-uTime*.25*jam));
    totalEmissiveRadiance+=uCol*beat*(win*lit*(.3+.7*hash(ce+uH))*(.7+.35*hot)+line*1.3+roof+stripe+side*lit*.1)+vec3(1.,.94,0.)*uSel*rim*.45;`)); m.castShadow = m.receiveShadow = true; scene.add(m);
  if (!byId.has(c.id)) continue;
  const edge = new T.LineSegments(new T.EdgesGeometry(m.geometry, 30), new T.LineBasicMaterial()); m.add(edge);
  // 塞車光牆：只有「不順」的大樓才會升起
  const wall = new T.Mesh(solid(shape(c.outer), 1), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { uTime: U.time, uCol: uni.uCol, uA: { value: 0 } },
    vertexShader: 'varying vec3 vP;varying float vS;void main(){vP=position;vS=1.-step(.5,abs(normal.y));gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform float uTime;uniform vec3 uCol;uniform float uA;varying vec3 vP;varying float vS;void main(){if(vS<.5)discard;float k=1.-vP.y;float s=.55+.45*step(.5,fract(vP.y*9.-uTime*.7));gl_FragColor=vec4(uCol,k*k*s*uA*.5);}' })); wall.position.y = h; wall.scale.y = .01; scene.add(wall);
  const glow = new T.Mesh(disc, new T.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending })); glow.position.set(c.c[0], h + 5, -c.c[1]); scene.add(glow);
  const el = document.createElement('span'); el.textContent = c.name.replace('逢甲大學', ''); $('labels').append(el);
  m.userData.id = c.id; picks.push(m); B.push({ id: c.id, uni, edge, wall, mesh: m, glow, el, top: new T.Vector3(c.c[0], h, -c.c[1]), color: new T.Color('#dfe4e2'), want: new T.Color() });
}
// 有線：弧線 + 流動的光點
const wires = new T.Group(); scene.add(wires); const links = [], PER = 7;
function link(a, b, lift, r, get) {
  const mid = a.clone().lerp(b, .5); mid.y += lift; const curve = new T.QuadraticBezierCurve3(a, mid, b);
  const m = new T.Mesh(new T.TubeGeometry(curve, 20, r, 6), new T.MeshBasicMaterial({ transparent: true, opacity: .55, blending: T.AdditiveBlending, depthWrite: false })); wires.add(m); links.push({ m, curve, get, u: 0, off: Math.random(), color: m.material.color });
}
B.forEach((b, i) => { const z = byId.get(b.id).zone; link(b.top, zonePos[z], -9, .8, s => s.rows[i].uLink); });
zonePos.forEach((p, z) => link(p, core, -14, 1.8, s => s.zones[z].u)); link(core, out, -30, 3.2, s => s.ext.u);
// 電塔：桅杆、橫臂、黃色塔頂
for (const [p, r] of [...zonePos.map(p => [p, 1]), [core, 1.6]]) {
  const part = (g, c, y, x = 0, z = 0) => { const m = new T.Mesh(g, new T.MeshLambertMaterial({ color: c })); m.position.set(p.x + x, y, p.z + z); m.castShadow = true; wires.add(m); };
  part(new T.CylinderGeometry(1.4 * r, 4 * r, p.y, 4), '#24292a', p.y / 2); part(new T.CylinderGeometry(9 * r, 9 * r, 3 * r, 6), '#fff000', p.y); part(new T.CylinderGeometry(5 * r, 6 * r, 5 * r, 6), '#e9ebe9', p.y + 4 * r); part(new T.CylinderGeometry(.6 * r, .6 * r, 16 * r, 4), '#24292a', p.y + 13 * r);
  part(new T.CylinderGeometry(11 * r, 13 * r, 4, 6), '#596264', 2);
}
// 核心：旋轉光環與光柱；空中微塵
const halos = [26, 34, 44].map((R, i) => { const m = new T.Mesh(new T.TorusGeometry(R, .7, 4, 64, Math.PI * (1.7 - i * .35)), new T.MeshBasicMaterial({ color: new T.Color('#fff000').multiplyScalar(1.6 - i * .4) })); m.position.copy(core); m.rotation.x = Math.PI / 2; wires.add(m); return m; });
const dust = (() => { const v = []; for (let i = 0; i < 500; i++) v.push((Math.random() - .5) * 1100, 20 + Math.random() * 280, (Math.random() - .5) * 1100); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); const p = new T.Points(g, new T.PointsMaterial({ color: '#dfe8e6', size: 1.6, transparent: true, opacity: .5, depthWrite: false })); scene.add(p); return p; })();
const dots = new T.InstancedMesh(new T.BoxGeometry(1.7, 1.7, 1.7), new T.MeshBasicMaterial({ color: '#fff' }), links.length * PER); dots.frustumCulled = false; wires.add(dots);
const tag = (t, p) => { const el = document.createElement('span'); el.textContent = t; $('labels').append(el); return { el, top: p, fixed: true }; };
const tags = [tag('核心（虛構位置）', core), tag('往對外網路', core.clone().lerp(out, .62).setY(210))];

let now, dayBase, dayNow;
function recalc() { dayBase = SIM.day(net, st.scene, {}); dayNow = Object.keys(st.caps).length ? SIM.day(net, st.scene, st.caps) : dayBase; chart(); score(); tick(true); }
function score() {
  $('hours').textContent = dayNow.hours.toLocaleString(); const d = dayNow.hours - dayBase.hours, n = Object.keys(st.caps).length;
  $('cmp').textContent = !n ? '還沒限速' : d === 0 ? '跟沒限速一樣' : `比沒限速${d < 0 ? '少' : '多'} ${Math.abs(d).toLocaleString()}`;
}
function chart() {
  const c = $('chart'), w = c.clientWidth, h = c.clientHeight, r = Math.min(devicePixelRatio, 2); c.width = w * r; c.height = h * r; const x = c.getContext('2d'); x.scale(r, r);
  const Y = u => h - 2 - Math.min(1.3, u) / 1.3 * (h - 4), bw = w / SIM.N;
  dayNow.ext.forEach((u, i) => { x.fillStyle = '#' + heat(u).getHexString(); x.fillRect(i * bw, Y(u), bw + .5, h - Y(u)); });
  x.strokeStyle = '#ffffffaa'; x.setLineDash([4, 4]); x.beginPath(); x.moveTo(0, Y(1)); x.lineTo(w, Y(1)); x.stroke(); x.fillStyle = '#fff'; x.font = '13px "Microsoft JhengHei", sans-serif'; x.fillText('對外線路滿載', 4, Y(1) - 3 < 12 ? Y(1) + 14 : Y(1) - 3);
}
let last = -1;
function tick(force) {
  const i = Math.floor(st.t) % SIM.N; if (i === last && !force) return; last = i; now = SIM.at(net, i, st.scene, st.caps);
  const min = i * SIM.STEP, h = min / 60; $('clock').textContent = String(Math.floor(h)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0'); $('scrub').value = i;
  now.rows.forEach((r, k) => { const b = B[k]; b.row = r; heat(r.neck[1], b.want); b.el.className = (r.bad ? 'bad' : '') + (b.id === st.sel ? ' sel' : ''); });
  links.forEach(l => { l.u = l.get(now); heat(l.u, l.color); l.dot = l.color.clone().multiplyScalar(1.35); }); links.forEach((l, i) => { for (let j = 0; j < PER; j++) dots.setColorAt(i * PER + j, l.dot); }); dots.instanceColor.needsUpdate = true;
  // 日夜
  const day = Math.max(0, Math.sin((h - 6) / 12 * Math.PI)), k = Math.min(1, day * 2.2), a = (h - 6) / 12 * Math.PI;
  U.night.value = 1 - k; scene.background.set('#07090a').lerp(new T.Color('#39454a'), k); scene.fog.color.copy(scene.background); hemi.intensity = .7 + k * .9; sun.intensity = .5 + 2.3 * k;
  if (h > 6 && h < 18) sun.position.set(Math.cos(a) * 550, 160 + 300 * day, 330); else sun.position.set(-300, 500, 330); gl.shadowMap.needsUpdate = true;
  panel();
}
const bar = (n, u, t) => `<div class="bar"><div><span>${n}</span><span>${t}</span></div><i><b style="width:${Math.min(100, u * 100)}%;background:#${heat(u).getHexString()}"></b></i></div>`;
let shell = '';
function panel() {
  const s = $('side'), key = st.sel || 'all', r = st.sel && now.rows.find(r => r.b.id === st.sel);
  if (shell !== key) { shell = key;
    s.innerHTML = r ? `<h2></h2><div id="info"></div><label for="cap">這棟的限速：<b id="capv"></b></label><input type="range" id="cap" min="5" max="100" step="5">${r.b.id === 'w260864150' ? '<div class="row"><a class="go" href="building.html">進入大樓內部</a></div>' : ''}<div class="row"><button id="uncap">取消限速</button><button id="back">看全校</button></div>` : `<h2>全校</h2><div id="info"></div><div class="row"><button id="clear">清除全部限速</button></div>`;
    if (r) { s.querySelector('h2').textContent = r.b.name; $('cap').value = (st.caps[r.b.id] ?? 1) * 100; $('cap').oninput = e => { const v = e.target.value / 100; if (v >= 1) delete st.caps[r.b.id]; else st.caps[r.b.id] = v; recalc(); }; $('uncap').onclick = () => { delete st.caps[r.b.id]; $('cap').value = 100; recalc(); }; $('back').onclick = () => pick(null); }
    else $('clear').onclick = () => { st.caps = {}; recalc(); };
  }
  if (r) {
    const z = now.zones[r.b.zone]; $('capv').textContent = st.caps[r.b.id] ? gbps(r.limit) : '不限';
    $('info').innerHTML = `<p class="m">現在 ${r.people.toLocaleString()} 人，拿到需要流量的 ${pct(r.sat)}，延遲約 ${Math.round(r.ms)} ms</p>` + bar('無線 AP', r.uWifi, pct(r.uWifi)) + bar('大樓線路', r.uLink, pct(r.uLink)) + bar('區域線路', z.u, pct(z.u)) + bar('對外線路', now.ext.u, pct(now.ext.u)) + `<p class="say">${r.bad ? `<b>不順，卡在${r.neck[0]}。</b>${r.neck[0] === '無線 AP' ? '限速救不了，要多裝 AP 或分散人群。' : r.neck[0] === '你設的限速' ? '這棟在犧牲自己，讓別人順。' : ''}` : '目前順暢。'}</p>`;
  } else {
    const top = [...now.rows].sort((a, b) => b.out - a.out).slice(0, 4);
    $('info').innerHTML = `<p class="m">在校 ${now.people.toLocaleString()} 人，其中 ${now.bad.toLocaleString()} 人網路不順</p>` + bar('對外線路', now.ext.u, pct(now.ext.u)) + `<p class="say">用最多流量的大樓：</p>` + top.map(r => bar(r.b.name, r.out / SIM.EXT, gbps(r.out))).join('') + `<p class="say m">點一棟大樓，可以看它卡在哪裡，也能幫它限速。</p>`;
  }
}
function pick(id) { st.sel = id; tick(true); }
let first = true;
function setScene(s) { const w = $('wipe'); w.textContent = SIM.SCENES[s].name; if (!first) { w.classList.remove('go'); void w.offsetWidth; w.classList.add('go'); } first = false; st.scene = s; st.caps = {}; shell = ''; $('tip').textContent = SIM.SCENES[s].tip; for (const b of $('scenes').children) b.setAttribute('aria-pressed', b.dataset.s === s); recalc(); }
for (const [k, v] of Object.entries(SIM.SCENES)) { const b = document.createElement('button'); b.textContent = v.name; b.dataset.s = k; b.onclick = () => setScene(k); $('scenes').append(b); }
const tog = (id, k, f) => $(id).onclick = e => { st[k] = !st[k]; e.currentTarget.setAttribute('aria-pressed', st[k]); f && f(); };
tog('lwifi', 'wifi'); tog('lwire', 'wire', () => wires.visible = st.wire); tog('lname', 'names', () => $('labels').style.display = st.names ? '' : 'none'); $('home').onclick = () => { fly = 1; home(); };
const playText = () => $('play').textContent = st.play ? '暫停' : '播放'; playText(); $('play').onclick = () => { st.play = !st.play; playText(); };
$('scrub').oninput = e => { st.t = +e.target.value; st.play = false; playText(); tick(true); };
let down; const ray = new T.Raycaster();
$('view').addEventListener('pointerdown', e => down = [e.clientX, e.clientY]);
$('view').addEventListener('pointerup', e => { if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return; ray.setFromCamera(new T.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), cam); const h = ray.intersectObjects(picks, false)[0]; pick(h ? h.object.userData.id : null); });
// 後製：泛光 → 色調 → 暗角、色散、顆粒
const comp = new T.EffectComposer(gl, new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, samples: 4 })), bloom = new T.UnrealBloomPass(new T.Vector2(1, 1), .4, .32, 1);
const lens = new T.ShaderPass({ uniforms: { tDiffuse: { value: null }, uTime: { value: 0 } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: 'uniform sampler2D tDiffuse;uniform float uTime;varying vec2 v;void main(){vec2 d=v-.5;float r=dot(d,d);vec2 o=d*r*.0015;vec3 c=vec3(texture2D(tDiffuse,v+o).r,texture2D(tDiffuse,v).g,texture2D(tDiffuse,v-o).b);c*=1.-r*.85;c+=(fract(sin(dot(gl_FragCoord.xy+uTime,vec2(12.9898,78.233)))*43758.5453)-.5)*.022;gl_FragColor=vec4(c,1.);}' });
for (const p of [new T.RenderPass(scene, cam), bloom, new T.OutputPass(), lens]) comp.addPass(p);
function setFx(on) { st.fx = on; $('fx').setAttribute('aria-pressed', on); gl.setPixelRatio(on ? Math.min(devicePixelRatio, 1.5) : 1); gl.shadowMap.enabled = on; scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); gl.shadowMap.needsUpdate = on; dust.visible = on; size(); }
$('fx').onclick = () => { auto = false; setFx(!st.fx); };
function setTour(on) { st.tour = on; ctl.autoRotate = on; $('tour').setAttribute('aria-pressed', on); } ctl.autoRotateSpeed = .35; $('tour').onclick = () => setTour(!st.tour); setTour(st.tour);
let fly = calm || q.has('t') ? 1 : 0, auto = !q.has('t'), seen = 0, slow = 0; const from = new T.Vector3(-900, 130, 900), to = cam.position.clone();
$('view').addEventListener('pointerdown', () => { fly = 1; setTour(false); }); $('view').addEventListener('wheel', () => { fly = 1; }, { passive: true });
function size() { comp.setPixelRatio(gl.getPixelRatio()); comp.setSize(innerWidth, innerHeight); gl.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.fov = cam.aspect < 1 ? 62 : 42; cam.updateProjectionMatrix(); if (dayNow) chart(); }
addEventListener('resize', size); setFx(st.fx);

const v = new T.Vector3(), M = new T.Matrix4(); let prev = performance.now(), lab = 0;
function labels() { // 太擠就藏起來，選取和不順的優先
  const used = [], order = [...tags, ...B].sort((a, b) => rank(b) - rank(a));
  for (const b of order) { v.copy(b.top); v.y += b.fixed ? 14 : 6; v.project(cam); const w = b.w || (b.w = b.el.offsetWidth), x = (v.x + 1) / 2 * innerWidth - w / 2, y = (1 - v.y) / 2 * innerHeight - 24;
    const hide = v.z > 1 || (b.fixed && !st.wire) || used.some(u => x < u[0] + u[2] + 4 && x + w + 4 > u[0] && Math.abs(y - u[1]) < 24); b.el.style.visibility = hide ? 'hidden' : ''; if (!hide) { used.push([x, y, w]); b.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; } }
}
const rank = b => b.id && b.id === st.sel ? 1e9 : b.fixed ? 1e6 : b.row ? b.row.people + (b.row.bad ? 1e5 : 0) : 0;
const SEL = new T.Color('#fff000');
function frame(ts) {
  requestAnimationFrame(frame); const dt = Math.min(.1, (ts - prev) / 1000); prev = ts; if (!calm) U.time.value += dt; lens.uniforms.uTime.value = ts % 1000;
  if (auto && st.fx && ++seen > 20 && !document.hidden) { slow = dt > .04 ? slow + 1 : 0; if (slow > 45) { auto = false; setFx(false); } } // 電腦跑不動就自動關特效
  if (fly < 1) { fly = Math.min(1, fly + dt / 2.8); cam.position.lerpVectors(from, to, 1 - (1 - fly) ** 4); }
  if (!calm) { halos.forEach((h, i) => h.rotation.z = ts / 2600 * (i % 2 ? -1 : 1) * (1 + i * .3)); dust.rotation.y = ts / 90000; }
  if (st.play) { st.t = (st.t + dt * 6) % SIM.N; tick(); }
  const ease = Math.min(1, dt * 6);
  for (const b of B) { b.color.lerp(b.want, calm ? 1 : ease); const u = b.uni, load = b.row.neck[1]; u.uCol.value.copy(b.color); u.uLoad.value += (load - u.uLoad.value) * ease; u.uFill.value += (Math.min(1, load) - u.uFill.value) * ease; u.uSel.value = b.id === st.sel ? 1 : 0; b.edge.material.color.copy(b.id === st.sel ? SEL : b.color).multiplyScalar(b.id === st.sel ? 1.8 : .75);
    const a = b.wall.material.uniforms.uA; a.value += ((b.row.bad ? 1 : 0) - a.value) * ease * .6; b.wall.visible = a.value > .02; b.wall.scale.y = 1 + 62 * a.value;
    b.glow.visible = st.wifi && b.row.people > 5; if (b.glow.visible) { const s = (24 + Math.sqrt(b.row.people) * 2.1) * (calm ? 1 : 1 + .05 * Math.sin(ts / 450 + b.top.x)); b.glow.scale.set(s, 1, s); if (!calm) b.glow.rotation.y = ts / 4000; heat(b.row.uWifi, b.glow.material.color); b.glow.material.opacity = b.row.uWifi > .8 ? .6 : .16 + .16 * (b.row.neck[1] < .7); } }
  if (st.wire) { let n = 0; for (const l of links) { if (!calm) l.off = (l.off + dt * (.12 + .4 * Math.min(1, l.u)) * (l.u > 1 ? .25 : 1)) % 1; const k = Math.max(1, Math.round(Math.min(1, l.u) * PER)); for (let i = 0; i < PER; i++) { const r = i < k ? l.curve === links[links.length - 1].curve ? 5 : 2.2 : 0; l.curve.getPoint((l.off + i / k) % 1, v); dots.setMatrixAt(n++, M.makeScale(r, r, r).setPosition(v)); } } dots.instanceMatrix.needsUpdate = true; }
  ctl.update(dt); gl.info.reset(); if (st.fx) comp.render(dt); else gl.render(scene, cam); if (st.names && lab++ % 2 === 0) labels();
}
setScene(st.scene); if (q.has('b')) { const b = net.find(b => b.name === q.get('b')); if (b) pick(b.id); } if (q.has('cap') && st.sel) { st.caps[st.sel] = +q.get('cap') / 100; shell = ''; recalc(); }
for (const b of B) { b.color.copy(b.want); b.uni.uFill.value = Math.min(1, b.uni.uLoad.value = b.row.neck[1]); } // 一開場就顯示正確狀態
new ResizeObserver(() => chart()).observe($('chart')); requestAnimationFrame(frame);
}
