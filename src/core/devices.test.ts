import { describe, expect, it } from 'vitest';
import { aliasForUnit, portLabel, splitPort } from './devices';
import { builtInProfiles } from '../profiles';

const mpk = builtInProfiles.find((p) => p.name === 'Akai MPK mini IV');

describe('splitPort', () => {
  it('treats a plain name as the main port', () => {
    expect(splitPort('APC40 mkII', builtInProfiles)).toEqual({ unit: 'APC40 mkII', port: 1 });
    expect(splitPort('MPK mini IV', builtInProfiles)).toEqual({ unit: 'MPK mini IV', port: 1 });
  });
  it("groups Windows' extra ports under their controller, for any device", () => {
    expect(splitPort('MIDIIN2 (MPK mini IV)', builtInProfiles)).toEqual({ unit: 'MPK mini IV', port: 2 });
    expect(splitPort('MIDIIN4 (Some Synth)', builtInProfiles)).toEqual({ unit: 'Some Synth', port: 4 });
  });
  it('uses profile port names for Windows MIDI Services / macOS naming', () => {
    expect(splitPort('MPK Mini IV MIDI Port', builtInProfiles)).toEqual({ unit: 'MPK Mini IV', port: 1 });
    expect(splitPort('MPK Mini IV DAW Port', builtInProfiles)).toEqual({ unit: 'MPK Mini IV', port: 2 });
    expect(splitPort('MPK Mini IV Software Control Port', builtInProfiles)).toEqual({ unit: 'MPK Mini IV', port: 4 });
  });
});

describe('portLabel', () => {
  it('names profile ports and numbers the rest', () => {
    expect(portLabel(2, mpk)).toBe('DAW');
    expect(portLabel(3, undefined)).toBe('Port 3');
  });
});

describe('aliasForUnit', () => {
  const devices = { mpk: { match: 'MPK mini IV' }, apc: { match: 'APC40 mkII' }, apc2: { match: 'APC40' } };
  it('matches the exact name first', () => {
    expect(aliasForUnit(devices, 'MPK mini IV', ['MPK mini IV'])).toBe('mpk');
    expect(aliasForUnit(devices, 'APC40 mkII', ['APC40 mkII', 'APC40'])).toBe('apc');
  });
  it('follows a renamed device when the saved name is not connected', () => {
    expect(aliasForUnit({ apc: { match: 'APC40 mkII' } }, '2- APC40 mkII', ['2- APC40 mkII'])).toBe('apc');
  });
  it("doesn't let one controller claim another that is connected", () => {
    expect(aliasForUnit({ apc2: { match: 'APC40' } }, 'APC40 mkII', ['APC40 mkII', 'APC40'])).toBeUndefined();
  });
});
