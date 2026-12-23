import test from 'node:test';
import assert from 'node:assert/strict';
import { createSimcadePreferences } from '../src/race/simcade-preferences.mjs';

function store(initial = null) {
  let value = initial;
  return {
    getItem: () => value,
    setItem: (key, next) => { assert.equal(key, 'octane.simcade'); value = next; }
  };
}

test('Puma adapts the recommendation until a setup has been explicitly picked', () => {
  const storage = store();
  const preferences = createSimcadePreferences(storage);
  assert.equal(preferences.pumaSetup({ snow: true }), 'snow');
  assert.equal(preferences.pumaSetup({}), 'tarmac');
  assert.equal(preferences.setPumaSetup('gravel'), true);
  assert.equal(preferences.setPumaSetup('invalid'), false);
  assert.equal(createSimcadePreferences(storage).pumaSetup({ snow: true }), 'gravel');
});

test('invalid or unavailable storage falls back to a valid recommendation', () => {
  for (const initial of ['{', '{"puma":{"setup":"invalid"}}', 'null', '{}']) {
    assert.equal(createSimcadePreferences(store(initial)).pumaSetup({}), 'tarmac');
  }
  const blocked = { getItem() { throw Error('blocked'); }, setItem() { throw Error('blocked'); } };
  const preferences = createSimcadePreferences(blocked);
  assert.equal(preferences.pumaSetup({ gravel: true }), 'gravel');
  assert.equal(preferences.pumaSetup({ snow: true }), 'snow');
});

test('assist profiles persist independently for each SDK car and preserve the Puma setup', () => {
  const storage = store();
  const preferences = createSimcadePreferences(storage);
  assert.equal(preferences.assists('puma').mode, 'sport');
  preferences.setPumaSetup('snow');
  preferences.setAssists('puma', 'pro', { tc: 0, abs: .25, stability: 2, countersteer: 'invalid' });
  preferences.setAssists('mclaren', 'fun', { stability: .3 });
  const loaded = createSimcadePreferences(storage);
  assert.equal(loaded.pumaSetup({}), 'snow');
  assert.equal(loaded.assists('puma').mode, 'pro');
  assert.deepEqual(loaded.assists('puma').overrides, { tc: 0, abs: .25 });
  assert.equal(loaded.assists('puma').profile.softTcStrength, 0);
  assert.equal(loaded.assists('mclaren').mode, 'fun');
  assert.deepEqual(loaded.assists('mclaren').overrides, {});
  assert.equal(loaded.assists('mclaren').profile,null);
  loaded.setAssists('puma', 'simulation', {});
  assert.deepEqual(loaded.assists('puma').overrides, {});
  assert.equal(loaded.assists('puma').profile.softAbsStrength, 0);
});

test('camera settings are validated and saved per car', () => {
  const storage = store();
  const preferences = createSimcadePreferences(storage);
  preferences.setCamera('puma', { smoothing:0, shake:0 });
  preferences.setCamera('mclaren', { smoothing:2, shake:.25 });
  const loaded = createSimcadePreferences(storage);
  assert.deepEqual(loaded.camera('puma'), { smoothing:0, shake:0 });
  assert.deepEqual(loaded.camera('mclaren'), { smoothing:.55, shake:.25 });
});

test('Fabia has an independent setup, camera and assist profile; Ford preferences stay intact',()=>{
  const storage=store();
  const prefs=createSimcadePreferences(storage);
  assert.equal(prefs.rallySetup('skoda',{snow:true}),'snow');
  assert.equal(prefs.rallySetup('puma',{}),'tarmac');
  assert.equal(prefs.setRallySetup('skoda','gravel'),true);
  assert.equal(prefs.setRallySetup('mclaren','snow'),false);
  assert.equal(prefs.setPumaSetup('tarmac'),true);
  prefs.setAssists('skoda','simulation',{tc:.1});
  prefs.setCamera('skoda',{smoothing:.9,shake:.03});
  const loaded=createSimcadePreferences(storage);
  assert.equal(loaded.rallySetup('skoda',{}),'gravel');
  assert.equal(loaded.rallySetup('puma',{snow:true}),'tarmac');
  assert.equal(loaded.assists('skoda').mode,'simulation');
  assert.equal(loaded.assists('puma').mode,'sport');
  assert.deepEqual(loaded.camera('skoda'),{smoothing:.9,shake:.03});
});
