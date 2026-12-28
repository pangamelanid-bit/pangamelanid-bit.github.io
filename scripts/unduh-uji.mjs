const name = 'PAN-Saron-Barung-0.1.0-Win64-RC04-R1-CLOSED-BETA.zip';
const size = 146959147;
const sha256 = 'd72da1987e42bf1acea65c76b837dbf548424bb9aa28cd9592c08729bd092178';
const report = 'https://docs.google.com/forms/d/e/1FAIpQLSdd42o74R_nuQ7Y-hoDeHerdkbmasKpOfETKvwV0zAAQ-vpHQ/viewform';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const headers = new Headers({
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
    });
    const reject = status => new Response(null, { status, headers });
    if (!env.DOWNLOAD_HOST || url.hostname !== env.DOWNLOAD_HOST ||
        !env.AUD || ctx.access?.aud !== env.AUD || !env.PESERTA_RC04_R1) return reject(403);
    let email;
    try {
      email = (await ctx.access.getIdentity())?.email?.trim().toLowerCase();
    } catch {
      return reject(503);
    }
    const allowed = env.PESERTA_RC04_R1.split(',').map(value => value.trim().toLowerCase());
    if (!email || allowed.length > 5 || new Set(allowed).size !== allowed.length ||
        allowed.some(e => !/^[^@\s,;<>]+@[^@\s,;<>]+$/.test(e)) || !allowed.includes(email)) return reject(403);
    if (request.method !== 'GET') {
      headers.set('Allow', 'GET');
      return reject(405);
    }
    const key = url.pathname.slice(1);
    if (key && key !== name) return reject(404);
    // ZIPS adalah binding lama untuk bucket simulasi. Sistem Sheets hanya menulis izin di sana.
    let grants;
    try {
      const data = await (await env.ZIPS.get('akses-rc04-r1.json'))?.json();
      if (data?.release !== 'RC04-R1') return reject(403);
      grants = data.grants;
    } catch {
      return reject(503);
    }
    if (!Array.isArray(grants) || grants.length > 5 ||
        new Set(grants.map(g => g?.email)).size !== grants.length) return reject(403);
    const grant = grants.find(g => g?.email === email);
    const now = Date.now();
    if (!grant ||
        !Number.isSafeInteger(grant.until) || !Number.isSafeInteger(grant.refreshBy) ||
        now >= grant.until || grant.until > now + 7 * 86400000 ||
        now >= grant.refreshBy || grant.refreshBy > now + 600000) return reject(403);
    if (!key) {
      headers.set('Content-Type', 'text/html; charset=utf-8');
      const deadline = new Date(grant.until).toLocaleString('id-ID', {timeZone: 'Asia/Jakarta'});
      return new Response(`<!doctype html><html lang="id"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>PAN Gamelan · Saron Barung RC04-R1</title>
<main><h1>Saron Barung VST3</h1><p>0.1.0 Beta · RC04-R1 · Closed Beta · Windows x64</p>
<p>Hanya untuk penerima undangan. Jangan bagikan ZIP atau OTP.</p>
<p><a href="/${name}" download>Unduh ZIP RC04-R1</a> (${size} byte)</p>
<p>${name}<br>SHA-256 <code>${sha256.slice(0,32)}<wbr>${sha256.slice(32)}</code></p>
<p>Cocokkan SHA-256 sebelum mengekstrak. Bila berbeda atau ada peringatan keamanan, hentikan dan laporkan.</p>
<p>Ikuti panduan pengujian di undangan. Laporkan juga jika instalasi gagal.</p>
<p><a href="${report}" rel="noreferrer">Kirim laporan uji</a> sebelum ${deadline} WIB dengan akun Google yang sama.</p>
</main></html>`, { headers });
    }
    let object;
    try {
      object = await env.RELEASES.get('verified/' + name);
    } catch {
      return reject(503);
    }
    if (!object) return reject(404);
    const hash = Array.from(new Uint8Array(object.checksums?.sha256),
      byte => byte.toString(16).padStart(2, '0')).join('');
    if (object.size !== size || hash !== sha256 || Date.now() >= Math.min(grant.until, grant.refreshBy)) {
      await object.body?.cancel?.().catch(() => {});
      return reject(503);
    }
    headers.set('Content-Type', 'application/zip');
    headers.set('Content-Disposition', `attachment; filename="${key}"`);
    headers.set('Content-Length', String(object.size));
    return new Response(object.body, { headers });
  },
};
