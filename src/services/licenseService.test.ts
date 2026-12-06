import * as ed from '@noble/ed25519';
import { sha512 } from '@noble/hashes/sha512';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../db/database', async () => {
  return await import('../db/database.web');
});

import {
  buildLicenseMessage,
  encodeBase32,
  hashPin,
  verifyActivationCode,
  verifyPinCode,
} from './licenseService';

ed.etc.sha512Sync = (...messages: Uint8Array[]) => sha512(ed.etc.concatBytes(...messages));

function signForTest(deviceId: string, privKey: Uint8Array): string {
  const sig = ed.sign(buildLicenseMessage(deviceId), privKey);
  return `LL2-${encodeBase32(sig)}`;
}

describe('licenseService (Ed25519)', () => {
  const privKey = ed.utils.randomPrivateKey();
  const pubKeyHex = Buffer.from(ed.getPublicKey(privKey)).toString('hex');

  it('accepts valid Ed25519 activation code for matching Device ID', async () => {
    const code = signForTest('LL-ABCD-1234', privKey);
    expect(await verifyActivationCode('LL-ABCD-1234', code, pubKeyHex)).toBe(true);
    // Tolerates whitespace, hyphens, and lowercase paste from chat apps.
    expect(await verifyActivationCode('ll-abcd-1234', `  ${code.toLowerCase()}  `, pubKeyHex)).toBe(
      true
    );
  });

  it('rejects forged, tampered, wrong-device, or legacy 12-char codes', async () => {
    const code = signForTest('LL-ABCD-1234', privKey);
    const tampered =
      code.slice(0, -1) + (code.endsWith('A') ? 'B' : 'A');

    expect(await verifyActivationCode('LL-ABCD-1234', tampered, pubKeyHex)).toBe(false);
    expect(await verifyActivationCode('LL-WXYZ-9999', code, pubKeyHex)).toBe(false);
    expect(await verifyActivationCode('LL-ABCD-1234', 'A1B2-C3D4-E5F6', pubKeyHex)).toBe(false);
  });

  it('hashes and verifies PIN codes consistently', async () => {
    const hash = await hashPin('123456');
    expect(await verifyPinCode('123456', hash)).toBe(true);
    expect(await verifyPinCode('654321', hash)).toBe(false);
    expect(await verifyPinCode('123456', null)).toBe(false);
  });
});
