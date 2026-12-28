import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { createStudioServer } from '../studio-server.mjs';

test('Batas room dilepas dan pesan hanya diterima saat penerima tersambung', { timeout: 15000 }, async t => {
  const server = createStudioServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const readers = [];
  let hostToken;
  t.after(async () => {
    server.closeAllConnections();
    await Promise.allSettled(readers.map(reader => reader.cancel()));
    await new Promise(resolve => server.close(resolve));
  });
  async function join(room, role, id, expected = 'ready') {
    const url = base + '/api/studio-room/events?room=' + room + '&role=' + role + '&peerId=' + id;
    const reader = (await fetch(url)).body.getReader();
    readers.push(reader);
    let event = '';
    while (!event.includes('\n\n')) {
      const { value, done } = await reader.read();
      if (done) break;
      event += new TextDecoder().decode(value);
    }
    assert.ok(event.includes('event: ' + expected), event.split('\n').find(line=>line.startsWith('event:')));
    if (role === 'host' && room === 'PAN-1234') hostToken = event.match(/^id: (.+)$/m)[1];
    return reader;
  }
  const host = await join('PAN-1234','host','host');
  const guest = await join('PAN-1234','guest','guest');
  for(let i=1;i<12;i++) await join('PAN-1234','guest','g'+i);
  await join('PAN-1234','guest','extra','room-error');
  await guest.cancel();
  let event = '';
  while (!event.includes('peer-close')) event += new TextDecoder().decode((await host.read()).value);
  const replacement = await join('PAN-1234','guest','replacement');
  const send = to => fetch(base + '/api/studio-room/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + hostToken },
    body: JSON.stringify({room:'PAN-1234', from:'host', to, payload:{type:'hello'}})
  });
  assert.equal((await send('guest')).status, 410);
  assert.equal((await send('replacement')).status, 204);
  assert.match(new TextDecoder().decode((await replacement.read()).value), /event: msg/);
  for(let i=1;i<8;i++) await join('R'+i,'host','host');
  await join('extra','host','host','room-error');
  await host.cancel();
  assert.match(new TextDecoder().decode((await replacement.read()).value), /room-closed/);
  await join('extra','host','host');
});

test('the local server exposes only Studio assets', async (t) => {
  const server = createStudioServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port;

  const studio = await fetch(base + '/studio.html?room=PAN-1234');
  assert.equal(studio.status, 200);
  const html = await studio.text();
  assert.match(html, /studio\/studio-app\.js/);
  assert.equal(await (await fetch(base)).text(), html);
  const home = await fetch(base + '/index.html', { redirect: 'manual' });
  assert.equal(home.status, 302);
  assert.equal(home.headers.get('location'), 'https://pangamelanid-bit.github.io/');

  const catalog = await fetch(base + '/audio/studio/manifest.json');
  assert.equal(catalog.status, 200);
  const { instruments } = await catalog.json();
  const assets = new Set(['studio/studio.css', 'studio/studio-app.js', 'studio/audio-engine.js',
    'studio/instruments-svg.js', 'studio/multiplayer.js', 'logo-pan-gamelan.png']);
  for (const instrument of instruments) {
    for (const notes of Object.values(instrument.scales)) {
      for (const note of notes) assets.add(note.url);
    }
  }
  for (const asset of assets) {
    const response = await fetch(base + '/' + asset, { method: 'HEAD' });
    assert.equal(response.status, 200, asset);
    assert.ok(Number(response.headers.get('content-length')) > 0, asset);
  }
  for (const method of ['GET', 'HEAD']) {
    for (const file of ['README.txt', 'studio-server.mjs', 'tests/studio.test.mjs',
      'images/optimized/bonang.webp', 'audio/preview-talu-telu.mp3', 'studio/', 'audio/studio/']) {
      const response = await fetch(base + '/' + file, { method });
      assert.equal(response.status, 404, file);
    }
  }
});
