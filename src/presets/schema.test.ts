import { describe, expect, it } from 'vitest';
import { CURRENT_SCHEMA_VERSION, SchemaError, emptyMappingFile, listScripts, migrate, migrateWithWarnings } from './schema';

const midiBinding = (id: string, action: object) => ({
  id,
  name: id,
  muted: false,
  source: { kind: 'midi', device: 'apc', channel: 1, message: 'note', number: 0, mode: 'absolute', control: 'pad' },
  action,
});

describe('migrate', () => {
  it('passes a current file through, filling missing sections', () => {
    const out = migrate({ schemaVersion: 1, name: 'Hayden dome set' });
    expect(out).toMatchObject({ schemaVersion: 2, name: 'Hayden dome set', devices: {}, cues: [] });
    expect(out.banks).toHaveLength(1);
    expect(out.palette.name).toBe('Acid');
  });

  it('round-trips an empty file', () => {
    const file = emptyMappingFile('Test');
    expect(migrate(JSON.parse(JSON.stringify(file)))).toEqual(file);
  });

  it('rejects things that are not mapping files', () => {
    expect(() => migrate(null)).toThrow(SchemaError);
    expect(() => migrate([])).toThrow(SchemaError);
    expect(() => migrate({ name: 'x' })).toThrow(/schemaVersion/);
    expect(() => migrate({ schemaVersion: 0 })).toThrow(SchemaError);
  });

  it('rejects files from a newer app version', () => {
    expect(() => migrate({ schemaVersion: CURRENT_SCHEMA_VERSION + 1 })).toThrow(/newer/);
  });

  it('keeps valid bindings and drops broken ones with a warning', () => {
    const { file, warnings } = migrateWithWarnings({
      schemaVersion: 1,
      devices: { apc: { match: 'APC40 mkII' } },
      banks: [
        {
          id: 'global',
          bindings: [
            midiBinding('ok', { type: 'action.trigger', action: 'os.flyToEarth' }),
            midiBinding('bad-action', { type: 'beat.toggle' }),
            { ...midiBinding('bad-device', { type: 'lua.script', script: 'x' }), source: { kind: 'midi', device: 'nope' } },
            { id: 'no-source' },
          ],
        },
      ],
    });
    expect(file.banks[0]!.bindings.map((b) => b.id)).toEqual(['ok']);
    expect(warnings).toHaveLength(3);
  });

  it('falls back to the default palette when the saved one is invalid', () => {
    const { file, warnings } = migrateWithWarnings({ schemaVersion: 1, palette: { name: 'x', colors: ['#fff'] } });
    expect(file.palette.name).toBe('Acid');
    expect(warnings).toHaveLength(1);
  });
});

describe('listScripts', () => {
  it('lists MIDI and BPM scripts for the load warning', () => {
    const file = migrate({
      schemaVersion: 1,
      devices: { apc: { match: 'APC40 mkII' } },
      banks: [
        {
          id: 'global',
          bindings: [
            midiBinding('s1', { type: 'lua.script', script: 'openspace.printInfo(1)' }),
            {
              id: 'b1',
              name: 'Beat scripts',
              muted: false,
              source: { kind: 'beat', every: 4, phaseOffset: 0 },
              action: { type: 'beat.scripts', scripts: ['a()', 'b()'] },
            },
          ],
        },
      ],
    });
    expect(listScripts(file).map((s) => s.script)).toEqual(['openspace.printInfo(1)', 'a()', 'b()']);
  });
});

describe('palette panel gray', () => {
  it('keeps a saved panel gray and ignores an invalid one', () => {
    expect(migrate({ schemaVersion: 1, palette: { name: 'Mine', colors: ['#111111', '#222222', '#333333', '#444444'], panel: '#181820' } }).palette.panel).toBe('#181820');
    expect(migrate({ schemaVersion: 1, palette: { name: 'Mine', colors: ['#111111', '#222222', '#333333', '#444444'], panel: 'grey' } }).palette.panel).toBeUndefined();
  });
});

describe('v1 -> v2: one device per controller', () => {
  const extra = (device: string, number: number) => ({
    ...midiBinding(`b${number}`, { type: 'action.trigger', action: 'x' }),
    source: { kind: 'midi', device, channel: 1, message: 'note', number, mode: 'absolute', control: 'pad' },
  });

  it("moves a saved extra port's mappings onto its controller, with the port number", () => {
    const file = migrate({
      schemaVersion: 1,
      devices: { mpk: { match: 'MPK mini IV' }, daw: { match: 'MIDIIN4 (MPK mini IV)' } },
      banks: [{ id: 'global', bindings: [extra('mpk', 1), extra('daw', 2)] }],
    });
    expect(Object.keys(file.devices)).toEqual(['mpk']);
    const sources = file.banks[0]!.bindings.map((b) => b.source);
    expect(sources[0]).not.toHaveProperty('port');
    expect(sources[1]).toMatchObject({ device: 'mpk', port: 4 });
  });

  it('renames an extra-port device to its controller when the controller is not saved', () => {
    const file = migrate({
      schemaVersion: 1,
      devices: { daw: { match: 'MIDIIN2 (MPK mini IV)' } },
      banks: [{ id: 'global', bindings: [extra('daw', 2)] }],
    });
    expect(file.devices).toEqual({ daw: { match: 'MPK mini IV' } });
    expect(file.banks[0]!.bindings[0]!.source).toMatchObject({ device: 'daw', port: 2 });
  });

  it('drops an invalid port, keeping the mapping on the main port', () => {
    const b = { ...extra('mpk', 1), source: { ...extra('mpk', 1).source, port: 1 } };
    const file = migrate({ schemaVersion: 2, devices: { mpk: { match: 'MPK mini IV' } }, banks: [{ id: 'g', bindings: [b] }] });
    expect(file.banks[0]!.bindings[0]!.source).not.toHaveProperty('port');
  });
});

describe('on/off fade options', () => {
  const bool = (action: object) =>
    migrate({
      schemaVersion: 2,
      devices: { apc: { match: 'APC40 mkII' } },
      banks: [{ id: 'g', bindings: [midiBinding('b', { type: 'property.bool', target: { uri: 'Scene.X.Renderable.Enabled', type: 'Bool' }, behavior: 'toggle', ...action })] }],
    }).banks[0]!.bindings[0]!.action;
  it('keeps valid options and drops invalid ones', () => {
    expect(bool({ enable: 'direct' })).toMatchObject({ enable: 'direct' });
    expect(bool({ fadeSeconds: 2 })).toMatchObject({ fadeSeconds: 2 });
    expect(bool({ enable: 'sometimes', fadeSeconds: -1 })).not.toHaveProperty('enable');
    expect(bool({ fadeSeconds: 'slow' })).not.toHaveProperty('fadeSeconds');
  });
});

describe('show defaults', () => {
  it('keeps valid defaults and skips broken ones with a warning', () => {
    const { file, warnings } = migrateWithWarnings({
      schemaVersion: 2,
      defaults: [
        { uri: 'Scene.ImageConstellation-*.Renderable.Opacity', value: 1 },
        { uri: 'Scene.X.Renderable.MultiplyColor', value: [1, 0.5, 0] },
        { uri: 'Scene.Y.Renderable.Enabled', value: true },
        { uri: '', value: 1 },
        { uri: 'Scene.Z', value: { a: 1 } },
      ],
    });
    expect(file.defaults).toEqual([
      { uri: 'Scene.ImageConstellation-*.Renderable.Opacity', value: 1 },
      { uri: 'Scene.X.Renderable.MultiplyColor', value: [1, 0.5, 0] },
      { uri: 'Scene.Y.Renderable.Enabled', value: true },
    ]);
    expect(warnings).toHaveLength(2);
  });
  it('a file without defaults gets an empty list', () => {
    expect(migrate({ schemaVersion: 1 }).defaults).toEqual([]);
  });
});
