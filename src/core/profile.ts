/**
 * Controller profiles (profiles/*.json). Pure lookups, no browser APIs.
 */
import type { MidiEvent } from './midi/parse';

/** selector: a button that cycles through states itself and reports the state as note velocity (APC40 A|B). wheel: pitch bend. */
export type ControlType = 'slider' | 'knob' | 'encoder' | 'pad' | 'button' | 'selector' | 'wheel';

export interface ProfileControl {
  id: string;
  label: string;
  type: ControlType;
  kind: 'cc' | 'note' | 'pitchbend';
  /** 1-16 */
  channel: number;
  /** CC or note number; 0 for pitch bend. */
  number: number;
  mode?: string;
  group?: string;
  /** Something not yet confirmed on hardware (shown as VERIFY in the MIDI monitor). */
  verify?: string;
  /** Advice for using the control, shown when it is learned. */
  note?: string;
  /** For selectors: state names, indexed by note velocity (note off = state 0). */
  states?: string[];
  /** 'rgb' pads take a color index as velocity; others are on/off. */
  led?: string;
  /** Knob LED ring: `cc` sets the ring (and the knob's position), `typeCc` its style. */
  ledRing?: { cc: number; typeCc: number };
}

export interface ProfilePort {
  /** 1 = main port (where `controls` live). */
  port: number;
  label: string;
  /** Endings of the OS port name. */
  names: string[];
}

export interface ControllerProfile {
  profileVersion: number;
  name: string;
  /** Substrings of the OS device name that select this profile. */
  match: string[];
  /** The controller's ports, for OS names that end in a port name ("MPK Mini IV DAW Port"). Controls are on port 1. */
  ports?: ProfilePort[];
  controls: ProfileControl[];
  /** false: the device has no host-controlled LEDs, so the app sends it nothing (default true). */
  feedback?: boolean;
  [extra: string]: unknown;
}

/** Profile whose `match` entries appear in the device name (case-insensitive). */
export function findProfile(
  profiles: readonly ControllerProfile[],
  deviceName: string,
): ControllerProfile | undefined {
  const name = deviceName.toLowerCase();
  return profiles.find((p) => p.match.some((m) => name.includes(m.toLowerCase())));
}

/** Whether the app may send LED and ring messages to a device (unprofiled devices: yes). */
export function wantsFeedback(profile: ControllerProfile | undefined): boolean {
  return profile?.feedback !== false;
}

/** Profile control addressed by an event; note on and note off both match a 'note' control. */
export function findControl(
  profile: ControllerProfile,
  ev: Pick<MidiEvent, 'channel' | 'kind' | 'number'>,
): ProfileControl | undefined {
  const kind = messageOf(ev.kind);
  if (!kind || ev.channel === null) return undefined;
  const number = kind === 'pitchbend' ? 0 : ev.number;
  if (number === null) return undefined;
  return profile.controls.find((c) => c.kind === kind && c.channel === ev.channel && c.number === number);
}

/** The mappable message a MIDI event is: CC, note (on or off) or pitch bend; null for the rest. */
export function messageOf(kind: MidiEvent['kind']): 'cc' | 'note' | 'pitchbend' | null {
  if (kind === 'cc' || kind === 'pitchbend') return kind;
  return kind === 'noteon' || kind === 'noteoff' ? 'note' : null;
}
