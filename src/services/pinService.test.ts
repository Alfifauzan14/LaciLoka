import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  digestStringAsync: async () => {
    throw new Error('force pure-js fallback');
  },
}));

import {
  generateRecoveryCode,
  hashPin,
  hashRecoveryCode,
  isValidSixDigitPin,
  verifyPinCode,
  verifyRecoveryCode,
} from './pinService';

describe('pinService', () => {
  it('validates 6-digit PIN format', () => {
    expect(isValidSixDigitPin('123456')).toBe(true);
    expect(isValidSixDigitPin('12345')).toBe(false);
    expect(isValidSixDigitPin('12345a')).toBe(false);
  });

  it('hashes and verifies PIN codes offline', async () => {
    const hash = await hashPin('654321');
    expect(await verifyPinCode('654321', hash)).toBe(true);
    expect(await verifyPinCode('123456', hash)).toBe(false);
    expect(await verifyPinCode('654321', null)).toBe(false);
  });

  it('generates, hashes, and verifies 8-character recovery codes', async () => {
    const code = generateRecoveryCode();
    expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    const hash = await hashRecoveryCode(code);
    expect(await verifyRecoveryCode(code, hash)).toBe(true);
    expect(await verifyRecoveryCode(code.toLowerCase().replace('-', ''), hash)).toBe(true);
    expect(await verifyRecoveryCode('AAAA-BBBB', hash)).toBe(false);
  });
});
