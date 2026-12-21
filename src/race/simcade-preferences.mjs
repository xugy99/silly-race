import { sanitizeCameraSettings } from '../render/simcade-camera.mjs';
import { pumaSetupForCourse, resolveSimcadeAssists } from './simcade-presets.mjs';

const key = 'octane.simcade';
const setups = ['tarmac', 'gravel', 'snow'];
const cars = ['puma', 'mclaren'];

export function createSimcadePreferences(storage) {
  let saved;
  try { saved = JSON.parse(storage.getItem(key)); } catch {}
  const preferences = {};
  for (const kind of cars) {
    const { mode, overrides } = resolveSimcadeAssists(saved?.[kind]?.mode, saved?.[kind]?.overrides);
    preferences[kind] = { mode, overrides, camera: sanitizeCameraSettings(saved?.[kind]?.camera) };
  }
  if (setups.includes(saved?.puma?.setup)) preferences.puma.setup = saved.puma.setup;

  function save() {
    try { storage.setItem(key, JSON.stringify(preferences)); } catch {}
  }

  function setPumaSetup(value) {
    if (!setups.includes(value)) return false;
    preferences.puma.setup = value;
    save();
    return true;
  }

  return {
    pumaSetup(course) {
      if (!preferences.puma.setup) setPumaSetup(pumaSetupForCourse(course));
      return preferences.puma.setup;
    },
    setPumaSetup,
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
