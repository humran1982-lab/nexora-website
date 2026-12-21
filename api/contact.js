// Receives the "Request a demo" form and emails it to the sales inbox through Brevo.
// Needs one environment variable in Vercel: BREVO_API_KEY (a Brevo v3 API key).
// Optional: CONTACT_TO and CONTACT_FROM (both default to sales@nexorahcm.com).

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const line = (v, n) => String(v || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, n);

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'method' });
  }
  const origin = req.headers.origin || '';
  if (origin && !/^https:\/\/([a-z0-9-]+\.)*(nexorahcm\.com|vercel\.app)$/i.test(origin)) {
    return res.status(403).json({ ok: false, error: 'origin' });
  }

  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  b = b || {};

  // Hidden field that only bots fill: pretend success, send nothing.
  if (b.hp) return res.status(200).json({ ok: true });

  const name = line(b.name, 120);
  const company = line(b.company, 160);
  const phone = line(b.phone, 40);
  const email = line(b.email, 160);
  const employees = line(b.employees, 10);
  const message = String(b.message || '').trim().slice(0, 2000);
  const lang = b.lang === 'en' ? 'English' : 'العربية';

  if (!name || (!phone && !email)) return res.status(400).json({ ok: false, error: 'missing' });
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ ok: false, error: 'email' });

  const key = process.env.BREVO_API_KEY;
  if (!key) return res.status(500).json({ ok: false, error: 'not_configured' });
  const to = process.env.CONTACT_TO || 'sales@nexorahcm.com';
  const from = process.env.CONTACT_FROM || 'sales@nexorahcm.com';

  const rows = [['Name', name], ['Company', company], ['Phone', phone], ['Email', email], ['Employees', employees], ['Site language', lang], ['Message', message]].filter((r) => r[1]);
  const textContent = rows.map((r) => r[0] + ': ' + r[1]).join('\n');
  const htmlContent = '<h3>New Nexora demo request</h3><table cellpadding="6" style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:14px">' +
    rows.map((r) => '<tr><td style="color:#555;vertical-align:top"><b>' + esc(r[0]) + '</b></td><td style="white-space:pre-wrap">' + esc(r[1]) + '</td></tr>').join('') + '</table>';

  try {
    const r = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': key, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: { name: 'Nexora Website', email: from },
        to: [{ email: to }],
        replyTo: email ? { email, name } : undefined,
        subject: 'Nexora demo request: ' + name + (company ? ' (' + company + ')' : ''),
        htmlContent,
        textContent,
      }),
    });
    if (!r.ok) return res.status(502).json({ ok: false, error: 'mail' });
    return res.status(200).json({ ok: true });
  } catch (e) {
    return res.status(502).json({ ok: false, error: 'mail' });
  }
};
