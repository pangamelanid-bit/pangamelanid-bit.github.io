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

function mainFixture(now = '2026-12-28T00:00:00Z') {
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
    ([, i18n, fallback]) => ({ ...element(), dataset: { i18n }, fallback }));
  const registration = beta.find(item => item.dataset.i18n === 'p_saron_cta');
  registration.href = html.match(/href="([^"]+)"[^>]*data-i18n="p_saron_cta"/)[1];
  registration.removeAttribute = name => { delete registration[name]; };
  registration.setAttribute = (name, value) => { registration[name] = value; };
  const document = {
    ...element(),
    getElementById, documentElement: {}, body: element(),
    querySelector(selector) {
      return selector === 'a[data-i18n="' + registration.dataset.i18n + '"]' ? registration : null;
    },
    querySelectorAll(selector) {
      if (selector === '[data-i18n]') return beta;
      return selector === '.lang-btn' ? [english] : [];
    }
  };
  const localStorage = {
    getItem() { throw new Error('storage denied'); },
    setItem() { throw new Error('storage denied'); }
  };
  const timers = new Map();
  const context = {
    document, window: element(), localStorage, Audio: function () { return element(); }, console,
    setTimeout(fn, ms) { timers.set(fn, ms); return fn; },
    clearTimeout(fn) { timers.delete(fn); }
  };
  context.Date = class extends Date { static now() { return Date.parse(now); } };
  runInNewContext(script, context);
  return { context, document, english, beta, getElementById, registration, timers };
}

test('Pendaftaran tutup tepat 11 Januari 2027 pukul 23.59 WIB di kedua bahasa', () => {
  const open = mainFixture('2027-01-11T16:58:59Z');
  assert.match(open.registration.href, /\/viewform$/);
  open.english.listeners.click();
  assert.equal(open.registration.textContent, 'Apply for Closed Beta');
  const closed = mainFixture('2027-01-11T16:59:00Z');
  assert.equal(closed.registration.href, undefined);
  assert.equal(closed.registration['aria-disabled'], 'true');
  assert.equal(closed.registration.textContent, 'Pendaftaran ditutup');
  closed.english.listeners.click();
  assert.equal(closed.registration.textContent, 'Applications closed');
  assert.equal(closed.beta.find(item => item.dataset.i18n === 'p_saron_report').textContent, 'Submit Test Report');
});

test('Tab lama menutup pendaftaran saat timer, kembali ke tab, pemulihan halaman atau klik', () => {
  for (const trigger of ['timer', 'visibilitychange', 'pageshow', 'click', 'auxclick']) {
    const f = mainFixture('2027-01-11T16:58:59Z');
    f.english.listeners.click();
    const timer = f.context.updateRegistration;
    assert.equal(f.timers.get(timer), 1000);
    f.context.Date.now = () => Date.parse('2027-01-11T16:59:00Z');
    if (trigger === 'timer') timer();
    else if (trigger === 'visibilitychange') f.document.listeners.visibilitychange();
    else if (trigger === 'pageshow') f.context.window.listeners.pageshow();
    else {
      let blocked = false;
      f.registration.listeners[trigger]({ type: trigger, preventDefault() { blocked = true; } });
      assert.ok(blocked);
    }
    assert.equal(f.registration.href, undefined);
    assert.equal(f.registration.textContent, 'Applications closed');
    assert.equal(f.timers.has(timer), false);
  }
});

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
