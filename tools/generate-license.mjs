#!/usr/bin/env node
/**
 * Seller-only offline license generator (Ed25519).
 * Reads private key from tools/license-private.key (gitignored).
 * Usage: node tools/generate-license.mjs LL-XXXX-XXXX
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as ed from '@noble/ed25519';
import { sha512 } from '@noble/hashes/sha512';

ed.etc.sha512Sync = (...messages) => sha512(ed.etc.concatBytes(...messages));

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const keyPath = path.join(__dirname, 'license-private.key');

function encodeBase32(bytes) {
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

const deviceId = process.argv[2]?.trim().toUpperCase();
if (!deviceId) {
  console.error('Usage: node tools/generate-license.mjs <DEVICE_ID>');
  process.exit(1);
}

if (!fs.existsSync(keyPath)) {
  console.error(`Private key not found at ${keyPath}`);
  process.exit(1);
}

const privHex = fs.readFileSync(keyPath, 'utf8').trim();
const privBytes = Uint8Array.from(Buffer.from(privHex, 'hex'));
const message = new TextEncoder().encode(`LACILOKA:V2:${deviceId}`);
const sig = ed.sign(message, privBytes);
const code = `LL2-${encodeBase32(sig)}`;

console.log(`Device ID      : ${deviceId}`);
console.log(`Activation Code: ${code}`);
