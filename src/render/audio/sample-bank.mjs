const root = new URL('../../../assets/audio/', import.meta.url);

export async function loadSampleBank(ctx, kind) {
  const base = new URL(kind+'/',root);
  const response = await fetch(new URL('bank.json',base));
  if (!response.ok) throw Error('engine bank unavailable');
  const manifest = await response.json();
  if (manifest.kind !== kind || !Array.isArray(manifest.samples) || !manifest.samples.length) throw Error('invalid engine bank');
  const rows = [];
  // Limit simultaneous decoding and avoid a large main-thread burst.
  for (let i=0;i<manifest.samples.length;i+=6) {
    const batch = await Promise.all(manifest.samples.slice(i,i+6).map(async row => {
      const source = await fetch(new URL(row.file,base));
      if (!source.ok) throw Error('engine sample unavailable');
      const buffer = await ctx.decodeAudioData(await source.arrayBuffer());
      if (buffer.numberOfChannels!==1 || buffer.sampleRate!==ctx.sampleRate) throw Error('unexpected engine sample format');
      return {rpm:row.rpm,nativeRpm:row.nativeRpm,load:row.load,gain:row.gain,samples:buffer.getChannelData(0).slice()};
    }));
    rows.push(...batch);
  }
  return rows;
}
