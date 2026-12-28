'use strict';
{
const $ = id => document.getElementById(id), T = THREE, L = LAYOUT, cfg = SANDBOX_CONFIG, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), { hosts, devices } = MOCK.ids(L);
const rooms = L.floors.flatMap(f => f.rooms.map(r => Object.assign(r, { level: f.level, hosts: [] }))), roomBy = new Map(rooms.map(r => [r.id, r])), hostBy = new Map(hosts.map(h => [h.id, h]));
hosts.forEach(h => { h.i = h.room.hosts.length; h.room.hosts.push(h); });
const st = { level: 0, room: null, host: null, metric: 'net', split: true, wires: true, data: null, error: '' };
const METRIC = { net: '網路用量', cpu: 'CPU', disk: '硬碟' }, mbps = v => v == null ? '沒有資料' : v >= 1000 ? (v / 1000).toFixed(1) + ' Gbps' : v.toFixed(v < 10 ? 1 : 0) + ' Mbps', pct = v => v == null ? '沒有資料' : Math.round(v) + '%';

/* ---------- 狀態 ---------- */
const H = h => st.data?.hosts?.[h.id], D = d => st.data?.devices?.[d.id];
const use = o => o && o.up && o.speedMbps > 0 && o.inMbps != null ? Math.max(o.inMbps, o.outMbps || 0) / o.speedMbps * 100 : null;
const val = (h, m = st.metric) => { const o = H(h); return !o || !o.up ? null : m === 'net' ? use(o) : (m === 'cpu' ? o.cpuPct : o.diskPct) ?? null; };
const avg = a => { const v = a.filter(x => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; }, off = a => a.filter(h => H(h)?.up === false);
const STOPS = [[0, '#dfe4e2'], [.6, '#dde0c8'], [.8, '#fff000'], [.95, '#ff8a1c'], [1.05, '#f0290f']].map(([v, c]) => [v, new T.Color(c)]), NONE = new T.Color('#59636a'), OFF = new T.Color('#d42a12');
function heat(p, out = new T.Color()) { if (p == null || !isFinite(p)) return out.copy(NONE); const u = p / 100; for (let i = 1; i < 5; i++) if (u <= STOPS[i][0]) { const [a, x] = STOPS[i - 1], [b, y] = STOPS[i]; return out.lerpColors(x, y, Math.max(0, (u - a) / (b - a))); } return out.copy(STOPS[4][1]); }
const hex = p => '#' + heat(p).getHexString();

/* ---------- 場景 ---------- */
const gl = new T.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'low-power' }); gl.setPixelRatio(Math.min(devicePixelRatio, 1.5)); gl.toneMapping = T.LinearToneMapping; gl.toneMappingExposure = 1.1;
const scene = new T.Scene(), cam = new T.PerspectiveCamera(40, 1, .5, 1500), ctl = new T.OrbitControls(cam, gl.domElement); ctl.enableDamping = true; ctl.maxPolarAngle = 1.5; ctl.minDistance = 4; ctl.maxDistance = 420;
scene.background = new T.Color('#0d1112'); scene.fog = new T.Fog('#0d1112', 220, 620); scene.add(new T.HemisphereLight('#ffffff', '#39454a', 1.5)); const sun = new T.DirectionalLight('#fffdf2', 1.6); sun.position.set(-60, 120, 80); scene.add(sun);
{ const g = new T.GridHelper(900, 90, '#59646a', '#23292b'); g.position.y = -1; scene.add(g); }
const X = p => p[0], outline = new T.Shape(L.outline.map(p => new T.Vector2(...p))), box = new T.BoxGeometry(1, 1, 1), M4 = new T.Matrix4(), Q = new T.Quaternion(), V = (x, y, z) => new T.Vector3(x, y, z), mat = (p, s) => M4.compose(p, Q, s);
const inst = (list, color, basic) => { const m = new T.InstancedMesh(box, basic ? new T.MeshBasicMaterial() : new T.MeshLambertMaterial({ color }), Math.max(1, list.length)); m.count = list.length; list.forEach(([x, y, z, w, h, d], i) => m.setMatrixAt(i, mat(V(x, y, z), V(w, h, d)))); if (basic) list.forEach((_, i) => m.setColorAt(i, NONE)); return m; };
const F = L.floors.map(f => {
  const g = new T.Group(); scene.add(g);
  const slab = new T.Mesh(new T.ExtrudeGeometry(outline, { depth: .5, bevelEnabled: false }).rotateX(-Math.PI / 2), new T.MeshLambertMaterial({ color: '#2b3335' })); slab.position.y = -.5; slab.userData = { level: f.level }; g.add(slab);
  const pts = [...L.outline, L.outline[0]].map(p => V(p[0], .05, -p[1])), rim = new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: '#fff000' })); g.add(rim);
  const tiles = [], walls = [], desk = [], screen = [], order = [], racks = [];
  for (const r of f.rooms) {
    const cx = r.x + r.w / 2, cz = -(r.y + r.d / 2), t = new T.Mesh(box, new T.MeshLambertMaterial({ color: '#3a4447' })); t.scale.set(r.w, .16, r.d); t.position.set(cx, .08, cz); t.userData = { room: r }; g.add(t); r.tile = t; tiles.push(t);
    const H0 = 1.5, k = .16; walls.push([cx, H0 / 2, cz - r.d / 2, r.w, H0, k], [cx, H0 / 2, cz + r.d / 2, r.w, H0, k], [r.x, H0 / 2, cz, k, H0, r.d], [r.x + r.w, H0 / 2, cz, k, H0, r.d]);
    if (!r.seats) continue; const { cols, rows } = r.seats;
    r.hosts.forEach((h, i) => { let p;
      if (r.type === 'server') { const c = i / rows | 0, q = i % rows, x = r.x + r.w * (c + .5) / cols; p = [x, .5 + q * .3, cz + .02, 1.1, .2, 1.3]; if (!q) racks.push([x, 1.5, cz - .1, 1.35, 2.8, 1.25]); desk.push([x, .5 + q * .3, cz, 1, .02, 1]); }
      else { const x = r.x + r.w * ((i % cols) + .5) / cols, z = cz - r.d / 2 + (r.d - 1) * ((i / cols | 0) + .7) / rows; desk.push([x, .55, z, 1.3, .7, .75]); p = [x, 1.2, z - .1, .95, .6, .1]; }
      h.pos = V(p[0], p[1] + .5, p[2]); order.push(h); screen.push(p); });
  }
  g.add(inst(walls, '#75828a'), inst(desk, '#4b565b'), inst(racks, '#1b2022')); const scr = inst(screen, 0, true); scr.userData = { hosts: order }; scr.frustumCulled = false; g.add(scr);
  const alarm = new T.InstancedMesh(new T.OctahedronGeometry(.32), new T.MeshBasicMaterial({ color: new T.Color('#ff2a12').multiplyScalar(1.6) }), Math.max(1, order.length)); alarm.count = 0; alarm.frustumCulled = false; g.add(alarm);
  const aps = f.devices.filter(d => d.type === 'ap').map(d => { const m = new T.Mesh(new T.CylinderGeometry(.55, .55, .2, 20), new T.MeshBasicMaterial()), ring = new T.Mesh(new T.RingGeometry(.92, 1, 40).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ transparent: true, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending })); m.position.set(d.x, 2.6, -d.y); ring.position.copy(m.position); g.add(m, ring); return { d, m, ring }; });
  // 教室 → 走廊 → 弱電間
  const sw = f.devices.find(d => d.type === 'switch'), wire = new T.Group(); g.add(wire);
  const links = f.rooms.filter(r => r.seats).map((r, i) => { const x = r.x + r.w / 2, z = -(r.y + r.d / 2), c = r.y > 5 ? -9.7 : r.y > -5 ? (sw.y > 5 ? -9.7 : 3) : 3, y = 3 + i * .15, P = [V(x, 1.6, z), V(x, y, z), V(x, y, c), V(sw.x, y, c), V(sw.x, y, -sw.y), V(sw.x, 2, -sw.y)], line = new T.Line(new T.BufferGeometry().setFromPoints(P), new T.LineBasicMaterial({ transparent: true, opacity: .8 })), cv = new T.CurvePath(); for (let k = 1; k < P.length; k++) if (P[k].distanceTo(P[k - 1]) > .01) cv.add(new T.LineCurve3(P[k - 1], P[k])); wire.add(line); return { r, line, cv, u: null, off: i * .13 }; });
  const dots = new T.InstancedMesh(box, new T.MeshBasicMaterial(), links.length * 6); dots.frustumCulled = false; wire.add(dots); links.forEach((_, i) => { for (let k = 0; k < 6; k++) dots.setColorAt(i * 6 + k, NONE); });
  const swm = new T.Mesh(box, new T.MeshBasicMaterial()); swm.scale.set(2.2, 1.6, 1.4); swm.position.set(sw.x, 1.1, -sw.y); g.add(swm);
  return { f, g, slab, rim, tiles, scr, alarm, aps, wire, links, dots, sw, swm, y: 0, hosts: order };
});
const riser = new T.Mesh(new T.CylinderGeometry(.22, .22, 1, 8), new T.MeshBasicMaterial({ color: '#dfe4e2' })); riser.position.set(F[0].sw.x, 0, -F[0].sw.y); scene.add(riser);
const comp = new T.EffectComposer(gl, new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, samples: 4 })); for (const p of [new T.RenderPass(scene, cam), new T.UnrealBloomPass(new T.Vector2(1, 1), .3, .3, 1), new T.OutputPass()]) comp.addPass(p);

/* ---------- 上色 ---------- */
function paint() {
  const c = new T.Color();
  for (const l of F) { let n = 0;
    l.hosts.forEach((h, i) => { const down = H(h)?.up === false; if (down) c.set('#4a0d06'); else { heat(val(h), c); if (val(h) == null) c.multiplyScalar(.6); else c.multiplyScalar(h === st.host ? 1.5 : .95); } l.scr.setColorAt(i, c); if (down) l.alarm.setMatrixAt(n++, mat(h.pos.clone().add(V(0, .45, 0)), V(1, 1, 1))); });
    l.alarm.count = n; l.alarm.instanceMatrix.needsUpdate = true; if (l.scr.instanceColor) l.scr.instanceColor.needsUpdate = true;
    for (const t of l.tiles) { const r = t.userData.room, v = avg(r.hosts.map(h => val(h))); t.material.color.set(r === st.room ? '#4d5a5e' : r.type === 'network' ? '#20272a' : '#39444a'); t.material.emissive.copy(heat(v)).multiplyScalar(r.seats && v != null ? .1 + .4 * Math.min(1, v / 100) : 0); }
    for (const a of l.aps) { const o = D(a.d); a.m.material.color.copy(o?.up === false ? OFF : o ? STOPS[0][1] : NONE); a.ring.material.color.copy(a.m.material.color); a.size = o?.up ? 2 + Math.sqrt(o.clients || 0) * .75 : 1; a.ring.visible = !!o; }
    l.links.forEach((k, i) => { const up = k.r.hosts.filter(h => H(h)?.up); k.u = up.length ? avg(up.map(h => use(H(h)))) : null; heat(k.u, k.line.material.color); for (let j = 0; j < 6; j++) l.dots.setColorAt(i * 6 + j, c.copy(k.line.material.color).multiplyScalar(1.2)); }); l.dots.instanceColor.needsUpdate = true;
    const s = D(l.sw); l.swm.material.color.copy(s?.up === false ? OFF : heat(use(s)));
  }
}
/* ---------- 面板 ---------- */
const bar = (n, v, t = pct(v)) => `<div class="bar"><div><span>${esc(n)}</span><span>${t}</span></div><i><b style="width:${Math.min(100, v || 0)}%;background:${hex(v)}"></b></i></div>`;
const btn = (key, id, html) => `<button data-${key}="${esc(id)}">${html}</button>`;
let shown = '';
function panel() {
  const m = METRIC[st.metric], side = $('side'), foc = document.activeElement?.closest?.('#side button'), keep = foc && Object.entries(foc.dataset).find(([k]) => /^(level|room|host)$/.test(k)); let h;
  if (st.host) { const o = H(st.host), x = st.host;
    h = `<h2>${esc(x.id)}</h2><p class="m">${esc(x.room.name)}　${x.room.type === 'server' ? `第 ${(x.i / x.room.seats.rows | 0) + 1} 座機櫃` : `第 ${(x.i / x.room.seats.cols | 0) + 1} 排第 ${x.i % x.room.seats.cols + 1} 個`}</p>`;
    h += !o ? '<p class="say">後端沒有給這台的資料</p>' : !o.up ? '<p class="off">斷線：網路孔沒有連線</p><p class="m">可能是關機、拔線，或網路孔故障。</p>' : bar('網路用量', use(o)) + `<p class="m">下載 ${mbps(o.inMbps)}，上傳 ${mbps(o.outMbps)}，連線速度 ${mbps(o.speedMbps)}</p>` + (o.cpuPct == null && o.diskPct == null ? '<p class="say">這台沒有主機巡查資料</p><p class="m">只看得到網路，看不到 CPU 和硬碟。</p>' : bar('CPU', o.cpuPct) + bar('硬碟使用率', o.diskPct) + `<div class="bar"><div><span>硬碟讀寫</span><span>${o.ioMBps == null ? '沒有資料' : o.ioMBps + ' MB/s'}</span></div></div>`);
  } else if (st.room) { const r = st.room, a = r.hosts;
    h = `<h2>${esc(r.id)} ${esc(r.name)}</h2>`; if (!a.length) h += '<p class="m">這間沒有列管的電腦。</p>'; else { const n = a.filter(x => H(x)?.up).length;
      h += `<p><span class="big">${n}</span> / ${a.length} 台連線中</p>` + (off(a).length ? `<p class="off">斷線：${off(a).map(x => x.id.slice(-2)).join('、')}</p>` : '') + bar('平均' + m, avg(a.map(x => val(x)))) + `<p class="say">點一台看細節</p><div id="seats" style="grid-template-columns:repeat(${r.type === 'server' ? 8 : r.seats.cols},1fr)">` + a.map(x => { const o = H(x), v = val(x); return `<button data-host="${esc(x.id)}" aria-label="${esc(x.id)} ${!o ? '沒有資料' : o.up ? m + ' ' + pct(v) : '斷線'}" ${o?.up === false ? 'data-off' : v == null ? 'data-none' : `style="background:${hex(v)}"`}>${x.id.slice(-2)}</button>`; }).join('') + '</div>'; }
  } else if (st.level) { const l = F[st.level - 1], s = D(l.sw), ap = l.aps.map(a => a.d);
    h = `<h2>${st.level} 樓</h2>` + bar(l.sw.name, use(s), s?.up === false ? '斷線' : pct(use(s))) + `<p class="m">無線 ${ap.reduce((n, d) => n + (D(d)?.clients || 0), 0)} 人，${ap.length} 台 AP</p>` + ap.filter(d => D(d)?.up === false).map(d => `<p class="off">${esc(d.name)} 斷線</p>`).join('') + `<p class="say">各間平均${m}</p><div id="list">` + l.f.rooms.filter(r => r.seats).map(r => btn('room', r.id, bar(`${r.id} ${r.name}`, avg(r.hosts.map(x => val(x)))) + (off(r.hosts).length ? `<span class="m">${off(r.hosts).length} 台斷線</span>` : ''))).join('') + '</div>';
  } else { const bad = devices.filter(d => D(d)?.up === false);
    h = `<h2>整棟</h2><p><span class="big">${hosts.filter(x => H(x)?.up).length}</span> / ${hosts.length} 台連線中</p><p class="m">無線 ${devices.reduce((n, d) => n + (D(d)?.clients || 0), 0)} 人</p>` + bad.map(d => `<p class="off">${esc(d.name)} 斷線</p>`).join('') + `<p class="say">各樓平均${m}</p><div id="list">` + [...F].reverse().map(l => btn('level', l.f.level, bar(l.f.level + ' 樓', avg(l.hosts.map(x => val(x)))) + (off(l.hosts).length ? `<span class="m">${off(l.hosts).length} 台斷線</span>` : ''))).join('') + '</div><p class="m">點樓層往裡面看。</p>'; }
  if (h === shown) return; shown = h; const top = side.scrollTop; side.innerHTML = h; side.scrollTop = top; if (keep) side.querySelector(`[data-${keep[0]}="${keep[1]}"]`)?.focus();
}
function status() {
  const p = $('src'), t = st.data && new Date(st.data.updatedAt), age = t ? (Date.now() - t) / 1000 : 0; p.className = '';
  if (!cfg.statusUrl) p.textContent = '外框是真的，隔間、電腦和數字全是假資料。';
  else if (st.error) { p.className = 'err'; p.textContent = `連不上後端：${st.error}${t ? '。畫面是 ' + t.toLocaleTimeString('zh-TW') + ' 的舊資料' : ''}`; }
  else if (!t) p.textContent = '讀取中…'; else if (age > cfg.refreshSec * 3 + 300) { p.className = 'err'; p.textContent = `資料已經 ${Math.round(age / 60)} 分鐘沒更新`; } else p.textContent = `最後更新 ${t.toLocaleTimeString('zh-TW')}`;
}
/* ---------- 視角 ---------- */
let to = null, ready = false; const LIFT = 11;
const floorY = i => (st.split && !st.level ? i * (3.8 + LIFT) : i * 3.8);
function go(level, room, host, again) {
  const same = st.level === level && st.room === room; st.level = level; st.room = room; st.host = host; const eff = (innerWidth - (innerWidth > 900 ? 700 : 0)) / innerHeight, fit = Math.max(1, (room ? .8 : level ? 1.22 : 1.02) / eff);
  let c, d; if (room) { const k = Math.max(room.w, room.d) * fit; c = V(room.x + room.w / 2, floorY(level - 1) + .5, -(room.y + room.d / 2)); d = V(k * .12, k * 1.05, k * 1.2); } else if (level) { c = V(0, floorY(level - 1), 0); d = V(0, 92 * fit, 72 * fit); } else { c = V(0, st.split ? 27 : 8, 0); d = V(-88 * fit, 62 * fit, 128 * fit); }
  if (again || !same || !host) to = { c, p: c.clone().add(d), k: 0, c0: ctl.target.clone(), p0: cam.position.clone() };
  $('path').innerHTML = `<button data-level="0">${esc(L.name)}</button>` + (level ? `<button data-level="${level}">${level} 樓</button>` : '') + (room ? `<button data-room="${esc(room.id)}">${esc(room.id)}</button>` : '') + (host ? `<button data-host="${esc(host.id)}">${esc(host.id.slice(-2))} 號</button>` : ''); $('path').hidden = false; $('side').scrollTop = 0; marks(); paint(); panel();
}
const up = () => st.host ? go(st.level, st.room, null) : st.room ? go(st.level, null, null) : st.level && go(0, null, null);
document.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const { level, room, host } = b.dataset; if (level != null) go(+level, null, null); else if (room) { const r = roomBy.get(room); go(r.level, r, null); } else if (host) { const h = hostBy.get(host); go(h.level, h.room, h); } });
addEventListener('keydown', e => e.key === 'Escape' && up());
let tags = [];
function marks() { $('labels').replaceChildren(); const mk = (t, f, x, y, z, cls) => { const el = document.createElement('span'); el.textContent = t; if (cls) el.className = cls; $('labels').append(el); tags.push({ el, f, p: V(x, y, z) }); }; tags = [];
  if (st.host) mk(st.host.id, st.level - 1, st.host.pos.x, st.host.pos.y + .6, st.host.pos.z, 'sel'); else if (st.room) st.room.hosts.forEach(h => H(h)?.up === false && mk(h.id.slice(-2) + ' 斷線', st.level - 1, h.pos.x, h.pos.y + .8, h.pos.z, 'bad'));
  else if (st.level) for (const r of F[st.level - 1].f.rooms) mk(r.seats || r.type === 'network' ? `${r.id} ${r.name}` : r.id, st.level - 1, r.x + r.w / 2, 2.4, -(r.y + r.d / 2), off(r.hosts).length ? 'bad' : ''); else F.forEach((l, i) => mk(l.f.level + ' 樓', i, -54, 1, -18)); }
for (const [k, n] of Object.entries(METRIC)) { const b = document.createElement('button'); b.textContent = n; b.onclick = () => { st.metric = k; for (const x of $('metric').children) x.setAttribute('aria-pressed', x === b); paint(); panel(); }; b.setAttribute('aria-pressed', k === 'net'); $('metric').append(b); }
$('wires').onclick = e => { st.wires = !st.wires; e.currentTarget.setAttribute('aria-pressed', st.wires); }; $('split').onclick = e => { st.split = !st.split; e.currentTarget.setAttribute('aria-pressed', st.split); if (st.level) return; go(0, null, null); };
let down; const ray = new T.Raycaster(), cv = $('view');
cv.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; to = null; }); cv.addEventListener('wheel', () => to = null, { passive: true });
cv.addEventListener('pointerup', e => { if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return; ray.setFromCamera(new T.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), cam);
  if (!st.level) { const h = ray.intersectObjects(F.flatMap(l => [l.slab, ...l.tiles]), false)[0]; if (h) go(h.object.userData.level || h.object.userData.room.level, null, null); return; }
  const l = F[st.level - 1]; if (st.room) { const h = ray.intersectObject(l.scr, false)[0], x = h && l.hosts[h.instanceId]; if (x && x.room === st.room) return go(st.level, st.room, x); }
  const t = ray.intersectObjects(l.tiles, false)[0]; if (t && t.object.userData.room !== st.room) go(st.level, t.object.userData.room, null); });
function size() { gl.setSize(innerWidth, innerHeight, false); comp.setPixelRatio(gl.getPixelRatio()); comp.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; if (innerWidth <= 900) cam.setViewOffset(innerWidth, innerHeight, 0, innerHeight * .12, innerWidth, innerHeight); else cam.clearViewOffset(); cam.updateProjectionMatrix(); if (ready) go(st.level, st.room, st.host, true); } addEventListener('resize', size); size();

/* ---------- 資料來源：有設定網址就只用後端，絕不偷偷換成假資料 ---------- */
let tick = 0;
// 壞掉的數字當成沒資料，不讓一筆錯誤毀掉整個畫面
function clean(d) { const o = { updatedAt: d.updatedAt, hosts: {}, devices: {} }; for (const part of ['hosts', 'devices']) for (const [id, x] of Object.entries(d[part])) if (x && typeof x.up === 'boolean') { const y = o[part][id] = { up: x.up }; for (const k of ['speedMbps', 'inMbps', 'outMbps', 'cpuPct', 'diskPct', 'ioMBps', 'clients']) if (typeof x[k] === 'number' && isFinite(x[k]) && x[k] >= 0) y[k] = x[k]; } return o; }
async function load() {
  if (!cfg.statusUrl) { st.data = MOCK.make(L, tick++); } else try { const r = await fetch(cfg.statusUrl, { cache: 'no-store', signal: AbortSignal.timeout(15000) }); if (!r.ok) throw Error('HTTP ' + r.status); const d = await r.json(); if (!d || !d.hosts || !d.devices || isNaN(Date.parse(d.updatedAt))) throw Error('資料格式不對'); st.data = clean(d); st.error = ''; } catch (e) { st.error = e.name === 'TimeoutError' ? '等太久沒回應' : e.message; }
  marks(); paint(); panel(); status(); setTimeout(load, cfg.statusUrl ? cfg.refreshSec * 1000 : 3000);
}
$('title').textContent = L.name; document.title = L.name + ' 網路透視'; F.forEach((l, i) => l.y = i * 3.8); cam.position.set(-190, 40, 230); ctl.target.set(0, 8, 0); ready = true; go(0, null, null); status(); load();

const v = new T.Vector3(); let prev = performance.now(), slow = 0, fx = true;
function frame(ts) {
  requestAnimationFrame(frame); const dt = Math.min(.1, (ts - prev) / 1000), e = calm ? 1 : Math.min(1, dt * 6); prev = ts; if (fx && !document.hidden) { slow = dt > .04 ? slow + 1 : 0; if (slow > 60) fx = false; }
  F.forEach((l, i) => { l.y += (floorY(i) - l.y) * e; l.g.position.y = l.y; l.g.visible = !st.level || st.level === i + 1; l.wire.visible = st.wires && !st.room;
    if (!l.g.visible) return; const b = calm ? 1 : .55 + .45 * Math.sin(ts / 180); l.alarm.material.color.setRGB(1.6 * b + .3, .16 * b, .07 * b);
    for (const a of l.aps) { const s = a.size * (calm ? 1 : .35 + .65 * ((ts / 2600 + a.d.x * .13) % 1 + 1) % 1.0001); a.ring.scale.set(s, 1, s); a.ring.material.opacity = calm ? .4 : Math.max(0, .55 * (1 - s / a.size)); a.m.visible = !st.room; if (st.room) a.ring.scale.setScalar(.001); }
    if (st.wires) { let n = 0; for (const k of l.links) { if (!calm) k.off = (k.off + dt * (.05 + .25 * Math.min(1, (k.u || 0) / 100))) % 1; const c = k.u == null ? 0 : Math.max(1, Math.round(k.u / 100 * 6)); for (let j = 0; j < 6; j++) { const s = j < c ? .5 : 0; k.cv.getPoint((k.off + j / Math.max(1, c)) % 1, v); l.dots.setMatrixAt(n++, mat(v, V(s, s, s))); } } l.dots.instanceMatrix.needsUpdate = true; } });
  const a = F[0].y + 2, z = F[F.length - 1].y + 2; riser.scale.y = Math.max(.1, z - a); riser.position.y = (a + z) / 2; riser.visible = st.wires && !st.level;
  if (to) { to.k = calm ? 1 : Math.min(1, to.k + dt / 1.1); const k = 1 - (1 - to.k) ** 3; cam.position.lerpVectors(to.p0, to.p, k); ctl.target.lerpVectors(to.c0, to.c, k); if (to.k >= 1) to = null; }
  ctl.update(dt); if (fx) comp.render(dt); else gl.render(scene, cam);
  const used = []; for (const t of tags) { v.copy(t.p); v.y += F[t.f].y; v.project(cam); const w = t.w || (t.w = t.el.offsetWidth), x = (v.x + 1) / 2 * innerWidth - w / 2, y = (1 - v.y) / 2 * innerHeight - 20, hide = v.z > 1 || used.some(u => x < u[0] + u[2] + 3 && x + w + 3 > u[0] && Math.abs(y - u[1]) < 22); t.el.style.visibility = hide ? 'hidden' : ''; if (!hide) { used.push([x, y, w]); t.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; } }
}
requestAnimationFrame(frame);
}
