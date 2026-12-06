import * as ed from '@noble/ed25519';
import { sha512 } from '@noble/hashes/sha512';
import { getSettings, updateSettings } from '../db/repositories/settingsRepo';
import type { StoreSettings } from '../types/models';

// Enable synchronous Ed25519 verification in Hermes/Android and non-HTTPS Web.
ed.etc.sha512Sync = (...messages: Uint8Array[]) => sha512(ed.etc.concatBytes(...messages));

// Ed25519 public key only — safe in public repositories and APKs.
export const LICENSE_PUBLIC_KEY_HEX =
  '01c49bd1a7816b790bdf8197b9bfd4ad277aa731108f8b3850d804a764402905';

const LICENSE_PREFIX = 'LL2';
const LICENSE_DOMAIN = 'LACILOKA:V2:';
const ALPHANUM = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function utf8ToBytes(input: string): Uint8Array {
  const bytes: number[] = [];
  for (let i = 0; i < input.length; i++) {
    let code = input.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < input.length) {
      const next = input.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        code = ((code - 0xd800) << 10) + (next - 0xdc00) + 0x10000;
        i++;
      }
    }
    if (code <= 0x7f) {
      bytes.push(code);
    } else if (code <= 0x7ff) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code <= 0xffff) {
      bytes.push(
        0xe0 | (code >> 12),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f)
      );
    } else {
      bytes.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f)
      );
    }
  }
  return new Uint8Array(bytes);
}

function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

export function encodeBase32(bytes: Uint8Array): string {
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

export function decodeBase32(input: string): Uint8Array | null {
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (let i = 0; i < input.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(input[i]);
    if (idx === -1) return null;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

function rotr(value: number, shift: number): number {
  return (value >>> shift) | (value << (32 - shift));
}

function sha256Bytes(data: Uint8Array): Uint8Array {
  const bitLen = data.length * 8;
  const paddedLen = Math.ceil((data.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(data);
  padded[data.length] = 0x80;

  const view = new DataView(padded.buffer);
  const highBits = Math.floor(bitLen / 0x100000000);
  const lowBits = bitLen >>> 0;
  view.setUint32(paddedLen - 8, highBits, false);
  view.setUint32(paddedLen - 4, lowBits, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + s1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (s0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, h0, false);
  outView.setUint32(4, h1, false);
  outView.setUint32(8, h2, false);
  outView.setUint32(12, h3, false);
  outView.setUint32(16, h4, false);
  outView.setUint32(20, h5, false);
  outView.setUint32(24, h6, false);
  outView.setUint32(28, h7, false);
  return out;
}

function bytesToHexUpper(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex.toUpperCase();
}

export function sha256HexSync(payload: string): string {
  return bytesToHexUpper(sha256Bytes(utf8ToBytes(payload)));
}

function generateRandomDeviceId(): string {
  let chars = '';
  for (let i = 0; i < 8; i++) {
    chars += ALPHANUM[Math.floor(Math.random() * ALPHANUM.length)];
  }
  return `LL-${chars.slice(0, 4)}-${chars.slice(4, 8)}`;
}

export function getOrCreateDeviceId(): string {
  const settings = getSettings();
  if (settings.device_id && settings.device_id.trim().length > 0) {
    return settings.device_id.trim();
  }
  const newId = generateRandomDeviceId();
  updateSettings({ device_id: newId });
  return newId;
}

export function buildLicenseMessage(deviceId: string): Uint8Array {
  return utf8ToBytes(`${LICENSE_DOMAIN}${deviceId.trim().toUpperCase()}`);
}

export function formatLicenseCode(rawInput: string): string | null {
  const stripped = rawInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const payload = stripped.startsWith(LICENSE_PREFIX)
    ? stripped.slice(LICENSE_PREFIX.length)
    : stripped;
  if (payload.length !== 103) return null;
  return `${LICENSE_PREFIX}-${payload}`;
}

export async function verifyActivationCode(
  deviceId: string,
  code: string,
  publicKeyHex: string = LICENSE_PUBLIC_KEY_HEX
): Promise<boolean> {
  const normalizedDevice = deviceId.trim().toUpperCase();
  if (!normalizedDevice) return false;

  const formatted = formatLicenseCode(code);
  if (!formatted) return false;

  const base32Sig = formatted.slice(LICENSE_PREFIX.length + 1);
  const sigBytes = decodeBase32(base32Sig);
  if (!sigBytes || sigBytes.length !== 64) return false;

  try {
    const pubKeyBytes = hexToBytes(publicKeyHex);
    const msgBytes = buildLicenseMessage(normalizedDevice);
    return ed.verify(sigBytes, msgBytes, pubKeyBytes);
  } catch {
    return false;
  }
}

export const verifyActivationKey = verifyActivationCode;

export async function activateLicense(
  code: string
): Promise<{ ok: boolean; message: string }> {
  const deviceId = getOrCreateDeviceId();
  const valid = await verifyActivationCode(deviceId, code);
  if (!valid) {
    return {
      ok: false,
      message: 'Kode aktivasi tidak valid untuk Device ID ini. Periksa kembali kode Anda.',
    };
  }

  const formattedCode = formatLicenseCode(code) ?? code.trim().toUpperCase();
  updateSettings({
    device_id: deviceId,
    license_key: formattedCode,
    license_status: 'ACTIVE',
  });

  return {
    ok: true,
    message: 'Lisensi berhasil diaktifkan! Semua fitur LaciLoka kini aktif selamanya.',
  };
}

export async function hashPin(pin: string): Promise<string> {
  return sha256HexSync(`laciloka-pin:${pin.trim()}`);
}

export async function verifyPinCode(pin: string, hash: string | null): Promise<boolean> {
  if (!hash) return false;
  const candidate = await hashPin(pin);
  return candidate === hash.toUpperCase();
}

export function isTrialExpired(_settings: StoreSettings, _txCount: number): boolean {
  return false;
}
