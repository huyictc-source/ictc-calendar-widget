#!/usr/bin/env node
/**
 * ICTC Calendar Widget — Commercial Ed25519 License Key Generator CLI
 *
 * Usage:
 *   node scripts/generate-license.mjs --init-keys
 *   node scripts/generate-license.mjs --plan enterprise --holder "Nguyen Van A" --org "Trung tam ICTC" --days 365 [--machine ICTC-XX-YY-ZZ]
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const getArg = (flag, fallback = '') => {
  const i = args.indexOf(flag);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

if (args.includes('--help') || args.length === 0) {
  console.log(`ICTC Calendar Widget — License Keygen CLI (Ed25519)

Commands:
  --init-keys                 Generate Ed25519 keypair (.license-private.pem + base64 pubkey)
  --plan <pro|enterprise>     License tier
  --holder "<Name>"           License holder name
  --org "<Organization>"      Organization name (shown in Enterprise header)
  --days <number>             Validity in days (0 = perpetual, default 365)
  --machine <ICTC-XX-YY-ZZ>   Optional machine binding ID
  --privkey <path>            Path to Ed25519 private PEM (default: .license-private.pem)
`);
  process.exit(0);
}

const privPath = path.resolve(getArg('--privkey', '.license-private.pem'));

if (args.includes('--init-keys')) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const privPem = privateKey.export({ type: 'pkcs8', format: 'pem' });
  const spkiDer = publicKey.export({ type: 'spki', format: 'der' });
  const rawPub = spkiDer.subarray(spkiDer.length - 32);
  const pubB64 = rawPub.toString('base64');
  fs.writeFileSync(privPath, privPem, { mode: 0o600 });
  console.log(`Private key saved to: ${privPath} (KEEP SECRET — gitignored)`);
  console.log(`Embed this in src-tauri/src/license.rs EMBEDDED_PUBKEY_B64:\n${pubB64}`);
  process.exit(0);
}

if (!fs.existsSync(privPath)) {
  console.error(`Private key not found at ${privPath}. Run --init-keys first.`);
  process.exit(1);
}

const plan = getArg('--plan', 'pro');
const holder = getArg('--holder', 'Khách hàng ICTC');
const org = getArg('--org', plan === 'enterprise' ? 'Hệ sinh thái ICTC' : '');
const days = Number(getArg('--days', '365'));
const machineId = getArg('--machine', '') || undefined;

const payload = {
  plan,
  holder,
  org,
  exp: days > 0 ? Math.floor(Date.now() / 1000) + days * 86400 : 0,
  keyId: `K-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
  ...(machineId ? { machineId } : {}),
};

const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
const privKey = crypto.createPrivateKey(fs.readFileSync(privPath, 'utf8'));
const sig = crypto.sign(null, Buffer.from(payloadB64, 'utf8'), privKey).toString('base64url');

console.log(`ICTC.${payloadB64}.${sig}`);
