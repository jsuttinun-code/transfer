// ออกเลขที่ / บันทึก / สมุดคุม — เก็บใน Redis (Upstash) ที่ต่อกับโปรเจกต์ Vercel
// ต้องมีตัวแปร KV_REST_API_URL และ KV_REST_API_TOKEN (Vercel ใส่ให้เมื่อต่อ Redis กับโปรเจกต์)

// เลขล่าสุดที่ใช้ไปแล้วในสมุดคุมกระดาษ รูปแบบ "สาขา-ปีเดือน": เลขล่าสุด (ใช้ตอนเริ่มนับเดือนนั้นเท่านั้น)
const FLOOR = { '10-2612': 20 };

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const pad = (n) => String(n).padStart(2, '0');

async function redis(cmds) {
  if (!URL_ || !TOKEN) throw new Error('ยังไม่ได้ต่อ Redis กับโปรเจกต์ (ไม่มี KV_REST_API_URL / KV_REST_API_TOKEN)');
  const r = await fetch(URL_ + '/pipeline', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmds),
  });
  if (!r.ok) throw new Error('redis http ' + r.status);
  const j = await r.json();
  const bad = j.find((x) => x.error);
  if (bad) throw new Error(bad.error);
  return j.map((x) => x.result);
}

async function saveDoc(doc) {
  await redis([['SET', 'req:' + doc.no, JSON.stringify(doc)], ['ZADD', 'reqidx', Number(doc.no), doc.no]]);
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const a = req.query.a;
  try {
    if (a === 'ping') return res.json({ ok: true, redis: Boolean(URL_ && TOKEN) });
    if (a === 'log') {
      const [ids] = await redis([['ZREVRANGE', 'reqidx', 0, 299]]);
      if (!ids.length) return res.json({ docs: [] });
      const [vals] = await redis([['MGET', ...ids.map((i) => 'req:' + i)]]);
      return res.json({ docs: vals.filter(Boolean).map((v) => JSON.parse(v)) });
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
    const b = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};

    if (a === 'issue') {
      const store = String(b.store || ''), d = String(b.date || '');
      if (!/^\d{1,3}$/.test(store) || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return res.status(400).json({ error: 'bad store/date' });
      const yy = d.slice(2, 4), mm = d.slice(5, 7), base = store + yy + mm, key = 'seq:' + base;
      // SET NX ตั้งเลขเริ่มต้นครั้งแรกของเดือน แล้ว INCR (atomic — หลายคนกดพร้อมกันก็ไม่ซ้ำ)
      const out = await redis([['SET', key, FLOOR[`${store}-${yy}${mm}`] || 0, 'NX'], ['INCR', key]]);
      const no = base + pad(out[1]);
      await saveDoc({ ...b, no, status: 'active', created: Date.now(), updated: Date.now() });
      return res.json({ no });
    }
    if (a === 'save') {
      if (!/^\d{6,12}$/.test(String(b.no))) return res.status(400).json({ error: 'bad no' });
      await saveDoc({ ...b, updated: Date.now() });
      return res.json({ ok: true });
    }
    return res.status(404).json({ error: 'unknown action' });
  } catch (e) {
    return res.status(500).json({ error: String(e.message || e) });
  }
}
