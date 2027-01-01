#!/usr/bin/env node
/**
 * ICTC Calendar Widget — Commercial Admin License Portal (Zero-dependency Node.js server)
 * Run: node scripts/admin-license-portal.mjs [--port 8787]
 * Issues signed Ed25519 Pro / ICTC Enterprise keys, records a local ledger (.license-ledger.json),
 * and lets IT Admins manage department seats from a clean browser UI.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const portArgIdx = process.argv.indexOf('--port');
const PORT = portArgIdx >= 0 ? Number(process.argv[portArgIdx + 1]) || 8787 : 8787;
const PRIV_PATH = path.resolve('.license-private.pem');
const LEDGER_PATH = path.resolve('.license-ledger.json');

if (!fs.existsSync(PRIV_PATH)) {
  console.error('Missing .license-private.pem. Run: node scripts/generate-license.mjs --init-keys');
  process.exit(1);
}

const privKey = crypto.createPrivateKey(fs.readFileSync(PRIV_PATH, 'utf8'));

function loadLedger() {
  if (!fs.existsSync(LEDGER_PATH)) return [];
  try {
    return JSON.parse(fs.readFileSync(LEDGER_PATH, 'utf8'));
  } catch {
    return [];
  }
}

function saveLedger(rows) {
  fs.writeFileSync(LEDGER_PATH, JSON.stringify(rows, null, 2), 'utf8');
}

function issueKey({ plan, holder, org, days, machineId }) {
  const payload = {
    plan: plan || 'enterprise',
    holder: holder || 'Nhân sự ICTC',
    org: org || 'Trung tâm ICTC',
    exp: Number(days) > 0 ? Math.floor(Date.now() / 1000) + Number(days) * 86400 : 0,
    keyId: `K-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    ...(machineId ? { machineId: machineId.trim() } : {}),
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.sign(null, Buffer.from(payloadB64, 'utf8'), privKey).toString('base64url');
  const licenseKey = `ICTC.${payloadB64}.${sig}`;

  const ledger = loadLedger();
  const entry = { ...payload, issuedAt: new Date().toISOString(), licenseKey };
  ledger.unshift(entry);
  saveLedger(ledger);
  return entry;
}

const HTML = `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<title>ICTC Admin License Portal</title>
<style>
  body { font-family: 'Segoe UI', system-ui, sans-serif; background: #F3F8F7; color: #0F172A; margin: 0; padding: 32px; }
  .wrap { max-width: 960px; margin: 0 auto; }
  .card { background: #fff; border: 1px solid #DCE6E5; border-radius: 14px; padding: 20px; margin-bottom: 20px; box-shadow: 0 2px 8px rgba(15,23,42,.05); }
  h1 { margin: 0 0 6px; color: #0D9488; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin: 14px 0; }
  input, select { width: 100%; box-sizing: border-box; padding: 9px 11px; border: 1px solid #CBD5E1; border-radius: 8px; font-size: 13px; }
  button { background: #0D9488; color: #fff; border: none; padding: 10px 18px; border-radius: 8px; font-weight: 600; cursor: pointer; }
  button:hover { background: #0F766E; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #E2E8F0; }
  .key { font-family: monospace; font-size: 11px; word-break: break-all; background: #F8FAFC; padding: 6px; border-radius: 6px; }
</style>
</head>
<body>
<div class="wrap">
  <div class="card">
    <h1>ICTC Admin License Portal</h1>
    <p style="margin:0;color:#475569;font-size:13px">Cấp phát & quản lý mã bản quyền Ed25519 cho ICTC Calendar Widget v2.0</p>
    <div class="grid">
      <div><label style="font-size:11px">Gói bản quyền</label><select id="plan"><option value="enterprise">ICTC Enterprise</option><option value="pro">Pro</option></select></div>
      <div><label style="font-size:11px">Họ tên / Chủ sở hữu</label><input id="holder" placeholder="Nguyễn Văn A" /></div>
      <div><label style="font-size:11px">Đơn vị / Phòng ban</label><input id="org" value="Trung tâm ICTC" /></div>
      <div><label style="font-size:11px">Thời hạn (ngày, 0=vĩnh viễn)</label><input id="days" type="number" value="365" /></div>
      <div><label style="font-size:11px">Machine ID (tùy chọn)</label><input id="machineId" placeholder="ICTC-XX-YY-ZZ" /></div>
    </div>
    <button onclick="issue()">Cấp mã bản quyền mới</button>
    <div id="out" style="margin-top:12px"></div>
  </div>
  <div class="card">
    <h2 style="margin:0 0 12px;font-size:16px">Sổ cấp phát bản quyền (.license-ledger.json)</h2>
    <table><thead><tr><th>Key ID</th><th>Gói</th><th>Chủ sở hữu</th><th>Đơn vị</th><th>Mã bản quyền</th></tr></thead><tbody id="rows"></tbody></table>
  </div>
</div>
<script>
async function load() {
  const rows = await fetch('/api/ledger').then(r => r.json());
  document.getElementById('rows').innerHTML = rows.map(r =>
    '<tr><td><b>'+r.keyId+'</b></td><td>'+r.plan.toUpperCase()+'</td><td>'+r.holder+'</td><td>'+r.org+'</td><td><div class="key">'+r.licenseKey+'</div></td></tr>'
  ).join('');
}
async function issue() {
  const body = {
    plan: document.getElementById('plan').value,
    holder: document.getElementById('holder').value,
    org: document.getElementById('org').value,
    days: Number(document.getElementById('days').value),
    machineId: document.getElementById('machineId').value,
  };
  const res = await fetch('/api/issue', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(body) }).then(r => r.json());
  document.getElementById('out').innerHTML = '<div class="key"><b>Đã cấp ' + res.keyId + ':</b><br/>' + res.licenseKey + '</div>';
  load();
}
load();
</script>
</body>
</html>`;

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(HTML);
    return;
  }
  if (req.method === 'GET' && req.url === '/api/ledger') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(loadLedger()));
    return;
  }
  if (req.method === 'POST' && req.url === '/api/issue') {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      try {
        const entry = issueKey(JSON.parse(raw || '{}'));
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(entry));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: String(err) }));
      }
    });
    return;
  }
  res.writeHead(404);
  res.end('Not found');
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`ICTC Admin License Portal running at http://127.0.0.1:${PORT}`);
});
