import * as Crypto from 'expo-crypto';
import { PIN_LENGTH } from '../constants/config';
import { sha256HexSync } from './licenseService';

const PIN_DOMAIN_SALT_V2 = 'LACILOKA_PIN_V2:';
const LEGACY_PIN_DOMAIN_SALT = 'laciloka-pin:';
const RECOVERY_DOMAIN_SALT_V1 = 'LACILOKA_RECOVERY_V1:';

// 32-character unambiguous Crockford-like alphabet (omits O, 0, I, 1)
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const RECOVERY_RAW_LENGTH = 8;

async function sha256HexAsync(payload: string): Promise<string> {
  try {
    const digest = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      payload
    );
    if (digest && digest.length === 64) {
      return digest.toUpperCase();
    }
  } catch {
    // Fallback to pure JS SHA-256 on non-HTTPS Web contexts where WebCrypto is unavailable
  }
  return sha256HexSync(payload);
}

export function isValidSixDigitPin(pin: string): boolean {
  return new RegExp(`^\\d{${PIN_LENGTH}}$`).test(pin);
}

export async function hashPin(pin: string): Promise<string> {
  const cleanPin = pin.trim();
  return sha256HexAsync(`${PIN_DOMAIN_SALT_V2}${cleanPin}`);
}

export async function verifyPinCode(
  pin: string,
  storedHash: string | null | undefined
): Promise<boolean> {
  if (!storedHash || !pin) return false;
  const target = storedHash.trim().toUpperCase();
  if (!target) return false;

  const v2Hash = await hashPin(pin);
  if (v2Hash === target) {
    return true;
  }

  // Backward-compatible verification for existing databases using legacy v1 PIN hashes
  const legacyHash = await sha256HexAsync(`${LEGACY_PIN_DOMAIN_SALT}${pin.trim()}`);
  return legacyHash === target;
}

export function normalizeRecoveryCode(code: string): string {
  return code.replace(/[\s-]+/g, '').toUpperCase();
}

export function generateRecoveryCode(): string {
  let raw = '';
  try {
    const bytes = Crypto.getRandomBytes(RECOVERY_RAW_LENGTH);
    for (let i = 0; i < RECOVERY_RAW_LENGTH; i++) {
      raw += RECOVERY_ALPHABET[bytes[i] & 31];
    }
  } catch {
    for (let i = 0; i < RECOVERY_RAW_LENGTH; i++) {
      raw += RECOVERY_ALPHABET[Math.floor(Math.random() * RECOVERY_ALPHABET.length)];
    }
  }
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
}

export async function hashRecoveryCode(code: string): Promise<string> {
  const normalized = normalizeRecoveryCode(code);
  return sha256HexAsync(`${RECOVERY_DOMAIN_SALT_V1}${normalized}`);
}

export async function verifyRecoveryCode(
  inputCode: string,
  storedHash: string | null | undefined
): Promise<boolean> {
  if (!storedHash) return false;
  const normalized = normalizeRecoveryCode(inputCode);
  if (normalized.length !== RECOVERY_RAW_LENGTH) return false;

  const candidate = await hashRecoveryCode(normalized);
  return candidate === storedHash.trim().toUpperCase();
}
