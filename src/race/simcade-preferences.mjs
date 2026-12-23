import { sanitizeCameraSettings } from '../render/simcade-camera.mjs';
import { rallySetupForCourse, resolveSimcadeAssists } from './simcade-presets.mjs';

import {isRallyCar,presetIds} from './engine-selection.mjs';

const key = 'octane.simcade';
const setups = ['tarmac', 'gravel', 'snow'];
const cars = Object.keys(presetIds);

export function createSimcadePreferences(storage) {
  let saved;
  try { saved = JSON.parse(storage?.getItem(key)); } catch {}
  const preferences = {};
  for (const kind of cars) {
    const { mode, overrides } = resolveSimcadeAssists(saved?.[kind]?.mode, saved?.[kind]?.overrides);
    preferences[kind] = { mode, overrides, camera: sanitizeCameraSettings(saved?.[kind]?.camera) };
  }
  for (const kind of cars.filter(isRallyCar)) if (setups.includes(saved?.[kind]?.setup)) preferences[kind].setup = saved[kind].setup;

  function save() {
    try { storage?.setItem(key, JSON.stringify(preferences)); } catch {}
  }

  function setRallySetup(kind, value) {
    if (!isRallyCar(kind) || !setups.includes(value)) return false;
    preferences[kind].setup = value;
    save();
    return true;
  }

  function rallySetup(kind, course) {
    if (!isRallyCar(kind)) return null;
    return preferences[kind].setup??rallySetupForCourse(course);
  }

  return {
    rallySetup,
    setRallySetup,
    pumaSetup(course) { return rallySetup('puma', course); },
    setPumaSetup(value) { return setRallySetup('puma', value); },
    camera(kind) {
      return sanitizeCameraSettings(preferences[kind]?.camera);
    },
    setCamera(kind, settings) {
      if (!cars.includes(kind)) return null;
      preferences[kind].camera = sanitizeCameraSettings(settings);
      save();
      return sanitizeCameraSettings(preferences[kind].camera);
    },
    assists(kind) {
      return resolveSimcadeAssists(preferences[kind]?.mode, preferences[kind]?.overrides);
    },
    setAssists(kind, mode, overrides) {
      if (!cars.includes(kind)) return null;
      const resolved = resolveSimcadeAssists(mode, overrides);
      preferences[kind].mode = resolved.mode;
      preferences[kind].overrides = resolved.overrides;
      save();
      return resolved;
    }
  };
}
