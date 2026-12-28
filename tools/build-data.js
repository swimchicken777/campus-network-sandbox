// 把 OpenStreetMap 原始資料轉成網頁用的校園資料。用法：node tools/build-data.js
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const els = JSON.parse(fs.readFileSync(path.join(root, 'data/osm-raw.json'), 'utf8')).elements;
const nodes = new Map(), ways = new Map();
for (const e of els) { if (e.type === 'node') nodes.set(e.id, e); if (e.type === 'way') ways.set(e.id, e); }
const LON = 120.64835, LAT = 24.18, KX = 111320 * Math.cos(LAT * Math.PI / 180), KY = 110574;
const xy = id => { const n = nodes.get(id); return n && [+((n.lon - LON) * KX).toFixed(1), +((n.lat - LAT) * KY).toFixed(1)]; };
const line = w => w.nodes.map(xy).filter(Boolean);
const area = p => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2);
const mid = p => { const xs = p.map(a => a[0]), ys = p.map(a => a[1]); return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]; };
const inside = ([x, y], P) => { let r = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) r = !r; } return r; };
// 多段線接成封閉外框
function rings(rel, role) {
  const parts = rel.members.filter(m => m.type === 'way' && (m.role || 'outer') === role).map(m => ways.get(m.ref)).filter(Boolean).map(w => [...w.nodes]);
  const out = [];
  while (parts.length) {
    let r = parts.shift(), go = true;
    while (go && r[0] !== r[r.length - 1]) {
      go = false;
      for (let i = 0; i < parts.length; i++) {
        const q = parts[i], end = r[r.length - 1];
        if (q[0] === end) r = r.concat(q.slice(1)); else if (q[q.length - 1] === end) r = r.concat(q.reverse().slice(1)); else continue;
        parts.splice(i, 1); go = true; break;
      }
    }
    if (r[0] === r[r.length - 1]) out.push(r.map(xy).filter(Boolean));
  }
  return out;
}
const campus = line(ways.get(117611276));
// 類型與「不列入網路模擬」的小建築
const TYPE = { '逢甲大學圖書館': 'library', '體育館': 'gym', '育樂館': 'gym', '行政大樓': 'office', '行政二館': 'office', '第一招待所': 'office', '資訊電機館': 'lab', '電子通訊館': 'lab', '逢甲智慧創新港': 'lab', '科學與航太館': 'lab', '丘逢甲紀念館': 'office', '文華創意中心': 'office' };
const SKIP = /警衛室|停車場|立德中心|學思園/;
const buildings = [], around = [], roads = [];
for (const e of els) {
  const t = e.tags || {};
  if (e.type === 'way' && t.highway && !/proposed|construction/.test(t.highway)) { const l = line(e); if (l.length > 1) roads.push({ w: /primary|secondary|tertiary/.test(t.highway) ? 12 : /residential|unclassified/.test(t.highway) ? 7 : 3, p: l }); continue; }
  if (!t.building) continue;
  let outer = [], holes = [];
  if (e.type === 'way') outer = [line(e)]; else if (e.type === 'relation') { outer = rings(e, 'outer'); holes = rings(e, 'inner'); }
  outer.forEach((o, i) => {
    if (o.length < 4) return;
    const c = mid(o), lv = parseFloat(t['building:levels']) || 0;
    if (inside(c, campus)) {
      const name = t.name || '';
      buildings.push({ id: `${e.type[0]}${e.id}${i ? '-' + i : ''}`, name, type: name && !SKIP.test(name) && i === 0 ? TYPE[name] || 'class' : 'none', levels: lv || 4, guess: !lv, area: Math.round(area(o)), c: c.map(v => +v.toFixed(1)), outer: o, holes: holes.filter(h => inside(h[0], o)) });
    } else around.push({ h: (lv || 3) * 3.3, p: o });
  });
}
fs.writeFileSync(path.join(root, 'data/campus.js'), `/* 地圖資料 © OpenStreetMap contributors，ODbL 授權 */\nvar CAMPUS=${JSON.stringify({ campus, buildings, around, roads })};\nif(typeof module!=='undefined')module.exports=CAMPUS;\n`);
console.log('校內', buildings.length, '列入模擬', buildings.filter(b => b.type !== 'none').length, '周邊', around.length, '道路', roads.length);
for (const b of buildings) console.log(b.name || '(無名)', b.type, b.levels + (b.guess ? '層(猜)' : '層'), b.area + 'm2', b.c.join(','), 'holes', b.holes.length);
