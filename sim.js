// 校園流量模擬（全部是假資料，只有大樓外框是真的）。瀏覽器和 node 共用。
var SIM = (function () {
  const STEP = 5, N = 288, EXT = 8000, ZONE = 6000, AP_MBPS = 200;
  const bump = (h, m, w) => Math.exp(-(((h - m) / w) ** 2));
  // 各類大樓一天的人潮比例（0–1）
  const CURVE = {
    class: h => Math.min(1, bump(h, 10.3, 1.7) + bump(h, 14.8, 2.1) + .3 * bump(h, 19.5, 1.6)),
    lab: h => Math.min(1, .8 * bump(h, 10.8, 2) + bump(h, 15.5, 2.8) + .5 * bump(h, 20.5, 2.2) + .05),
    library: h => Math.min(1, .6 * bump(h, 11.5, 2) + .8 * bump(h, 15.5, 2.5) + .7 * bump(h, 19.5, 2)),
    gym: h => Math.min(1, .3 * bump(h, 11, 2) + .5 * bump(h, 16, 1.8) + .8 * bump(h, 19.5, 1.6)),
    office: h => Math.min(1, bump(h, 10.2, 1.7) + bump(h, 15, 2.1))
  };
  const DENSITY = { class: 1, lab: .7, library: .8, gym: .35, office: .45 };
  // 假設這幾棟的線路比較粗（虛構）
  const BIG = { '資訊電機館': 10000, '體育館': 5000, '逢甲大學圖書館': 2000 };
  const PEAK_PEOPLE = 11000, WIFI_PER = .45, WIRED_PER = { class: .06, lab: .4, library: .1, gym: .03, office: .35 };
  const SCENES = {
    normal: { name: '平常日', tip: '上午和下午各一波上課人潮。' },
    exam: { name: '考試週', tip: '圖書館塞滿人，晚上也不散。' },
    event: { name: '體育館活動', tip: '晚上幾千人擠進體育館，一起上傳影片。' },
    backup: { name: '白天大備份', tip: '資訊電機館有人在上班時間跑大量備份。' }
  };
  function build(campus) {
    const list = campus.buildings.filter(b => b.type !== 'none');
    const sum = list.reduce((s, b) => s + b.area * b.levels * DENSITY[b.type], 0);
    const xs = list.map(b => b.c[0]).sort((a, b) => a - b), cut = xs[Math.floor(xs.length / 2)];
    return list.map(b => {
      const people = Math.max(30, Math.round(PEAK_PEOPLE * b.area * b.levels * DENSITY[b.type] / sum / 10) * 10);
      const peak = people * (WIFI_PER + WIRED_PER[b.type]);
      const link = BIG[b.name] || [1000, 2000, 5000, 10000].find(v => v >= peak * 1.3) || 10000;
      return { id: b.id, name: b.name, type: b.type, people, link, aps: Math.max(3, Math.ceil(people / 40)), zone: b.c[0] < cut ? 0 : b.c[1] > 0 ? 1 : 2 };
    });
  }
  function demand(b, step, scene) {
    const h = step * STEP / 60;
    let p = b.people * CURVE[b.type](h), per = WIFI_PER, wired = b.people * WIRED_PER[b.type] * (.15 + .85 * CURVE[b.type](h));
    if (scene === 'exam') {
      if (b.type === 'library') p = b.people * Math.min(2, 1.8 * CURVE.library(h) + 1.5 * bump(h, 21, 3));
      else p *= 1.15;
      per *= 1.2;
    }
    if (scene === 'event' && b.name === '體育館') { const e = Math.min(1, 1.3 * bump(h, 19.5, 1.5)); p += 4500 * e; per += .5 * e; }
    if (scene === 'backup' && b.name === '資訊電機館') wired += 4000 * Math.min(1, 1.4 * bump(h, 13.5, 3.5));
    const wob = 1 + .05 * Math.sin(step * .9 + b.people) + .03 * Math.sin(step * .37 + b.link + b.aps);
    return { people: Math.round(p), wifi: p * per * wob, wired: wired * wob };
  }
  // 排隊延遲：越接近滿載越慢，超載後持續惡化
  const queue = u => u < .975 ? 2 * u / (1 - u) : 80 + 100 * Math.min(1, Math.max(0, u - .975));
  // caps：每棟的限速比例（0.05–1，占該棟線路）
  function at(net, step, scene, caps) {
    const rows = net.map(b => {
      const d = demand(b, step, scene), wcap = b.aps * AP_MBPS, limit = b.link * (caps[b.id] ?? 1);
      const wifiOut = Math.min(d.wifi, wcap), offered = wifiOut + d.wired;
      return { b, people: d.people, need: d.wifi + d.wired, wifi: d.wifi, wired: d.wired, limit, uWifi: d.wifi / wcap, uLink: offered / limit, out: Math.min(offered, limit) };
    });
    const zones = [0, 1, 2].map(z => { const v = rows.filter(r => r.b.zone === z).reduce((s, r) => s + r.out, 0); return { in: v, u: v / ZONE, out: Math.min(v, ZONE) }; });
    const extIn = zones.reduce((s, z) => s + z.out, 0), ext = { in: extIn, u: extIn / EXT, out: Math.min(extIn, EXT) };
    let bad = 0, people = 0;
    for (const r of rows) {
      const z = zones[r.b.zone];
      r.got = r.out * (z.in ? z.out / z.in : 1) * (extIn ? ext.out / extIn : 1);
      r.sat = r.need ? r.got / r.need : 1;
      r.ms = 5 + queue(r.uWifi) + queue(r.uLink) + queue(z.u) + queue(ext.u);
      r.bad = r.people > 0 && (r.sat < .9 || r.ms > 60);
      const hops = [['無線 AP', r.uWifi], [(caps[r.b.id] ?? 1) < 1 ? '你設的限速' : '大樓線路', r.uLink], ['區域線路', z.u], ['對外線路', ext.u]];
      r.neck = hops.reduce((a, c) => c[1] > a[1] ? c : a);
      people += r.people; if (r.bad) bad += r.people;
    }
    return { rows, zones, ext, people, bad };
  }
  // 一整天：不順人時 = 網路不順的人數 × 持續時間
  function day(net, scene, caps) {
    const ext = [], bad = []; let hours = 0;
    for (let i = 0; i < N; i++) { const s = at(net, i, scene, caps); ext.push(s.ext.u); bad.push(s.bad); hours += s.bad * STEP / 60; }
    return { ext, bad, hours: Math.round(hours) };
  }
  return { STEP, N, EXT, ZONE, SCENES, build, at, day };
})();
if (typeof module !== 'undefined') module.exports = SIM;
