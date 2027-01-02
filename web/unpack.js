// Downloads a recorded run and unpacks it. Runs in a background thread, so the page stays smooth meanwhile.
export async function unpack(file, progress) {
  const r = await fetch(file); if (!r.ok) throw Error('The data file did not load (' + r.status + ')');
  const parts = [], rd = r.body.getReader(); let got = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; progress?.(got); }
  let blob = new Blob(parts); if (file.endsWith('.json')) { const s = atob(JSON.parse(await blob.text())), u = new Uint8Array(s.length); for (let i = 0; i < u.length; i++) u[i] = s.charCodeAt(i); blob = new Blob([u]); }   // base64 text copy
  const two = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  if (two[0] === 0x1f && two[1] === 0x8b) blob = await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).blob();
  const buf = await blob.arrayBuffer(), hl = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl)));
  const raw = new Uint8Array(buf, 4 + hl), n = h.stars, m = 4 * n, all = new Int16Array(m * h.frames);      // x, y, z, 0 for every star, one snapshot after the other
  for (let f = 0, o = 0; f < h.frames; f++) for (let c = 0; c < 3; c++, o += 2 * n) for (let i = 0; i < n; i++) { const p = f * m + 4 * i + c, x = raw[o + i] | raw[o + n + i] << 8; all[p] = h.order === 3 ? x + 3 * (f ? all[p - m] : 0) - 3 * (f > 1 ? all[p - 2 * m] : 0) + (f > 2 ? all[p - 3 * m] : 0) : h.delta && f ? x + all[p - m] : x; }
  return { h, all, map: h.maps ? raw.slice(h.frames * 6 * n) : null };
}
if (typeof document === 'undefined') onmessage = async ({ data }) => {
  try { let last = 0; const d = await unpack(data, got => { if (got - last > 2e5) postMessage({ got: last = got }); }); postMessage(d, [d.all.buffer, ...(d.map ? [d.map.buffer] : [])]); }
  catch (e) { postMessage({ error: e.message }); }
};
