// 檢查模擬合不合理，以及「限速」這個玩法是不是真的有用。用法：node tools/check-sim.js
const S = require('../sim.js'), C = require('../data/campus.js'), net = S.build(C);
if (process.argv[2]) console.table(net.map(b => ({ name: b.name, type: b.type, people: b.people, link: b.link, aps: b.aps, zone: b.zone })));
let fail = 0; const ok = (c, m) => { console.log(c ? 'OK  ' : 'FAIL', m); if (!c) fail++; };
for (const sc in S.SCENES) {
  const d0 = S.day(net, sc, {}), pk = Math.max(...d0.ext);
  let caps = {}, best = d0.hours;
  for (let round = 0; round < 2; round++) for (const b of net) for (let c = .05; c <= 1.001; c += .05) { const t = { ...caps, [b.id]: +c.toFixed(2) }, h = S.day(net, sc, t).hours; if (h < best) { best = h; caps = t; } }
  const used = Object.entries(caps).map(([i, c]) => net.find(b => b.id === i).name + ' ' + Math.round(c * 100) + '%').join('、');
  const i = d0.ext.indexOf(pk), s = S.at(net, i, sc, {});
  console.log(`\n${S.SCENES[sc].name}: 對外尖峰 ${(pk * 100).toFixed(0)}% @${(i * 5 / 60).toFixed(1)}時, 人數 ${s.people}, 不限速 ${d0.hours} 人時 → 暴力搜尋最好 ${best} (${used || '不用限速'})`);
  let conserve = true; for (let k = 0; k < S.N; k++) { const q = S.at(net, k, sc, caps); const g = q.rows.reduce((a, r) => a + r.got, 0); if (Math.abs(g - q.ext.out) > .01 || q.rows.some(r => !(r.sat >= 0 && r.sat <= 1.0001) || !isFinite(r.ms))) conserve = false; }
  ok(conserve, '流量守恆，滿足率在 0–100%');
  if (sc === 'normal') ok(d0.hours === 0, '平常日不用管也順');
  if (sc === 'backup') ok(best < d0.hours * .3, '限速能明顯改善');
  if (sc === 'event') { const g = S.at(net, 234, sc, {}).rows.find(r => r.b.name === '體育館'); ok(g.neck[0] === '無線 AP' && g.bad, `體育館瓶頸在無線（${g.neck[0]} ${(g.neck[1] * 100).toFixed(0)}%）`); }
  if (sc === 'exam') ok(d0.hours > 0, '考試週會出現不順');
}
process.exit(fail ? 1 : 0);
