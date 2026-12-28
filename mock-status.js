// 假的即時狀態。格式跟後端要給的一模一樣，見 docs/後端資料格式.md
var MOCK = (function () {
  const pad = n => String(n).padStart(2, '0');
  function ids(layout) { const hosts = [], devices = []; for (const f of layout.floors) { for (const r of f.rooms) if (r.seats) for (let i = 1; i <= r.seats.cols * r.seats.rows; i++) hosts.push({ id: `${r.id}-${pad(i)}`, room: r, level: f.level }); for (const d of f.devices) devices.push({ ...d, level: f.level }); } return { hosts, devices }; }
  const rnd = (s, k) => { let h = 2166136261 ^ k; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 13; h = Math.imul(h, 1540483477); return ((h ^ h >>> 15) >>> 0) / 4294967296; };
  function make(layout, t, now = new Date()) {
    const { hosts, devices } = ids(layout), out = { updatedAt: now.toISOString(), devices: {}, hosts: {} }, sum = {}, r1 = v => Math.round(v * 10) / 10;
    for (const { id, room, level } of hosts) {
      const srv = room.type === 'server', busy = room.id === '3F-06' ? 1 : room.id === '2F-10' ? .55 : .12, a = rnd(id, 1), wave = .75 + .25 * Math.sin(t / 5 + a * 20);
      if (rnd(id, 2) < (srv ? .03 : .04)) { out.hosts[id] = { up: false }; continue; }
      if (rnd(id, 3) < .015) continue; // 後端沒給 = 沒有資料
      const inM = (srv ? 260 * a * a : 950 * busy * (.35 + .65 * a)) * wave, h = { up: true, speedMbps: 1000, inMbps: r1(inM), outMbps: r1(inM * (srv ? 1.6 : .12)) };
      if (srv || rnd(id, 4) > .3) Object.assign(h, { cpuPct: Math.round(Math.min(99, (srv ? 20 + 70 * rnd(id, 5) : 6 + 80 * busy * rnd(id, 5)) * wave)), diskPct: Math.round(25 + 72 * rnd(id, 6) ** 1.4), ioMBps: r1((srv ? 180 : 40) * rnd(id, 7) * wave) });
      out.hosts[id] = h; sum[level] = (sum[level] || 0) + h.inMbps + h.outMbps;
    }
    for (const d of devices) { const down = d.id === 'ap-4f-6'; if (d.type === 'switch') { const v = (sum[d.level] || 0) + 300, s = 20000; out.devices[d.id] = { up: true, speedMbps: s, inMbps: r1(v * .6), outMbps: r1(v * .4) }; } else out.devices[d.id] = down ? { up: false } : { up: true, clients: Math.round(5 + 45 * rnd(d.id, 1) * (.8 + .2 * Math.sin(t / 7 + d.x))) }; }
    return out;
  }
  return { ids, make };
})();
if (typeof module !== 'undefined') module.exports = MOCK;
