import { describe, expect, it } from 'vitest';
import { findControl, findProfile, wantsFeedback, type ControllerProfile } from './profile';
import apc40 from '../../profiles/akai-apc40-mk2.json';
import mpk from '../../profiles/akai-mpk-mini-iv.json';
import { builtInProfiles } from '../profiles';

const profile = apc40 as ControllerProfile;
const mpkProfile = mpk as ControllerProfile;

describe('APC40 mkII profile', () => {
  it('has 122 controls with unique ids and unique MIDI addresses', () => {
    expect(profile.controls).toHaveLength(122);
    expect(new Set(profile.controls.map((c) => c.id)).size).toBe(122);
    const addrs = profile.controls.map((c) => `${c.kind}:${c.channel}:${c.number}`);
    expect(new Set(addrs).size).toBe(addrs.length);
  });
});

describe('MPK mini IV profile', () => {
  it('has 52 controls with unique ids and unique MIDI addresses', () => {
    expect(mpkProfile.controls).toHaveLength(52);
    expect(new Set(mpkProfile.controls.map((c) => c.id)).size).toBe(52);
    const addrs = mpkProfile.controls.map((c) => `${c.kind}:${c.channel}:${c.number}`);
    expect(new Set(addrs).size).toBe(addrs.length);
  });
  it('matches the performance port only, and not the APC40', () => {
    for (const name of ['MPK mini IV', 'MPK Mini IV MIDI Port']) {
      expect(findProfile(builtInProfiles, name)?.name).toBe('Akai MPK mini IV');
    }
    // The other ports reuse addresses (the screen encoder is CC 24 on the DAW port).
    for (const name of ['MIDIIN2 (MPK mini IV)', 'MIDIIN3 (MPK mini IV)', 'MPK Mini IV DAW Port', 'MPK Mini IV Software Control Port']) {
      expect(findProfile(builtInProfiles, name)).toBeUndefined();
    }
    expect(findProfile(builtInProfiles, 'APC40 mkII')?.name).toBe('Akai APC40 mkII');
  });
  it('labels pads and keys', () => {
    expect(findControl(mpkProfile, { kind: 'noteon', channel: 10, number: 36 })?.label).toBe('Pad A1');
    expect(findControl(mpkProfile, { kind: 'noteon', channel: 1, number: 60 })?.label).toBe('Key C4');
    expect(findControl(mpkProfile, { kind: 'cc', channel: 1, number: 31 })?.label).toBe('Knob 8');
  });
  it('turns LED feedback off; other devices keep it', () => {
    expect(wantsFeedback(mpkProfile)).toBe(false);
    expect(wantsFeedback(profile)).toBe(true);
    expect(wantsFeedback(undefined)).toBe(true);
  });
});

describe('findProfile', () => {
  it('matches Windows-style device names case-insensitively', () => {
    expect(findProfile([profile], 'APC40 mkII')?.name).toBe('Akai APC40 mkII');
    expect(findProfile([profile], '2- apc40 MKII')?.name).toBe('Akai APC40 mkII');
    expect(findProfile([profile], 'Launch Control XL')).toBeUndefined();
  });
});

describe('findControl', () => {
  it('finds faders by channel', () => {
    expect(findControl(profile, { kind: 'cc', channel: 3, number: 7 })?.id).toBe('track-fader-3');
  });
  it('matches note on and note off to the same pad', () => {
    expect(findControl(profile, { kind: 'noteon', channel: 1, number: 0 })?.id).toBe('pad-0');
    expect(findControl(profile, { kind: 'noteoff', channel: 1, number: 0 })?.id).toBe('pad-0');
  });
  it('returns undefined for unknown or channel-less messages', () => {
    expect(findControl(profile, { kind: 'cc', channel: 16, number: 127 })).toBeUndefined();
    expect(findControl(profile, { kind: 'clock', channel: null, number: null })).toBeUndefined();
    expect(findControl(profile, { kind: 'pitchbend', channel: 1, number: null })).toBeUndefined();
  });
});
