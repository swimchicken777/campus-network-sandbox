// 檢查後端給的資料格式。用法：node tools/check-status.js 檔案.json（或 http 網址）
const fs = require('fs'), L = require('../data/layout.js'), M = require('../mock-status.js');
function check(s) {
  const err = [], warn = [], { hosts, devices } = M.ids(L), H = new Set(hosts.map(h => h.id)), D = new Map(devices.map(d => [d.id, d]));
  if (!s || typeof s !== 'object') return { err: ['最外層要是一個物件'], warn };
  if (isNaN(Date.parse(s.updatedAt))) err.push('updatedAt 要是 ISO 時間，例如 2027-01-04T10:00:00+08:00');
  const num = (id, o, k, max) => { if (o[k] !== undefined && !(typeof o[k] === 'number' && o[k] >= 0 && o[k] <= max)) err.push(`${id}.${k} 要是 0–${max} 的數字，收到 ${JSON.stringify(o[k])}`); };
  for (const part of ['hosts', 'devices']) { if (!s[part] || typeof s[part] !== 'object') { err.push(`缺少 ${part}`); continue; }
    for (const [id, o] of Object.entries(s[part])) { if (!(part === 'hosts' ? H : D).has(id)) { warn.push(`版面裡沒有 ${id}，畫面不會顯示`); continue; }
      if (typeof o?.up !== 'boolean') { err.push(`${id}.up 要是 true 或 false`); continue; }
      for (const k of ['speedMbps', 'inMbps', 'outMbps']) num(id, o, k, 1e6); for (const k of ['cpuPct', 'diskPct']) num(id, o, k, 100); num(id, o, 'ioMBps', 1e6); num(id, o, 'clients', 1e5); } }
  const miss = [...H].filter(i => !s.hosts?.[i]).length + [...D.keys()].filter(i => !s.devices?.[i]).length; if (miss) warn.push(`${miss} 個項目沒有資料，畫面會顯示成灰色`);
  return { err, warn };
}
module.exports = check;
if (require.main === module) (async () => { const a = process.argv[2] || 'data/status-example.json', s = /^https?:/.test(a) ? await (await fetch(a)).json() : JSON.parse(fs.readFileSync(a, 'utf8')), r = check(s); r.warn.slice(0, 20).forEach(w => console.log('注意', w)); r.err.slice(0, 40).forEach(e => console.log('錯誤', e)); console.log(r.err.length ? `格式有 ${r.err.length} 個錯誤` : '格式正確'); process.exitCode = r.err.length ? 1 : 0; })();
