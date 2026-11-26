import type { ControllerProfile } from './core/profile';
import apc40mk2 from '../profiles/akai-apc40-mk2.json';
import mpkMiniIv from '../profiles/akai-mpk-mini-iv.json';

/** Built-in controller profiles shipped in /profiles. */
export const builtInProfiles: ControllerProfile[] = [
  apc40mk2 as ControllerProfile,
  mpkMiniIv as ControllerProfile,
];
