import { describe, expect, it } from 'vitest';
import { formatDefaultValue, parseDefaultValue } from './types';
import { defaultsLua } from '../openspace/sender';

describe('show default values', () => {
  it('parses what is typed', () => {
    expect(parseDefaultValue('1')).toBe(1);
    expect(parseDefaultValue(' true ')).toBe(true);
    expect(parseDefaultValue('1, 0.5, 0')).toEqual([1, 0.5, 0]);
    expect(parseDefaultValue('Orion')).toBe('Orion');
    expect(parseDefaultValue('1,,2')).toBe('1,,2');
    expect(parseDefaultValue('  ')).toBeNull();
  });
  it('formats back to the same text', () => {
    expect(formatDefaultValue([1, 0.5, 0])).toBe('1, 0.5, 0');
    expect(formatDefaultValue(false)).toBe('false');
  });
  it('builds one script using setPropertyValue, so wildcards work', () => {
    expect(defaultsLua([{ uri: 'Scene.ImageConstellation-*.Renderable.Opacity', value: 1 }, { uri: 'Scene.X.C', value: [1, 0, 0] }])).toBe(
      'openspace.setPropertyValue("Scene.ImageConstellation-*.Renderable.Opacity", 1)\nopenspace.setPropertyValue("Scene.X.C", {1, 0, 0})',
    );
  });
});
