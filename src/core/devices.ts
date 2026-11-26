/**
 * Physical controllers vs OS MIDI ports. One controller can show up as several
 * ports (the MPK mini IV has four inputs); the app treats it as one device and
 * records which port a mapping came from. Pure, no browser APIs.
 */
import type { ControllerProfile } from './profile';

/** The main port: keys, pads, knobs. Mappings on it carry no port number. */
export const MAIN_PORT = 1;

export interface PortRef {
  /** The controller's name, shared by all its ports ("MPK mini IV"). */
  unit: string;
  /** 1 = main port; 2 and up are the controller's extra ports. */
  port: number;
}

/** Windows names a unit's extra ports "MIDIIN2 (MPK mini IV)", "MIDIOUT3 (…)". */
const WINDOWS_EXTRA_PORT = /^MIDI(?:IN|OUT)(\d+) \((.+)\)$/i;

/**
 * Which controller and port an OS port name belongs to. Windows-style extra
 * ports are recognized for any device; a profile's `ports` list covers names
 * like "MPK Mini IV DAW Port" (Windows MIDI Services, macOS).
 */
export function splitPort(name: string, profiles: readonly ControllerProfile[]): PortRef {
  const win = WINDOWS_EXTRA_PORT.exec(name);
  if (win?.[1] && win[2]) return { unit: win[2], port: Number(win[1]) };
  const lower = name.toLowerCase();
  for (const p of profiles) {
    if (!p.ports || !p.match.some((m) => lower.includes(m.toLowerCase()))) continue;
    for (const port of p.ports) {
      for (const suffix of port.names) {
        if (lower.endsWith(` ${suffix.toLowerCase()}`)) {
          return { unit: name.slice(0, name.length - suffix.length).trim(), port: port.port };
        }
      }
    }
  }
  return { unit: name, port: MAIN_PORT };
}

/** "DAW" for a profile-named port, else "Port 2". */
export function portLabel(port: number, profile: ControllerProfile | undefined): string {
  return profile?.ports?.find((p) => p.port === port)?.label ?? `Port ${port}`;
}

/**
 * Alias of the file device matching a controller name: an exact name first,
 * then a substring (Windows can rename a device, e.g. "2- APC40 mkII"). The
 * substring fallback skips devices whose exact name is connected, so a
 * controller whose name contains another's doesn't take over its mappings.
 */
export function aliasForUnit(
  devices: Record<string, { match: string }>,
  unit: string,
  connectedUnits: readonly string[],
): string | undefined {
  const entries = Object.entries(devices);
  const exact = entries.find(([, d]) => d.match === unit);
  if (exact) return exact[0];
  const lower = unit.toLowerCase();
  const present = new Set(connectedUnits);
  return entries.find(([, d]) => !present.has(d.match) && lower.includes(d.match.toLowerCase()))?.[0];
}
