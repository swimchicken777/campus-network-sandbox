// 產生資訊電機館的「示意」隔間（外框是真的，隔間和座位是編的）。用法：node tools/build-layout.js
const fs = require('fs'), path = require('path'), C = require('../data/campus.js');
const b = C.buildings.find(b => b.name === '資訊電機館'), O = b.outer;
let L = 0, t = 0; O.forEach((p, i) => { const n = O[(i + 1) % O.length], l = Math.hypot(n[0] - p[0], n[1] - p[1]); if (l > L) { L = l; t = -Math.atan2(n[1] - p[1], n[0] - p[0]); } });
const r1 = v => +v.toFixed(1), outline = O.map(p => { const x = p[0] - b.c[0], y = p[1] - b.c[1]; return [r1(x * Math.cos(t) - y * Math.sin(t)), r1(x * Math.sin(t) + y * Math.cos(t))]; });
// 每層四排房間：[x起點, y, 深度, 各間寬度]
const ROWS = [[-51, 11.5, 9, [14, 14, 12, 12, 14, 12, 10, 10]], [-51, -1, 9, [12, 14, 12, 8, 5, 12, 14, 12, 12]], [-51, -17, 12, [10, 9]], [2, -15.5, 10.5, [12, 14, 12, 11]]];
const LAB = { 1: [4], 2: [1, 9, 12], 3: [0, 5, 13, 19], 4: [1, 9, 15], 5: [4, 12, 20] }, SERVER = { 1: 9 };
const floors = [];
for (let lv = 1; lv <= b.levels; lv++) {
  const rooms = [], devices = []; let n = 0;
  for (const [x0, y, d, ws] of ROWS) { let x = x0; for (const w of ws) {
    const id = `${lv}F-${String(n + 1).padStart(2, '0')}`, sw = w === 5, type = sw ? 'network' : SERVER[lv] === n ? 'server' : LAB[lv].includes(n) ? 'lab' : n % 5 === 2 ? 'office' : 'class';
    const m = { id, name: { network: '弱電間', server: '主機房', lab: '電腦教室', office: '辦公室', class: '教室' }[type], type, x: r1(x + .3), y, w: r1(w - .6), d };
    if (type === 'lab') m.seats = { cols: Math.floor((w - 2.4) / 1.7), rows: Math.floor((d - 2.5) / 1.8) };
    if (type === 'server') m.seats = { cols: 6, rows: 8 };   // 6 座機櫃，每座 8 台
    rooms.push(m); if (sw) devices.push({ id: `sw-${lv}f`, type: 'switch', name: `${lv}F 交換器`, room: id, x: r1(x + 2.5), y: r1(y + d / 2) });
    x += w; n++; } }
  [[-38, 9.7], [-13, 9.7], [15, 9.7], [38, 9.7], [-38, -3], [15, -3], [38, -3]].forEach(([x, y], i) => devices.push({ id: `ap-${lv}f-${i + 1}`, type: 'ap', name: `${lv}F AP ${i + 1}`, x, y }));
  floors.push({ level: lv, rooms, devices });
}
const out = { id: b.id, name: b.name, demo: true, outline, floors };
fs.writeFileSync(path.join(__dirname, '../data/layout.js'), '/* 樓層版面。外框 © OpenStreetMap contributors (ODbL)；隔間、座位、設備位置是示意，不是真的 */\nvar LAYOUT=' + JSON.stringify(out, null, 1).replace(/\n\s+(?=[\d\-\]])/g, '') + ';\nif(typeof module!=="undefined")module.exports=LAYOUT;\n');
const S = require('../mock-status.js'), all = S.ids(out); console.log('教室', floors.reduce((s, f) => s + f.rooms.length, 0), '電腦和主機', all.hosts.length, '設備', all.devices.length);
fs.writeFileSync(path.join(__dirname, '../data/status-example.json'), JSON.stringify(S.make(out, 0, new Date('2027-01-04T10:00:00+08:00')), null, 1));
