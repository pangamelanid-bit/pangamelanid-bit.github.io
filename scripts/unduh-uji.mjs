const files = new Map([
  ['PAN-SIMULASI-4096.zip', { size: 4096, sha256: '451553384c4faaaf0af85d12f37b5700fb77b786d0d80f3b5b837dd31605980f' }],
  ['PAN-SIMULASI-147191628.zip', { size: 147191628, sha256: '2b287ff84bfc385752e23ea39159704688fe7eeccd0b28cbbc88ddbc916fb122' }],
]);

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
        !env.AUD || ctx.access?.aud !== env.AUD || !env.TESTER) return reject(403);
    let email;
    try {
      email = (await ctx.access.getIdentity())?.email?.trim().toLowerCase();
    } catch {
      return reject(503);
    }
    const allowed = env.TESTER.split(',').map(value => value.trim().toLowerCase());
    if (!email || allowed.length > 5 || !allowed.includes(email)) return reject(403);
    if (request.method !== 'GET') {
      headers.set('Allow', 'GET');
      return reject(405);
    }
    const key = url.pathname.slice(1);
    if (key && !files.has(key)) return reject(404);
    // Periksa izin pada setiap permintaan, termasuk sesi OTP yang masih berlaku.
    let grants;
    try {
      grants = (await (await env.GRANTS.get('akses-5c.json'))?.json())?.grants;
    } catch {
      return reject(503);
    }
    if (!Array.isArray(grants) || grants.length > 5 ||
        new Set(grants.map(g => g?.email)).size !== grants.length) return reject(403);
    const grant = grants.find(g => g?.email === email);
    const now = Date.now();
    if (!grant ||
        !Number.isSafeInteger(grant.until) || !Number.isSafeInteger(grant.refreshBy) ||
        now >= grant.until || now >= grant.refreshBy || grant.refreshBy > now + 600000) return reject(403);
    if (!key) {
      headers.set('Content-Type', 'text/html; charset=utf-8');
      const links = [...files].map(([name, info]) =>
        '<p><a href="/' + name + '" download>' + name + '</a> (' + info.size +
        ' byte)<br>SHA-256 <code>' + info.sha256 + '</code></p>');
      return new Response('<!doctype html><html lang="id"><title>Uji PAN Gamelan</title>' +
        '<h1>PAN Gamelan · Uji unduhan internal</h1><p>Simulasi versi 1. Kedua ZIP ini hanya berisi data simulasi.</p>' +
        '<p>Tenggat laporan: ' + new Date(grant.until).toLocaleString('id-ID', {timeZone: 'Asia/Jakarta'}) +
        ' WIB</p>' + links.join('') + '</html>', { headers });
    }
    let object;
    try {
      object = await env.ZIPS.get(key);
    } catch {
      return reject(503);
    }
    if (!object) return reject(404);
    const expected = files.get(key);
    const hash = Array.from(new Uint8Array(object.checksums?.sha256),
      byte => byte.toString(16).padStart(2, '0')).join('');
    if (object.size !== expected.size || hash !== expected.sha256) {
      await object.body?.cancel?.().catch(() => {});
      return reject(503);
    }
    headers.set('Content-Type', 'application/zip');
    headers.set('Content-Disposition', `attachment; filename="${key}"`);
    headers.set('Content-Length', String(object.size));
    return new Response(object.body, { headers });
  },
};
