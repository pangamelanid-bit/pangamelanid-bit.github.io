import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

import { daftarPublik } from '../scripts/siapkan-web.mjs';

test('Paket publik hanya berisi halaman dan dependensi web', () => {
  const files = daftarPublik();
  for (const file of ['index.html','studio.html','logo-pan-gamelan.png','studio/studio-app.js','.nojekyll']) assert.ok(files.has(file));
  for (const file of files) assert.match(file,/^(?:index\.html|studio\.html|logo-pan-gamelan\.png|\.nojekyll|studio\/[\w-]+\.(js|css)|audio\/studio\/manifest\.json|audio\/studio\/.+\.pga|images\/.+\.(webp|png|jpg)|audio\/.+\.mp3)$/i);
  const html = readFileSync(new URL('../index.html', import.meta.url),'utf8');
  for (const [, path] of html.matchAll(/(?:href|src|data-audio)=["']([^"']+)["']/g)) {
    if (!/^(?:#|https?:|mailto:|tel:|data:)/i.test(path)) assert.ok(files.has(decodeURI(path.split(/[?#]/)[0])), path);
  }
  assert.doesNotMatch(html,/\.bat\b|ZIP 147 MB/i);
});

function mainFixture() {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const script = html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
  const element = () => ({
    dataset: {}, style: { setProperty() {} }, classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    listeners: {}, value: '', setAttribute() {}, removeAttribute() {},
    addEventListener(type, callback) { this.listeners[type] = callback; },
    querySelectorAll() { return []; }
  });
  const elements = new Map();
  const getElementById = (id) => {
    if (!elements.has(id)) elements.set(id, element());
    return elements.get(id);
  };
  const english = element();
  english.dataset.lang = 'en';
  const beta = Array.from(html.matchAll(/data-i18n="(p_saron_\w+)">([^<]+)/g),
    ([, i18n, fallback]) => ({ dataset: { i18n }, fallback }));
  const document = {
    getElementById, documentElement: {}, body: element(),
    querySelector() { return null; },
    querySelectorAll(selector) {
      if (selector === '[data-i18n]') return beta;
      return selector === '.lang-btn' ? [english] : [];
    }
  };
  const localStorage = {
    getItem() { throw new Error('storage denied'); },
    setItem() { throw new Error('storage denied'); }
  };
  const context = { document, localStorage, Audio: function () { return element(); }, console };
  runInNewContext(script, context);
  return { context, document, english, beta, getElementById };
}

test('Pemutar mengikuti audio aktif saat pilihan dan bahasa berubah, termasuk saat putar ulang gagal', async () => {
  const { context, english, getElementById } = mainFixture();
  const audio = getElementById('globalAudioPlayer');
  const read = code => runInNewContext(code, context);
  let reject;
  audio.play = () => new Promise((_,fail) => {reject = fail;});
  read("craftActiveBtn={dataset:{title:'Satu',titleEn:'One',product:'A',audio:'a.mp3',link:'first'}}");
  getElementById('craftListenBtn').listeners.click();
  audio.play = async () => {};
  read("craftActiveBtn={dataset:{title:'Dua',titleEn:'Two',product:'B',audio:'b.mp3',link:'second'}}");
  getElementById('craftListenBtn').listeners.click();
  read("craftActiveBtn.dataset.titleEn = 'Changed'");
  reject(Error('stale'));
  await new Promise(resolve=>setImmediate(resolve));
  english.listeners.click();
  assert.equal(read('dockTitle.textContent'),'Two');
  assert.equal(read('dockActionLink.href'),'second');
  assert.equal(read('dockErrorState'),'');
  audio.paused = true;
  audio.play = async () => {throw Error('blocked');};
  await read('dockPlayPauseBtn.listeners.click()');
  assert.equal(read('dockErrorState'),'play');
  audio.play = async () => {};
  await read('dockPlayPauseBtn.listeners.click()');
  assert.equal(read('dockErrorState'),'');
});

test('language switching and the calculator work when browser storage is blocked', () => {
  const { document, english, beta, getElementById } = mainFixture();
  assert.equal(document.documentElement.lang, 'id');
  for (const label of beta) assert.equal(label.textContent, label.fallback);
  english.listeners.click();
  assert.equal(document.documentElement.lang, 'en');
  for (const label of beta) assert.notEqual(label.textContent, label.fallback);
  const duration = getElementById('calcDurationRange');
  duration.value = '8';
  duration.listeners.input();
  assert.equal(getElementById('calcTotalVal').textContent, 'Rp 2.640.000');
  assert.match(getElementById('calcWaBtn').href, /phone=6281225966778/);
});

test('closed beta directs visitors to two distinct responder forms without exposing Drive files', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const card = html.match(/id="saron-barung-beta"[^>]*>([\s\S]*?)<\/article>/)[1];
  assert.doesNotMatch(html, /drive\.google\.com\/file\/|docs\.google\.com\/spreadsheets\//);
  const links = Array.from(card.matchAll(/href="(https:\/\/docs\.google\.com\/forms\/d\/e\/[\w-]+\/viewform)"[^>]*data-i18n="(p_saron_\w+)"/g));
  assert.deepEqual(links.map(match => match[2]), ['p_saron_cta', 'p_saron_report']);
  assert.notEqual(links[0][1], links[1][1]);
  assert.equal(card.match(/<li\b/g).length, 6);
});
