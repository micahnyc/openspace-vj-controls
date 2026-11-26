/**
 * Mapping file schema v2 and the migration entry point (spec: "Mapping model").
 * v2: a MIDI source can name one of its device's extra ports (`port`).
 * Every loader (file, autosave) goes through migrate().
 */
import { scriptsOf, type Binding, type DeviceEntry, type Palette, type ShowDefault } from '../core/types';
import { DEFAULT_PALETTE } from './palettes';

export const CURRENT_SCHEMA_VERSION = 2;

export interface MappingFileV2 {
  schemaVersion: 2;
  name: string;
  /** Alias -> how to find the device. Bindings refer to aliases, not OS names. */
  devices: Record<string, DeviceEntry>;
  banks: { id: string; bindings: Binding[] }[];
  /** Reserved for cues (post-v1). */
  cues: unknown[];
  palette: Palette;
  /** Property values set on every connect to OpenSpace. */
  defaults: ShowDefault[];
}

export type MappingFile = MappingFileV2;

export function emptyMappingFile(name = 'Untitled show'): MappingFile {
  return {
    schemaVersion: 2,
    name,
    devices: {},
    banks: [{ id: 'global', bindings: [] }],
    cues: [],
    palette: { ...DEFAULT_PALETTE, colors: [...DEFAULT_PALETTE.colors] },
    defaults: [],
  };
}

export class SchemaError extends Error {}

/** Step functions: migrations[n] upgrades a version-n file to version n+1. */
const migrations: Record<number, (file: Record<string, unknown>) => Record<string, unknown>> = {
  1: foldExtraPortDevices,
};

/** Windows' name for a controller's extra port: "MIDIIN2 (MPK mini IV)". */
const WINDOWS_EXTRA_PORT = /^MIDIIN(\d+) \((.+)\)$/i;

/**
 * v1 -> v2. v1 treated each MIDI port as its own device, so a controller's
 * extra port could be saved as a device of its own ("MIDIIN2 (MPK mini IV)").
 * v2 has one device per controller: move those mappings onto the controller's
 * device (creating it if needed) with the port number on each source.
 */
function foldExtraPortDevices(file: Record<string, unknown>): Record<string, unknown> {
  if (!isObject(file.devices)) return file;
  const devices: Record<string, unknown> = { ...file.devices };
  const moved = new Map<string, { alias: string; port: number }>();
  for (const [alias, d] of Object.entries(devices)) {
    if (!isObject(d) || typeof d.match !== 'string') continue;
    const m = WINDOWS_EXTRA_PORT.exec(d.match);
    if (!m?.[1] || !m[2]) continue;
    const unit = m[2];
    let target = Object.entries(devices).find(([a, e]) => a !== alias && isObject(e) && e.match === unit)?.[0];
    if (target) delete devices[alias];
    else {
      devices[alias] = { ...d, match: unit };
      target = alias;
    }
    moved.set(alias, { alias: target, port: Number(m[1]) });
  }
  if (moved.size === 0) return file;
  const banks = Array.isArray(file.banks)
    ? file.banks.map((bank) => {
        if (!isObject(bank) || !Array.isArray(bank.bindings)) return bank;
        const bindings = bank.bindings.map((b) => {
          if (!isObject(b) || !isObject(b.source) || b.source.kind !== 'midi' || typeof b.source.device !== 'string') return b;
          const to = moved.get(b.source.device);
          return to ? { ...b, source: { ...b.source, device: to.alias, port: to.port } } : b;
        });
        return { ...bank, bindings };
      })
    : file.banks;
  return { ...file, devices, banks };
}

export interface MigrateResult {
  file: MappingFile;
  /** Human-readable notes about anything dropped or fixed. */
  warnings: string[];
}

/**
 * Upgrade any supported file to the current schema. Throws SchemaError for
 * files that aren't mapping files or come from a newer app version.
 */
export function migrate(input: unknown): MappingFile {
  return migrateWithWarnings(input).file;
}

export function migrateWithWarnings(input: unknown): MigrateResult {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    throw new SchemaError('Not a mapping file: expected a JSON object.');
  }
  let file = input as Record<string, unknown>;
  const version = file.schemaVersion;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new SchemaError('Not a mapping file: schemaVersion is missing or invalid.');
  }
  if (version > CURRENT_SCHEMA_VERSION) {
    throw new SchemaError(
      `This file uses schema version ${version}, newer than this app supports (${CURRENT_SCHEMA_VERSION}). Update the app to load it.`,
    );
  }
  for (let v = version; v < CURRENT_SCHEMA_VERSION; v++) {
    const step = migrations[v];
    if (!step) throw new SchemaError(`No migration from schema version ${v}.`);
    file = { ...step(file), schemaVersion: v + 1 };
  }

  const warnings: string[] = [];
  const base = emptyMappingFile();
  const devices: Record<string, DeviceEntry> = {};
  if (isObject(file.devices)) {
    for (const [alias, d] of Object.entries(file.devices)) {
      if (isObject(d) && typeof d.match === 'string') {
        devices[alias] = { match: d.match, ...(typeof d.profile === 'string' ? { profile: d.profile } : {}) };
      } else warnings.push(`Device "${alias}" has no name to match and was skipped.`);
    }
  }

  const banks: MappingFile['banks'] = [];
  const rawBanks = Array.isArray(file.banks) ? file.banks : [];
  for (const [i, bank] of rawBanks.entries()) {
    if (!isObject(bank)) continue;
    const bindings: Binding[] = [];
    for (const b of Array.isArray(bank.bindings) ? bank.bindings : []) {
      const problem = bindingProblem(b, devices);
      if (problem) warnings.push(problem);
      else bindings.push(b as Binding);
    }
    banks.push({ id: typeof bank.id === 'string' ? bank.id : `bank-${i + 1}`, bindings });
  }
  if (banks.length === 0) banks.push(...base.banks);

  let palette = base.palette;
  if (isObject(file.palette) && Array.isArray(file.palette.colors)) {
    const colors = file.palette.colors.filter((c): c is string => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c));
    if (colors.length >= 4 && colors.length <= 16) {
      palette = { name: typeof file.palette.name === 'string' ? file.palette.name : 'Custom', colors };
      for (const key of ['panel', 'raised', 'ink'] as const) {
        const v = file.palette[key];
        if (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)) palette[key] = v;
      }
    } else warnings.push('The palette needs 4 to 16 colors; the default palette is used instead.');
  }

  const defaults: ShowDefault[] = [];
  for (const d of Array.isArray(file.defaults) ? file.defaults : []) {
    const ok =
      isObject(d) &&
      typeof d.uri === 'string' &&
      d.uri.trim() !== '' &&
      (typeof d.value === 'boolean' ||
        (typeof d.value === 'number' && Number.isFinite(d.value)) ||
        typeof d.value === 'string' ||
        (Array.isArray(d.value) && d.value.length > 0 && d.value.every((x) => typeof x === 'number' && Number.isFinite(x))));
    if (ok) defaults.push({ uri: (d.uri as string).trim(), value: d.value as ShowDefault['value'] });
    else warnings.push('A show default without a property or a usable value was skipped.');
  }

  return {
    file: {
      schemaVersion: 2,
      name: typeof file.name === 'string' ? file.name : base.name,
      devices,
      banks,
      cues: Array.isArray(file.cues) ? file.cues : [],
      palette,
      defaults,
    },
    warnings,
  };
}

function isObject(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x);
}

const ACTIONS_BY_SOURCE: Record<string, string[]> = {
  midi: ['property.set', 'property.bool', 'property.cycle', 'bpm.affect', 'action.trigger', 'lua.script', 'lua.value', 'app'],
  beat: ['beat.toggle', 'beat.value', 'beat.cycle', 'beat.actions', 'beat.scripts'],
  eq: ['property.set', 'property.threshold'],
};

/** Returns a reason the binding can't be used, or null if it looks valid. */
function bindingProblem(b: unknown, devices: Record<string, DeviceEntry>): string | null {
  if (!isObject(b) || typeof b.id !== 'string') return 'A mapping without an id was skipped.';
  const name = typeof b.name === 'string' && b.name ? `"${b.name}"` : b.id;
  if (!isObject(b.source) || typeof b.source.kind !== 'string') return `Mapping ${name} has no source and was skipped.`;
  if (!isObject(b.action) || typeof b.action.type !== 'string') return `Mapping ${name} has no action and was skipped.`;
  const allowed = ACTIONS_BY_SOURCE[b.source.kind];
  if (!allowed) return `Mapping ${name} has an unknown source "${b.source.kind}" and was skipped.`;
  if (!allowed.includes(b.action.type)) return `Mapping ${name} has an unknown action "${b.action.type}" and was skipped.`;
  if (b.source.kind === 'midi' && (typeof b.source.device !== 'string' || !(b.source.device in devices))) {
    return `Mapping ${name} refers to a device that isn't in the file and was skipped.`;
  }
  if (b.source.kind === 'midi' && 'port' in b.source) {
    const port = b.source.port;
    // Port 1 is the main port, stored as no port at all.
    if (typeof port !== 'number' || !Number.isInteger(port) || port < 2 || port > 16) delete b.source.port;
  }
  // On/off fade options: drop anything unrecognized, which means the default (fade).
  if (b.action.enable !== undefined && b.action.enable !== 'fade' && b.action.enable !== 'direct') delete b.action.enable;
  if (b.action.fadeSeconds !== undefined) {
    const s = b.action.fadeSeconds;
    if (typeof s !== 'number' || !Number.isFinite(s) || s < 0) delete b.action.fadeSeconds;
  }
  if (typeof b.muted !== 'boolean') b.muted = false;
  if (typeof b.name !== 'string') b.name = '';
  if (b.source.kind === 'eq' && !isObject(b.transform)) b.transform = { gain: 1, attackMs: 10, releaseMs: 200 };
  return null;
}

export function allBindings(file: MappingFile): Binding[] {
  return file.banks.flatMap((b) => b.bindings);
}

/** Every custom script in the file, for the load warning. */
export function listScripts(file: MappingFile): { binding: string; script: string }[] {
  return allBindings(file).flatMap((b) => scriptsOf(b).map((script) => ({ binding: b.name || b.id, script })));
}
