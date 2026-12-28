import worker from '../scripts/unduh-uji.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { createHash, createHmac } from 'node:crypto';

const base = 'https://unduh.example.org/';
const candidate = 'PAN-Saron-Barung-0.1.0-Win64-RC04-R1-CLOSED-BETA.zip';
const env = { DOWNLOAD_HOST: new URL(base).hostname, AUD: 'uji', PESERTA_RC04_R1: 'uji@example.org', ZIPS: { get: async () => ({
  json: async () => ({ release: 'RC04-R1', grants: [{ email: env.PESERTA_RC04_R1, until: Date.now()+100000, refreshBy: Date.now()+90000 }] })
}) } };
const access = { aud: env.AUD, getIdentity: async () => ({ email: env.PESERTA_RC04_R1 }) };
const run = (path, ctx = { access }, options, bindings = env) =>
  worker.fetch(new Request(new URL(path, base), options), bindings, ctx);

function zip(key) {
  assert.equal(key, 'verified/' + candidate);
  const hash = 'd72da1987e42bf1acea65c76b837dbf548424bb9aa28cd9592c08729bd092178';
  return { body:'ZIP', size:146959147,
    checksums:{sha256:Uint8Array.from(Buffer.from(hash,'hex')).buffer} };
}

test('Gagal tertutup saat Access atau R2 gagal, ukuran atau SHA-256 salah', async () => {
  const key = candidate;
  const fail = async () => { throw Error('offline'); };
  for (const get of [fail, async()=>({...zip('verified/' + key),size:1}),async()=>({...zip('verified/' + key),checksums:{}}),
    async()=>({...zip('verified/' + key),checksums:{sha256:new ArrayBuffer(32)}})]) {
    assert.equal((await run(key,undefined,{}, {...env,RELEASES:{get}})).status,503);
  }
  assert.equal((await run(key,{access:{...access,getIdentity:fail}})).status,503);
  assert.equal((await run(key,undefined,{}, {...env,ZIPS:{get:fail}})).status,503);
});

test('Tolak sebelum membaca R2', async () => {
  const path = candidate;
  assert.equal((await run(path, {}, { headers: { 'Cf-Access-Authenticated-User-Email': env.PESERTA_RC04_R1 } })).status, 403);
  assert.equal((await run(path, { access: { ...access, aud: 'lain' } })).status, 403);
  assert.equal((await run(path, undefined, {}, { ...env, PESERTA_RC04_R1: 'lain@example.org' })).status, 403);
  assert.equal((await run('https://example.org/' + path)).status, 403);
  assert.equal((await run(path, undefined, {}, { ...env, DOWNLOAD_HOST: '' })).status, 403);
  assert.equal((await run('RC01.zip')).status, 404);
  assert.equal((await run('PAN-Saron-Barung-0.1.0-Win64-RC04-R1-INTERNAL.zip')).status, 404);
  assert.equal((await run(path, undefined, { method: 'POST' })).status, 405);
});

test('Hanya RC04-R1 terverifikasi tersedia, tanpa cache, dengan formulir website yang sama', async () => {
  const html = await (await run('/')).text();
  const RELEASES = { get: async key => zip(key) };
  const data = zip('verified/' + candidate);
  assert.ok(html.includes('/' + candidate));
  assert.ok(html.replace('<wbr>','').includes(Buffer.from(data.checksums.sha256).toString('hex')));
  assert.ok(html.includes(data.size + ' byte'));
  const link = html.match(/href="(https:\/\/docs.google.com\/forms\/[^"]+)"/)[1];
  assert.ok(readFileSync(new URL('../index.html',import.meta.url),'utf8').includes(link));
  const response = await run(candidate, undefined, {}, { ...env, RELEASES });
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
  assert.equal(response.headers.get('Content-Disposition'), `attachment; filename="${candidate}"`);
  assert.equal(await response.text(), 'ZIP');
});

test('Izin lama dan jalur penyimpanan tidak dapat membuka RC04-R1', async () => {
  for (const path of ['PAN-SIMULASI-4096.zip','PAN-SIMULASI-147191628.zip','verified/' + candidate,'akses-rc04-r1.json']) {
    assert.equal((await run(path)).status,404);
  }
  const email = env.PESERTA_RC04_R1;
  for (const list of [undefined, '', email + ',' + email, email + ',invalid']) {
    assert.equal((await run('/', undefined, {}, {...env, TESTER:email, PESERTA_RC04_R1:list})).status,403);
  }
  const old = await (await env.ZIPS.get()).json();
  delete old.release;
  assert.equal((await run('/', undefined, {}, {...env, ZIPS:{get:async()=>({json:async()=>old})}})).status,403);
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
        return {getLastRow: () => rows.length, getRange: (r,c,n,w) => ({
          getValues: () => {if(name==='Testers') onRead?.(); return rows.slice(r-1,r-1+n).map(a=>a.slice(c-1,c-1+w));},
          setValue: v => {rows[r-1][c-1] = v;}
        })};
      }
    })},
    Utilities: {Charset:{},DigestAlgorithm:{},newBlob:s=>({getBytes:()=>Buffer.from(s)}),
      computeDigest: (_,s) => [...createHash('sha256').update(s).digest()],
      computeHmacSha256Signature:(v,k)=>[...createHmac('sha256',Buffer.from(k)).update(v).digest()]},
    PropertiesService:{getScriptProperties:()=>({getProperties:()=>({R2_ACCOUNT_ID:account,R2_ID:'test',R2_SECRET:'dummy',PESERTA_5D:email,PESERTA_RC04_R1:roster})})},
    UrlFetchApp:{fetch(url,options){
      assert.equal(url,'https://' + account + '.r2.cloudflarestorage.com/pan-gamelan-uji-5a/akses-rc04-r1.json');
      assert.equal(options.method,'put');
      if(status===200) {grant=JSON.parse(options.payload); writes.push(grant);}
      return {getResponseCode:()=>status};
    }}
  };
  const source = readFileSync(new URL('../scripts/saron-beta.gs',import.meta.url),'utf8');
  runInNewContext(source,ctx);
  const bindings = {DOWNLOAD_HOST:env.DOWNLOAD_HOST,AUD:env.AUD,PESERTA_RC04_R1:email,
    ZIPS:{get:async key=>key==='akses-rc04-r1.json' && grant && {json:async()=>grant}},
    RELEASES:{get:async key=>{reads++; return zip(key);}}};
  const request = async (path=candidate) => (await run(path,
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
  ctx.sinkron5C();
  assert.equal(await request(),403);
  assert.equal(row[11],'');
  row[17]='RILIS';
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
  report[16]=' simulasi ';
  ctx.sinkron5C();
  assert.equal(await request('/'),200);
  report[16]='';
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
  bindings.PESERTA_RC04_R1=roster=users.slice(0,5).join(',');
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
