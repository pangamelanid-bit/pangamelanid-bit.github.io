import worker from '../scripts/unduh-uji.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { createHash, createHmac } from 'node:crypto';

const base = 'https://unduh.example.org/';
const env = { DOWNLOAD_HOST: new URL(base).hostname, AUD: 'uji', TESTER: 'uji@example.org', GRANTS: { get: async () => ({
  json: async () => ({ grants: [{ email: env.TESTER, until: Date.now()+100000, refreshBy: Date.now()+90000 }] })
}) } };
const access = { aud: env.AUD, getIdentity: async () => ({ email: env.TESTER }) };
const run = (path, ctx = { access }, options, bindings = env) =>
  worker.fetch(new Request(new URL(path, base), options), bindings, ctx);

function zip(key) {
  const small = key === 'PAN-SIMULASI-4096.zip';
  const hash = small ? '451553384c4faaaf0af85d12f37b5700fb77b786d0d80f3b5b837dd31605980f' : '2b287ff84bfc385752e23ea39159704688fe7eeccd0b28cbbc88ddbc916fb122';
  return { body:'ZIP', size:small ? 4096 : 147191628,
    checksums:{sha256:Uint8Array.from(Buffer.from(hash,'hex')).buffer} };
}

test('Gagal tertutup saat Access atau R2 gagal, ukuran atau SHA-256 salah', async () => {
  const key = 'PAN-SIMULASI-4096.zip';
  const fail = async () => { throw Error('offline'); };
  for (const get of [fail, async()=>({...zip(key),size:1}),async()=>({...zip(key),checksums:{}}),
    async()=>({...zip(key),checksums:{sha256:new ArrayBuffer(32)}})]) {
    assert.equal((await run(key,undefined,{}, {...env,ZIPS:{get}})).status,503);
  }
  assert.equal((await run(key,{access:{...access,getIdentity:fail}})).status,503);
  assert.equal((await run(key,undefined,{}, {...env,GRANTS:{get:fail}})).status,503);
});

test('Tolak sebelum membaca R2', async () => {
  const path = 'PAN-SIMULASI-4096.zip';
  assert.equal((await run(path, {}, { headers: { 'Cf-Access-Authenticated-User-Email': env.TESTER } })).status, 403);
  assert.equal((await run(path, { access: { ...access, aud: 'lain' } })).status, 403);
  assert.equal((await run(path, undefined, {}, { ...env, TESTER: 'lain@example.org' })).status, 403);
  assert.equal((await run('https://example.org/' + path)).status, 403);
  assert.equal((await run(path, undefined, {}, { ...env, DOWNLOAD_HOST: '' })).status, 403);
  assert.equal((await run('RC01.zip')).status, 404);
  assert.equal((await run(path, undefined, { method: 'POST' })).status, 405);
});

test('Hanya dua ZIP simulasi tersedia dan tidak disimpan cache', async () => {
  const html = await (await run('/')).text();
  for (const key of ['PAN-SIMULASI-4096.zip', 'PAN-SIMULASI-147191628.zip']) {
    assert.ok(html.includes('/' + key));
    const ZIPS = { get: async name => name === key && zip(name) };
    assert.ok(html.includes(Buffer.from(zip(key).checksums.sha256).toString('hex')));
    assert.ok(html.includes(zip(key).size + ' byte'));
    const response = await run(key, undefined, {}, { ...env, ZIPS });
    assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
    assert.equal(response.headers.get('Content-Disposition'), `attachment; filename="${key}"`);
    assert.equal(await response.text(), 'ZIP');
  }
});

test('Sheets → R2 → Worker: seleksi, tenggat, validasi, pencabutan dan gangguan', async () => {
  const email = 'akun@example.org', now = Date.now(), day = 86400000;
  const header = ['Cap waktu','Alamat Email', ...Array(8).fill(''),'Seleksi','Akses WIB','Undangan WIB','Tenggat WIB','','','','Catatan'];
  const row = [new Date(now-2*day), email, ...Array(8).fill(''),'Cadangan','',new Date(now-day),'','','','','UJI-5C'];
  const Testers = [header,row], Reports = [['Cap waktu','Alamat Email','Versi plugin']];
  Reports[0][14] = 'Validasi';
  let grant, reads = 0, status = 200;
  let roster = '', onRead, account = '0'.repeat(32);
  const writes = [];
  const ctx = {
    LockService: {getScriptLock: () => ({tryLock: () => true, releaseLock() {}})},
    SpreadsheetApp: {flush(){},getActiveSpreadsheet: () => ({
      getSpreadsheetTimeZone: () => 'Asia/Jakarta',
      getSheetByName(name) {
        const rows = {Testers,Reports}[name];
        return {getLastRow: () => rows.length, getRange: (r,c,n) => ({
          getValues: () => {if(name==='Testers') onRead?.(); return rows.slice(r-1,r-1+n).map(a=>a.slice());},
          setValue: v => {rows[r-1][c-1] = v;}
        })};
      }
    })},
    Utilities: {Charset:{},DigestAlgorithm:{},newBlob:s=>({getBytes:()=>Buffer.from(s)}),
      computeDigest: (_,s) => [...createHash('sha256').update(s).digest()],
      computeHmacSha256Signature:(v,k)=>[...createHmac('sha256',Buffer.from(k)).update(v).digest()]},
    PropertiesService:{getScriptProperties:()=>({getProperties:()=>({R2_ACCOUNT_ID:account,R2_ID:'test',R2_SECRET:'dummy',PESERTA_5D:roster})})},
    UrlFetchApp:{fetch(url,options){
      assert.equal(url,'https://' + account + '.r2.cloudflarestorage.com/pan-gamelan-izin-uji/akses-5c.json');
      assert.equal(options.method,'put');
      if(status===200) {grant=JSON.parse(options.payload); writes.push(grant);}
      return {getResponseCode:()=>status};
    }}
  };
  const source = readFileSync(new URL('../scripts/saron-beta.gs',import.meta.url),'utf8');
  runInNewContext(source,ctx);
  const bindings = {DOWNLOAD_HOST:env.DOWNLOAD_HOST,AUD:env.AUD,TESTER:email,
    GRANTS:{get:async()=>grant && {json:async()=>grant}},
    ZIPS:{get:async key=>{reads++; return zip(key);}}};
  const request = async (path='PAN-SIMULASI-4096.zip') => (await run(path,
    {access:{...access,getIdentity:async()=>({email})}}, {}, bindings)).status;
  assert.equal(await request(),403);
  for (account of [undefined, 'invalid']) assert.throws(ctx.sinkron5C, /R2_ACCOUNT_ID/);
  assert.equal(writes.length, 0);
  account = '0'.repeat(32);
  ctx.sinkron5C();
  assert.equal(await request(),403);
  row[10]='Dipilih';
  ctx.sinkron5C();
  assert.equal(await request(),403);
  roster=email;
  let count = 0;
  onRead = () => { if(++count===2) row[10]='Mundur'; };
  assert.throws(ctx.sinkron5C,/berubah/);
  assert.ok(writes.every(w=>!w.grants?.length));
  assert.equal(row[11],'');
  row[10]='Dipilih';
  count = 0;
  onRead = () => { if(++count===3) roster=''; };
  assert.throws(ctx.sinkron5C,/berubah/);
  assert.equal(writes.at(-2).grants.length,1);
  assert.equal(writes.at(-1).grants,undefined);
  assert.equal(await request(),403);
  assert.equal(row[11],'');
  onRead = undefined;
  roster=email;
  row[10]='Dipilih';
  status=500;
  assert.throws(ctx.sinkron5C,/500/);
  assert.equal(row[11],'');
  status=200;
  ctx.SpreadsheetApp.flush = () => {throw Error('gagal simpan');};
  assert.throws(ctx.sinkron5C,/gagal simpan/);
  assert.equal(await request(),403);
  ctx.SpreadsheetApp.flush = () => {};
  row[11]='';
  ctx.sinkron5C();
  assert.equal(grant.grants[0].until,+row[11]+7*day);
  assert.equal(await request(),200);
  assert.equal(await request('akses-5c.json'),404);
  grant.grants[0].refreshBy=now;
  assert.equal(await request(),403);
  Testers.push([...row]);
  ctx.sinkron5C();
  assert.equal(await request(),403);
  Testers.pop();
  const report=[new Date(),email.toUpperCase(),'0.1.0 beta'];
  Reports.push(report);
  report[14]='Perlu dilengkapi';
  ctx.sinkron5C();
  assert.equal(await request('/'),200);
  report[14]='Valid';
  report[0]=new Date(now-2*day);
  ctx.sinkron5C();
  assert.equal(await request('/'),200);
  report[0]=new Date();
  ctx.sinkron5C();
  assert.equal(await request(),403);
  report[2]='0.1.1';
  ctx.sinkron5C();
  assert.equal(await request(),200);
  grant.grants[0].until=now;
  assert.equal(await request(),403);
  row[10]='Mundur';
  ctx.sinkron5C();
  assert.equal(await request(),403);
  assert.equal(reads,2);
  const users = Array.from({length:6},(_,i)=>`uji${i}@example.org`);
  for(const user of users) {
    const r = [...row];
    r[1]=user; r[10]='Dipilih'; r[11]='';
    Testers.push(r);
  }
  bindings.TESTER=roster=users.slice(0,5).join(',');
  const check = async email => (await run('/',{access:{...access,getIdentity:async()=>({email})}}, {},bindings)).status;
  ctx.sinkron5C();
  assert.equal(grant.grants.length,5);
  assert.equal(Testers.at(-1)[11],'');
  for(let mask=0;mask<32;mask++){
    for(let i=0;i<5;i++) Testers[i+2][10]=(mask & (1<<i))?'Dipilih':'Mundur';
    ctx.sinkron5C();
    for(const [i,user] of users.entries()) assert.equal(await check(user),mask & (1<<i)?200:403);
  }
  grant.grants.push({...grant.grants[0],email:users[5]});
  assert.equal(await check(users[0]),403);
  roster=users.join(',');
  assert.throws(ctx.sinkron5C,/Maksimal/);
  assert.equal(await check(users[0]),403);
});
