import { copyFileSync, mkdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { publicFiles } from '../studio-server.mjs';

const script = fileURLToPath(import.meta.url);
const root = dirname(dirname(script));

export function daftarPublik() {
  const files = publicFiles();
  files.add('index.html');
  files.add('.nojekyll');
  const html = readFileSync(join(root, 'index.html'), 'utf8');
  for (const [, asset] of html.matchAll(/["']((?:images\/(?:optimized\/)?[^"'\/]+\.(?:webp|jpg|png)|audio\/[^"'\/]+\.mp3))["']/gi)) {
    if (/[\\:\r\n]/.test(asset)) throw Error('Nama aset tidak valid');
    files.add(asset);
  }
  const manifest = JSON.parse(readFileSync(join(root, 'audio/studio/manifest.json'), 'utf8'));
  for (const instrument of manifest.instruments) {
    for (const notes of Object.values(instrument.scales)) {
      if (notes.some(note => !files.has(note.url))) throw Error('Periksa manifest Studio');
    }
  }
  for (const file of files) {
    const src = join(root, file);
    if (realpathSync.native(src) !== src || !statSync(src).isFile()) throw Error(file);
  }
  return files;
}

// Folder baru mencegah berkas lama ikut diterbitkan. Tidak mengunggah apa pun.
if (process.argv[1] && resolve(process.argv[1]) === script) {
  const files = daftarPublik();
  const dist = join(root, 'dist');
  mkdirSync(dist, { recursive: true });
  if (realpathSync.native(dist) !== dist) throw Error('Periksa direktori dist');
  const target = join(dist, 'web-' + Date.now());
  mkdirSync(target);
  for (const file of files) {
    const dest = join(target, file);
    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(join(root, file), dest);
  }
  console.log(files.size, 'berkas publik siap di', target);
}
