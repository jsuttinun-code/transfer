import { put, list } from '@vercel/blob';

// เลขล่าสุดที่ใช้ไปแล้วในสมุดคุมกระดาษ (ตามรูป: 10261220) — แก้ได้ รูปแบบ "สาขา-ปีเดือน": เลขล่าสุด
const FLOOR = { '10-2612': 20 };

const pad = (n) => String(n).padStart(2, '0');
const opt = { access: 'public', addRandomSuffix: false, contentType: 'application/json', cacheControlMaxAge: 60 };

async function listAll(prefix) {
  let cursor, out = [];
  do { const r = await list({ prefix, cursor, limit: 1000 }); out.push(...r.blobs); cursor = r.cursor; } while (cursor);
  return out;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const a = req.query.a;
  try {
    if (a === 'ping') return res.json({ ok: true });
    if (a === 'log') {
      const bl = (await listAll('req/')).sort((x, y) => y.pathname.localeCompare(x.pathname)).slice(0, 300);
      const docs = await Promise.all(bl.map((b) => fetch(b.url + '?t=' + Date.now()).then((r) => r.json()).catch(() => null)));
      return res.json({ docs: docs.filter(Boolean) });
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
    const b = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};

    if (a === 'issue') {
      const store = String(b.store || ''), d = String(b.date || '');
      if (!/^\d{1,3}$/.test(store) || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return res.status(400).json({ error: 'bad store/date' });
      const yy = d.slice(2, 4), mm = d.slice(5, 7), base = store + yy + mm;
      const existing = (await listAll('req/' + base)).map((x) => Number(x.pathname.slice(4 + base.length).replace('.json', ''))).filter(Number.isFinite);
      let n = Math.max(FLOOR[`${store}-${yy}${mm}`] || 0, ...existing, 0) + 1;
      for (let i = 0; i < 50; i++, n++) {
        const no = base + pad(n);
        try {
          await put(`req/${no}.json`, JSON.stringify({ ...b, no, status: 'active', created: Date.now(), updated: Date.now() }), { ...opt, allowOverwrite: false });
          return res.json({ no });
        } catch (e) {
          if (!/already exists/i.test(String(e.message))) throw e;   // เลขนี้มีคนใช้แล้ว → ลองเลขถัดไป
        }
      }
      return res.status(503).json({ error: 'busy' });
    }
    if (a === 'save') {
      if (!/^\d{6,12}$/.test(String(b.no))) return res.status(400).json({ error: 'bad no' });
      await put(`req/${b.no}.json`, JSON.stringify({ ...b, updated: Date.now() }), { ...opt, allowOverwrite: true });
      return res.json({ ok: true });
    }
    return res.status(404).json({ error: 'unknown action' });
  } catch (e) {
    return res.status(500).json({ error: String(e.message || e) });
  }
}
