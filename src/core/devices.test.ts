import { describe, expect, it } from 'vitest';
import { aliasForPort } from './devices';

const devices = { mpk: { match: 'MPK mini IV' }, apc: { match: 'APC40 mkII' } };

describe('aliasForPort', () => {
  it('matches the exact port name', () => {
    expect(aliasForPort(devices, 'MPK mini IV', ['MPK mini IV'])).toBe('mpk');
  });
  it("doesn't give a unit's other ports the main port's mappings", () => {
    const ports = ['MPK mini IV', 'MIDIIN2 (MPK mini IV)', 'MIDIIN3 (MPK mini IV)'];
    expect(aliasForPort(devices, 'MIDIIN2 (MPK mini IV)', ports)).toBeUndefined();
    expect(aliasForPort(devices, 'MIDIIN3 (MPK mini IV)', ports)).toBeUndefined();
  });
  it('still follows a renamed port when the saved name is not connected', () => {
    expect(aliasForPort(devices, '2- APC40 mkII', ['2- APC40 mkII'])).toBe('apc');
  });
});
