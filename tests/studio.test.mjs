import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EventEmitter } from 'node:events';
import { InstrumentStage } from '../studio/instruments-svg.js';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { GamelanAudioEngine } from '../studio/audio-engine.js';
import { MultiplayerManager } from '../studio/multiplayer.js';

const app = readFileSync(new URL('../studio/studio-app.js', import.meta.url),'utf8');

function peerFixture(t) {
  t.mock.timers.enable({apis:['setTimeout','setInterval']});
  const states = [];
  const m = new MultiplayerManager({onStatusChange:status=>states.push(status)});
  m._probeRelay = async () => false;
  class Peer extends EventEmitter {
    connect(id) {
      this.conn = Object.assign(new EventEmitter(), {
        peer:id, send(){}, close(){this.open=false; this.closed=true; this.emit('close');}
      });
      return this.conn;
    }
    destroy() { this.destroyed = true; }
  }
  globalThis.window = {Peer};
  t.after(()=>{m.leaveRoom(); delete globalThis.window;});
  return {m, states};
}

test('PeerJS mengabaikan host dan tamu yang terbuka setelah batas waktu', async t => {
  const {m,states} = peerFixture(t);
  const hosting = m.createRoom('Ayu','PAN-1234');
  await Promise.resolve();
  const host = m.peer;
  t.mock.timers.tick(15000);
  assert.equal(await hosting,null);
  assert.equal(host.destroyed,true);
  const joining = m.joinRoom('PAN-1234','Budi');
  await Promise.resolve();
  const guest = m.peer;
  host.emit('open','host');
  const stale = host.connect('late');
  host.emit('connection',stale);
  assert.equal(stale.closed,true);
  guest.emit('open','guest');
  t.mock.timers.tick(15000);
  assert.equal(await joining,false);
  assert.equal(guest.destroyed,true);
  guest.conn.emit('open');
  assert.equal(guest.conn.closed,true);
  assert.equal(m.connections.size,0);
  assert.equal(m.peer,null);
  assert.equal(m.roomCode,null);
  assert.equal(states.includes('connected'),false);
  assert.equal(states.at(-1),'error');
});

test('Keluar membatalkan koneksi tertunda dan putus dari host menghentikan sinkronisasi jam', async t => {
  const {m,states} = peerFixture(t);
  const first = m.joinRoom('1234','Ayu');
  await Promise.resolve();
  m.leaveRoom();
  assert.equal(await first,false);
  const next = m.joinRoom('1234','Ayu');
  await Promise.resolve();
  m.peer.emit('open','guest');
  const conn = m.peer.conn;
  conn.open = true;
  conn.emit('open');
  assert.equal(await next,true);
  assert.ok(m._clockPingTimer);
  assert.equal(m._clockBurstTimers.length,3);
  conn.close();
  assert.equal(m._clockPingTimer,null);
  assert.deepEqual(m._clockBurstTimers,[]);
  assert.equal(states.at(-1),'error');
});

test('Relay mengabaikan ready setelah timeout dan masih bisa membuat room baru', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const states = [];
  const m = new MultiplayerManager({onStatusChange:status=>states.push(status)});
  m._probeRelay = async () => true;
  const original = Object.getOwnPropertyDescriptor(globalThis,'EventSource');
  globalThis.EventSource = class extends EventEmitter {
    addEventListener(type, callback) { this.on(type,callback); }
    close() { this.closed = true; }
  };
  t.after(()=>{
    m.leaveRoom();
    if (original) Object.defineProperty(globalThis,'EventSource',original);
    else delete globalThis.EventSource;
  });
  const ready = {data:JSON.stringify({room:'PAN-1234',hostId:'host'}),lastEventId:'test'};
  for (const host of [true,false]) {
    const joining = host ? m.createRoom('Ayu','PAN-1234') : m.joinRoom('1234','Ayu');
    await Promise.resolve();
    const es = m.eventSource;
    t.mock.timers.tick(15000);
    assert.equal(await joining,host ? null : false);
    assert.equal(es.closed,true);
    es.emit('ready',ready);
    assert.equal(m.eventSource,null);
    assert.equal(states.at(-1),'error');
  }
  const room = m.createRoom('Ayu','PAN-1234');
  await Promise.resolve();
  m.eventSource.emit('ready',ready);
  assert.equal(await room,'PAN-1234');
  assert.equal(states.at(-1),'connected');
});

test('Relay 410 hanya menutup penerima lama dan mempertahankan room host', async t => {
  const m = new MultiplayerManager({});
  const es = m.eventSource = {close(){}};
  m.isHost = true;
  t.mock.method(globalThis,'fetch',async()=>({ok:false,status:410}));
  const add = id => {
    const conn = m._createRelayConn(id,'R','host','test');
    m.setupConnection(conn);
    m.connections.set(id,conn);
    conn.open = true;
    return conn;
  };
  add('a');
  const b = add('b');
  const pending = m._postRelay('R','host','a',{},'test');
  const replacement = add('a');
  await pending;
  assert.equal(replacement.open,true);
  await m._postRelay('R','host','a',{},'test');
  assert.equal(m.connections.has('a'),false);
  assert.equal(m.connections.get('b'),b);
  assert.equal(m.eventSource,es);
});

test('Label dan tombol dari katalog tampil sebagai teks, solmisasi dan SVG tetap tersedia', t => {
  globalThis.document = {createElement:()=>({
    dataset:{},style:{setProperty(){}},children:[],addEventListener(){},
    setAttribute(k,v){this[k]=v;},appendChild(el){this.children.push(el);return el;}
  })};
  t.after(()=>{delete globalThis.document;});
  const stage = Object.create(InstrumentStage.prototype);
  stage.currentInstrument = {name:'Saron'};
  stage.padElements = new Map();
  const note = {id:'1', label:'<b>Satu</b>', key:'<i>A</i>'};
  const pad = stage.createPad(note,'bilah',0,1);
  const [group,key] = pad.children;
  assert.doesNotMatch(pad.innerHTML, /<b>|<i>/);
  assert.equal(group.children[0].textContent,note.label);
  assert.equal(group.children[1].textContent,'Ji');
  assert.equal(key.textContent,note.key);
  assert.equal(key['aria-hidden'],'true');
  assert.equal(pad['aria-label'],'Saron nada ' + note.label);
  const plain = stage.createPad({id:'tak',label:'Tak'},'kendhang',0,1);
  assert.match(plain.innerHTML, /<svg/);
  assert.equal(plain.children.length,1);
  assert.equal(plain.children[0].children.length,1);
});

test('Host menyaring data pemain dan hanya meneruskan nada katalog', () => {
  const hits = [], forwarded = [], controls = [];
  const manager = new MultiplayerManager({
    onRemoteHit: data => hits.push(data), onRemoteTempo: t => controls.push(t),
    onRemoteTune: t => controls.push(t), onTempoRequest: t => controls.push(t)
  });
  manager.instruments = [{ id:'saron', scales:{pelog:[{id:'1',url:'sample'}]} }];
  manager.isHost = true;
  const profile = {instId:'saron',scale:'pelog',name:'Ayu'};
  const send = data => manager.handleMessage('guest',data);
  send({type:'profile',profile:{...profile,scale:'constructor'}});
  assert.equal(manager.roster.size,0);
  send({type:'hello',profile:{...profile,isHost:true,id:'host'}});
  assert.equal(manager.roster.get('guest').isHost,false);
  manager.broadcast = data => forwarded.push(data);
  const hit = {...profile,type:'hit',noteId:'1',velocity:0.9,senderId:'host',url:'unlisted'};
  for(const fields of [{noteId:'2'},{scale:'constructor'},{velocity:Infinity},{velocity:-1},{instId:'unknown'}]) send({...hit,...fields});
  send({type:'emote',text:'a'.repeat(65)});
  send({type:'tempo_request',bpm:NaN,running:true});
  assert.equal(forwarded.length,0);
  send(hit);
  assert.deepEqual(hits,forwarded);
  assert.equal(hits[0].senderId,'guest');
  assert.equal(hits[0].senderName,'Ayu');
  assert.equal(hits[0].url,undefined);
  send({...hit,type:'damp',noteId:null});
  assert.equal(forwarded.length,2);
  manager.isHost=false;
  manager.hostPeerId='host';
  manager.handleMessage('host',{type:'tempo',bpm:181,running:true});
  manager.handleMessage('host',{type:'tune',cents:Infinity});
  send(hit);
  assert.equal(hits.length,1);
  assert.equal(controls.length,0);
});

test('Relay gagal membersihkan sesi aktif tanpa memutus sesi pengganti', async t => {
  const states = [];
  const m = new MultiplayerManager({onStatusChange:state=>states.push(state)});
  let closed = 0;
  const original = globalThis.fetch;
  t.after(()=>{globalThis.fetch=original;});
  for(const status of [403,404,0]) {
    m.eventSource = {close(){closed++;}};
    globalThis.fetch = async () => {
      if (!status) throw Error('offline');
      return {ok:false,status};
    };
    await m._postRelay('R','a','b',{},'test');
    assert.equal(m.eventSource,null);
    assert.equal(states.at(-1),'error');
    assert.equal(m._manuallyLeaving,false);
  }
  m.eventSource = {close(){closed++;}};
  const pending = m._postRelay('R','a','b',{},'test');
  const next = m.eventSource = {close(){closed++;}};
  await pending;
  assert.equal(m.eventSource,next);
  assert.equal(closed,3);
});

test('Timer visual dibuang setelah ketukan dan saat metronom berhenti', () => {
  const callbacks = new Map();
  let id = 0;
  const ctx = {
    metroRunning:true, metroBpm:120, metroAnchorHostMs:1000, metroLastScheduledIndex:-1,
    metroVisualTimers:new Set(), metroTimer:null, mp:{getHostNowMs:()=>1000},
    engine:{playMetronomeAccent(){}}, updateGatraDots(){},
    setTimeout(fn){callbacks.set(++id,fn); return id;},clearTimeout(key){callbacks.delete(key);}
  };
  runInNewContext(app.slice(app.indexOf('function clearMetroTimers'), app.indexOf('\n}',app.indexOf('function scheduleNextMetroBeats'))+2),ctx);
  ctx.scheduleNextMetroBeats();
  assert.equal(ctx.metroVisualTimers.size,1);
  callbacks.get(1)();
  assert.equal(ctx.metroVisualTimers.size,0);
  ctx.mp.getHostNowMs=()=>1500;
  ctx.scheduleNextMetroBeats();
  assert.equal(ctx.metroVisualTimers.size,1);
  ctx.clearMetroTimers();
  assert.equal(ctx.metroVisualTimers.size,0);
  assert.equal(callbacks.has(3),false);
});

test('Perekaman MP4, kegagalan dan pemulihan tidak mencampur rekaman', async () => {
  const label={}, downloads=[], notices=[];
  const el={recordTime:{},recordBtn:{classList:{add(){},remove(){}},setAttribute(){},querySelector:()=>label}};
  class Recorder {
    static isTypeSupported(type){return type==='audio/mp4';}
    constructor(stream,{mimeType}){this.mimeType=mimeType;}
    start(){}
    stop(){this.ondataavailable({data:new Blob(['ok'])});this.onstop();}
  }
  const ctx={
    el, Blob, window:{MediaRecorder:Recorder}, mediaRecorder:null,recordTimer:null,
    document:{createElement:()=>({click(){downloads.push(this.download);}})},
    engine:{getRecordingStream:()=>({}),unlock:async()=>{}}, URL,
    setTimeout:fn=>fn(),setInterval:()=>1,clearInterval(){},showToast:(_,type)=>notices.push(type)
  };
  runInNewContext(app.slice(app.indexOf('function resetRecorder'),app.indexOf('async function init()')),ctx);
  await ctx.toggleRecording();
  assert.equal(ctx.mediaRecorder.mimeType,'audio/mp4');
  const old = ctx.mediaRecorder;
  old.onerror();
  assert.equal(el.recordBtn.disabled,false);
  assert.equal(notices.at(-1),'warn');
  await ctx.toggleRecording();
  old.onstop();
  await ctx.toggleRecording();
  assert.equal(downloads.length,1);
  assert.match(downloads[0],/\.m4a$/);
  assert.equal(el.recordTime.textContent,'00:00');
  Recorder.prototype.start = () => {throw Error('blocked');};
  await ctx.toggleRecording();
  assert.equal(ctx.mediaRecorder,null);
  assert.equal(el.recordBtn.disabled,false);
  assert.equal(notices.at(-1),'warn');
});

test('a missing sample keeps the instrument unready until a retry succeeds', async () => {
  const engine = new GamelanAudioEngine();
  engine.ctx = {};
  const notes = [{ url: 'first' }, { url: 'second' }];
  engine.fetchAndDecode = async (url) => url === 'first' ? {} : null;
  const progress = [];

  assert.equal(await engine.loadInstrument('saron', 'pelog', notes, (fraction) => progress.push(fraction)), false);
  assert.equal(engine.isInstrumentLoaded('saron', 'pelog'), false);
  assert.deepEqual(progress, [0.5]);

  engine.fetchAndDecode = async () => ({});
  assert.equal(await engine.loadInstrument('saron', 'pelog', notes), true);
  assert.equal(engine.isInstrumentLoaded('saron', 'pelog'), true);
  assert.equal(engine.isInstrumentLoaded('saron', 'slendro'), false);
});

test('remote instruments are preloaded once per roster, using only manifest samples', async () => {
  const engine = new GamelanAudioEngine();
  const loaded = [];
  engine.loadInstrument = async (...args) => { loaded.push(args); };
  const notes = [{ url: 'sample' }];
  const instruments = [{ id: 'saron', scales: { pelog: notes } }];
  await engine.preloadRemoteInstruments([
    { id: 'self', instId: 'saron', scale: 'pelog' },
    { id: 'one', instId: 'saron', scale: 'pelog' },
    { id: 'two', instId: 'saron', scale: 'pelog' },
    { id: 'unknown', instId: 'unknown', scale: 'pelog' },
    { id: 'bad-scale', instId: 'saron', scale: 'constructor' }
  ], instruments, 'self');
  assert.deepEqual(loaded, [['saron', 'pelog', notes]]);
});

test('only the connected host can publish room tempo and tuning', () => {
  const received = [];
  const manager = new MultiplayerManager({
    onRemoteTempo: (data) => received.push(data.type),
    onRemoteTune: (data) => received.push(data.type),
    onTempoRequest: (data) => received.push(data.type)
  });
  const tempo = { type: 'tempo', bpm: 96, running: true };
  const tune = { type: 'tune', cents: -20 };

  manager.isHost = true;
  manager.handleMessage('guest', tempo);
  manager.handleMessage('guest', tune);
  manager.handleMessage('guest', { ...tempo, type: 'tempo_request' });
  assert.deepEqual(received, ['tempo_request']);

  manager.isHost = false;
  manager.hostPeerId = 'host';
  manager.handleMessage('host', tempo);
  manager.handleMessage('host', tune);
  assert.deepEqual(received, ['tempo_request', 'tempo', 'tune']);
});
