'use strict';
{
const $ = id => document.getElementById(id), T = THREE, net = SIM.build(CAMPUS), byId = new Map(net.map(b => [b.id, b]));
const q = new URLSearchParams(location.hash.slice(1)), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const st = { scene: SIM.SCENES[q.get('s')] ? q.get('s') : 'normal', t: q.has('t') ? Math.min(287, Math.max(0, +q.get('t') * 12 || 0)) : 114, play: !q.has('t') && !calm, sel: null, caps: {}, wifi: true, wire: true, names: true };
const FLOOR = 3.8, gbps = v => v >= 1000 ? (v / 1000).toFixed(1) + ' Gbps' : Math.round(v) + ' Mbps', pct = u => Math.round(u * 100) + '%';

// 負載顏色：順暢藍綠 → 黃 → 紅
const STOPS = [[0, '#3fb8ae'], [.55, '#9fd08a'], [.78, '#ffd35c'], [.95, '#ff7a3d'], [1.1, '#e0301e']].map(([v, c]) => [v, new T.Color(c)]);
function heat(u, out = new T.Color()) {
  for (let i = 1; i < STOPS.length; i++) if (u <= STOPS[i][0]) { const [a, ca] = STOPS[i - 1], [b, cb] = STOPS[i]; return out.lerpColors(ca, cb, Math.max(0, (u - a) / (b - a))); }
  return out.copy(STOPS[STOPS.length - 1][1]);
}
let gl;
try { gl = new T.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'low-power' }); }
catch (e) { $('err').style.display = 'grid'; $('err').textContent = '這個瀏覽器沒辦法顯示 3D，請開啟硬體加速或換用 Chrome、Edge。'; throw e; }
gl.setPixelRatio(Math.min(devicePixelRatio, 1.5)); gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap; gl.shadowMap.autoUpdate = false;
const scene = new T.Scene(), cam = new T.PerspectiveCamera(42, 1, 5, 4000), ctl = new T.OrbitControls(cam, gl.domElement);
ctl.enableDamping = true; ctl.maxPolarAngle = 1.42; ctl.minDistance = 120; ctl.maxDistance = 1300;
function home() { cam.position.set(-330, 420, 560); ctl.target.set(0, 0, 20); ctl.update(); } home();
scene.fog = new T.Fog('#17363c', 900, 2000); scene.background = new T.Color();
const hemi = new T.HemisphereLight('#dff3ff', '#4b5a48', 1.4), sun = new T.DirectionalLight('#fff0d0', 2.4);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -420, right: 420, top: 420, bottom: -420, near: 10, far: 1500 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = 1; scene.add(hemi, sun);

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
add(new T.PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2), '#6f8a80', -.6);
add(new T.ShapeGeometry(shape(CAMPUS.campus)).rotateX(-Math.PI / 2), '#8fb37c', .1);
{ // 道路
  const v = [];
  for (const r of CAMPUS.roads) for (let i = 1; i < r.p.length; i++) { const [a, b] = [r.p[i - 1], r.p[i]], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l * r.w / 2, ny = dx / l * r.w / 2;
    const P = [[a[0] + nx, a[1] + ny], [a[0] - nx, a[1] - ny], [b[0] - nx, b[1] - ny], [b[0] + nx, b[1] + ny]]; for (const k of [0, 1, 2, 0, 2, 3]) v.push(P[k][0], 0, -P[k][1]); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(v.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); add(g, '#c3c9b8', .5);
}
const city = add(merge(CAMPUS.around.map(a => solid(shape(a.p), a.h))), '#93a39d'); city.castShadow = true;

const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 4, 64, 64, 64); g.addColorStop(0, '#fff'); g.addColorStop(.35, '#ffffff99'); g.addColorStop(1, '#fff0'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c); })();
const B = [], picks = [], zonePos = [0, 1, 2].map(() => new T.Vector3()), core = new T.Vector3(0, 105, 0), out = new T.Vector3(330, 190, -330);
for (const z of [0, 1, 2]) { const m = net.filter(b => b.zone === z).map(b => CAMPUS.buildings.find(c => c.id === b.id).c); zonePos[z].set(m.reduce((s, c) => s + c[0], 0) / m.length, 78, -m.reduce((s, c) => s + c[1], 0) / m.length); }
for (const c of CAMPUS.buildings) {
  const h = c.levels * FLOOR, m = new T.Mesh(solid(shape(c.outer, c.holes), h), new T.MeshLambertMaterial({ color: '#d8d4c4' })); m.castShadow = m.receiveShadow = true; scene.add(m);
  if (!byId.has(c.id)) continue;
  m.add(new T.LineSegments(new T.EdgesGeometry(m.geometry, 30), new T.LineBasicMaterial({ color: '#12333a', transparent: true, opacity: .45 })));
  const glow = new T.Sprite(new T.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, depthTest: false, opacity: .5 })); glow.position.set(c.c[0], h + 10, -c.c[1]); scene.add(glow);
  const el = document.createElement('span'); el.textContent = c.name.replace('逢甲大學', ''); $('labels').append(el);
  m.userData.id = c.id; picks.push(m); B.push({ id: c.id, mesh: m, glow, el, top: new T.Vector3(c.c[0], h, -c.c[1]), color: new T.Color('#3fb8ae'), want: new T.Color() });
}
// 有線：弧線 + 流動的光點
const wires = new T.Group(); scene.add(wires); const links = [], PER = 7;
function link(a, b, lift, r, get) {
  const mid = a.clone().lerp(b, .5); mid.y = Math.max(a.y, b.y) + lift; const curve = new T.QuadraticBezierCurve3(a, mid, b);
  const m = new T.Mesh(new T.TubeGeometry(curve, 20, r, 6), new T.MeshBasicMaterial({ transparent: true, opacity: .8 })); wires.add(m); links.push({ m, curve, get, u: 0, off: Math.random(), color: m.material.color });
}
B.forEach((b, i) => { const z = byId.get(b.id).zone; link(b.top, zonePos[z], 8, 1, s => s.rows[i].uLink); });
zonePos.forEach((p, z) => link(p, core, 14, 2.2, s => s.zones[z].u)); link(core, out, 60, 3.4, s => s.ext.u);
for (const [p, r] of [...zonePos.map(p => [p, 6]), [core, 10]]) { const m = new T.Mesh(new T.OctahedronGeometry(r), new T.MeshLambertMaterial({ color: '#fff', emissive: '#54706f' })); m.position.copy(p); wires.add(m); }
const dots = new T.InstancedMesh(new T.SphereGeometry(1, 8, 6), new T.MeshBasicMaterial({ color: '#fff' }), links.length * PER); dots.frustumCulled = false; wires.add(dots);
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
  x.strokeStyle = '#ffffffaa'; x.setLineDash([4, 4]); x.beginPath(); x.moveTo(0, Y(1)); x.lineTo(w, Y(1)); x.stroke(); x.fillStyle = '#fff'; x.font = '13px sans-serif'; x.fillText('對外線路滿載', 4, Y(1) - 3 < 12 ? Y(1) + 14 : Y(1) - 3);
}
let last = -1;
function tick(force) {
  const i = Math.floor(st.t) % SIM.N; if (i === last && !force) return; last = i; now = SIM.at(net, i, st.scene, st.caps);
  const min = i * SIM.STEP, h = min / 60; $('clock').textContent = String(Math.floor(h)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0'); $('scrub').value = i;
  now.rows.forEach((r, k) => { const b = B[k]; b.row = r; heat(r.neck[1], b.want); b.el.className = (r.bad ? 'bad' : '') + (b.id === st.sel ? ' sel' : ''); });
  links.forEach(l => { l.u = l.get(now); heat(l.u, l.color); });
  // 日夜
  const day = Math.max(0, Math.sin((h - 6) / 12 * Math.PI)), k = Math.min(1, day * 2.2), a = (h - 6) / 12 * Math.PI;
  scene.background.set('#112a33').lerp(new T.Color('#a9cfd3'), k); scene.fog.color.copy(scene.background); hemi.intensity = .75 + k * 1; sun.intensity = .35 + 2 * k;
  if (h > 6 && h < 18) sun.position.set(Math.cos(a) * 550, 250 + 350 * day, 330); else sun.position.set(-300, 500, 330); gl.shadowMap.needsUpdate = true;
  panel();
}
const bar = (n, u, t) => `<div class="bar"><div><span>${n}</span><span>${t}</span></div><i><b style="width:${Math.min(100, u * 100)}%;background:#${heat(u).getHexString()}"></b></i></div>`;
let shell = '';
function panel() {
  const s = $('side'), key = st.sel || 'all', r = st.sel && now.rows.find(r => r.b.id === st.sel);
  if (shell !== key) { shell = key;
    s.innerHTML = r ? `<h2></h2><div id="info"></div><label for="cap">這棟的限速：<b id="capv"></b></label><input type="range" id="cap" min="5" max="100" step="5"><div class="row"><button id="uncap">取消限速</button><button id="back">看全校</button></div>` : `<h2>全校</h2><div id="info"></div><div class="row"><button id="clear">清除全部限速</button></div>`;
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
function setScene(s) { st.scene = s; st.caps = {}; shell = ''; $('tip').textContent = SIM.SCENES[s].tip; for (const b of $('scenes').children) b.setAttribute('aria-pressed', b.dataset.s === s); recalc(); }
for (const [k, v] of Object.entries(SIM.SCENES)) { const b = document.createElement('button'); b.textContent = v.name; b.dataset.s = k; b.onclick = () => setScene(k); $('scenes').append(b); }
const tog = (id, k, f) => $(id).onclick = e => { st[k] = !st[k]; e.currentTarget.setAttribute('aria-pressed', st[k]); f && f(); };
tog('lwifi', 'wifi'); tog('lwire', 'wire', () => wires.visible = st.wire); tog('lname', 'names', () => $('labels').style.display = st.names ? '' : 'none'); $('home').onclick = home;
const playText = () => $('play').textContent = st.play ? '暫停' : '播放'; playText(); $('play').onclick = () => { st.play = !st.play; playText(); };
$('scrub').oninput = e => { st.t = +e.target.value; st.play = false; playText(); tick(true); };
let down; const ray = new T.Raycaster();
$('view').addEventListener('pointerdown', e => down = [e.clientX, e.clientY]);
$('view').addEventListener('pointerup', e => { if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return; ray.setFromCamera(new T.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), cam); const h = ray.intersectObjects(picks, false)[0]; pick(h ? h.object.userData.id : null); });
function size() { gl.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.fov = cam.aspect < 1 ? 62 : 42; cam.updateProjectionMatrix(); if (dayNow) chart(); }
addEventListener('resize', size); size();

const v = new T.Vector3(), M = new T.Matrix4(); let prev = performance.now(), lab = 0;
function labels() { // 太擠就藏起來，選取和不順的優先
  const used = [], order = [...tags, ...B].sort((a, b) => rank(b) - rank(a));
  for (const b of order) { v.copy(b.top); v.y += b.fixed ? 14 : 6; v.project(cam); const w = b.w || (b.w = b.el.offsetWidth), x = (v.x + 1) / 2 * innerWidth - w / 2, y = (1 - v.y) / 2 * innerHeight - 24;
    const hide = v.z > 1 || (b.fixed && !st.wire) || used.some(u => x < u[0] + u[2] + 4 && x + w + 4 > u[0] && Math.abs(y - u[1]) < 24); b.el.style.visibility = hide ? 'hidden' : ''; if (!hide) { used.push([x, y, w]); b.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; } }
}
const rank = b => b.id && b.id === st.sel ? 1e9 : b.fixed ? 1e6 : b.row ? b.row.people + (b.row.bad ? 1e5 : 0) : 0;
function frame(ts) {
  requestAnimationFrame(frame); const dt = Math.min(.1, (ts - prev) / 1000); prev = ts;
  if (st.play) { st.t = (st.t + dt * 6) % SIM.N; tick(); }
  const ease = Math.min(1, dt * 6);
  for (const b of B) { b.color.lerp(b.want, calm ? 1 : ease); b.mesh.material.color.copy(b.color); b.mesh.material.emissive.copy(b.color).multiplyScalar(b.id === st.sel ? .45 : .12);
    b.glow.visible = st.wifi && b.row.people > 5; if (b.glow.visible) { const s = 24 + Math.sqrt(b.row.people) * 2.1; b.glow.scale.set(s, s * .75, 1); heat(b.row.uWifi, b.glow.material.color); b.glow.material.opacity = .5 + (calm ? 0 : .1 * Math.sin(ts / 500 + b.top.x)); } }
  if (st.wire) { let n = 0; for (const l of links) { if (!calm) l.off = (l.off + dt * (.12 + .4 * Math.min(1, l.u)) * (l.u > 1 ? .25 : 1)) % 1; const k = Math.max(1, Math.round(Math.min(1, l.u) * PER)); for (let i = 0; i < PER; i++) { const r = i < k ? l.curve === links[links.length - 1].curve ? 5 : 2.4 : 0; l.curve.getPoint((l.off + i / k) % 1, v); dots.setMatrixAt(n++, M.makeScale(r, r, r).setPosition(v)); } } dots.instanceMatrix.needsUpdate = true; }
  ctl.update(); gl.render(scene, cam); if (st.names && lab++ % 2 === 0) labels();
}
setScene(st.scene); if (q.has('b')) { const b = net.find(b => b.name === q.get('b')); if (b) pick(b.id); } if (q.has('cap') && st.sel) { st.caps[st.sel] = +q.get('cap') / 100; shell = ''; recalc(); }
new ResizeObserver(() => chart()).observe($('chart')); requestAnimationFrame(frame);
}
