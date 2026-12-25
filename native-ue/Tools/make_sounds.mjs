// Makes every sound that is not a recording, and collects the recorded engine loops of the web game.
// Run `node Tools/make_sounds.mjs`, then `Tools/ue.py sounds`. Output: GeneratedInput/sounds/*.wav and sounds.json.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { engineLoop, ENGINES } from './sounds/engines.mjs';
import { BEDS } from './sounds/beds.mjs';
import { SHOTS } from './sounds/shots.mjs';
import { RATE, wavFile } from './sounds/dsp.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const output = `${root}GeneratedInput/sounds/`;
const recordings = `${root}../assets/audio/`;

function recordedBank(kind) {
  const bank = JSON.parse(readFileSync(`${recordings}${kind}/bank.json`));
  return bank.samples.map(({ file, rpm, nativeRpm, load, gain }) => {
    const name = `${kind}_${file.replace(/\.\w+$/, '').replaceAll('-', '_')}`, source = `${recordings}${kind}/${file}`;
    if (file.endsWith('.wav')) copyFileSync(source, `${output}${name}.wav`);
    else execFileSync('/usr/bin/afconvert', ['-f', 'WAVE', '-d', `LEI16@${RATE}`, source, `${output}${name}.wav`]);
    return { name, rpm, nativeRpm, load, gain };
  });
}
function builtBank(kind, engine) {
  return engine.layers.flatMap(rpm => [0, .5, 1].map(load => {
    const name = `${kind}_${rpm}_${load * 100}`, loop = engineLoop(engine, rpm, load);
    writeFileSync(`${output}${name}.wav`, wavFile(loop.samples));
    return { name, rpm, nativeRpm: loop.nativeRpm, load, gain: loop.gain };
  }));
}
function collection(prefix, makers) {
  return Object.entries(makers).map(([kind, make]) => {
    writeFileSync(`${output}${prefix}_${kind}.wav`, wavFile(make()));
    return { kind, name: `${prefix}_${kind}` };
  });
}

rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });
const banks = { mclaren: recordedBank('mclaren'), puma: recordedBank('puma') };
for (const [kind, engine] of Object.entries(ENGINES)) banks[kind] = builtBank(kind, engine);
const table = { banks, beds: collection('bed', BEDS), shots: collection('shot', SHOTS) };
writeFileSync(`${output}sounds.json`, JSON.stringify(table, null, 1));
console.log(`${Object.values(banks).flat().length} engine loops, ${table.beds.length} beds, ${table.shots.length} shots`);
