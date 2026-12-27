import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../scripts/saron-beta.gs', import.meta.url), 'utf8');
const day = 86400000;
const now = Date.now();

function pilot(age, { simulate = false, fail = false, quota = 10, beforeSend } = {}) {
  const header = Array(10).fill('');
  header[1] = 'Alamat Email';
  header.push('Seleksi', 'Akses WIB', 'Undangan WIB', 'Tenggat WIB', 'Status laporan', 'Pengingat H+3', 'Pengingat H+6', 'Catatan');
  const row = Array(18).fill('');
  row[1] = 'pilot@example.invalid';
  row[10] = 'Dipilih';
  row[17] = 'RILIS';
  row[11] = new Date(now - (age + 1) * day);
  row[12] = new Date(now - age * day);
  const Testers = [header, row];
  const Reports = [['Cap waktu', 'Alamat Email', 'Versi plugin yang diuji']];
  const sent = [];
  const book = {
    getSpreadsheetTimeZone: () => 'Asia/Jakarta',
    getSheetByName(name) {
      const rows = { Testers, Reports }[name];
      return {
        getLastRow: () => rows.length,
        getRange(r, c, n, w) {
          return {
            getValues: () => rows.slice(r-1, r-1+n).map(a => a.slice(c-1, c-1+w)),
            isBlank: () => rows[r-1][c-1] === '',
            setValue: value => { rows[r-1][c-1] = value; }
          };
        }
      };
    }
  };
  const ctx = {
    Date, console: { log() {} },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    SpreadsheetApp: { getActiveSpreadsheet: () => book, flush() {} },
    Utilities: { formatDate: d => d.toISOString() },
    MailApp: {
      getRemainingDailyQuota: () => { beforeSend?.(row); return quota; },
      sendEmail(...args) {
        sent.push(args);
        if (fail) throw Error('simulated failure');
      }
    }
  };
  runInNewContext(simulate ? source : source.replace('const SIMULASI = true', 'const SIMULASI = false'), ctx);
  return { row, Testers, Reports, sent, run: ctx.pengingatSaron };
}

test('Hanya baris RILIS dan laporan sejak undangan yang berlaku', () => {
  for(const label of ['', ' UJI-5C ', 'uji-5d', 'lain']) {
    const p = pilot(3);
    p.row[17] = label;
    p.run();
    assert.equal(p.sent.length,0);
  }
  const p = pilot(3);
  p.Reports.push([new Date(now-4*day),p.row[1],'0.1.0']);
  p.run();
  assert.equal(p.sent.length,1);
  p.Testers[0][17] = 'lain';
  assert.throws(p.run,/kolom/);
});

test('Pengingat memeriksa ulang penanda dan mengisolasi kesalahan waktu laporan', () => {
  const changed = pilot(3, { beforeSend: row => {row[17]='UJI-5C';} });
  changed.run();
  assert.equal(changed.sent.length,0);
  assert.equal(changed.row[15],'');
  for (const time of ['', new Date(now + day)]) {
    const p = pilot(3);
    const second = [...p.row];
    second[1] = 'second@example.invalid';
    p.Testers.push(second);
    p.Reports.push([time,p.row[1],'0.1.0']);
    assert.throws(p.run,/waktu laporan/);
    assert.equal(p.sent.length,1);
    assert.equal(p.sent[0][0],second[1]);
  }
});

test('Sheets dates from another runtime work for access, invitation and H+3', () => {
  const p = pilot(6);
  const otherDate = runInNewContext('ms => new Date(ms)');
  for (const i of [11, 12]) p.row[i] = otherDate(+p.row[i]);
  p.row[15] = otherDate(now - 3 * day);
  p.run();
  assert.equal(p.sent.length, 1);
  assert.match(p.sent[0][1], /H\+6$/);
});

test('simulation is the default and never writes or sends', () => {
  const p = pilot(3, { simulate: true });
  p.run();
  assert.deepEqual(p.row.slice(15,17), ['', '']);
  assert.equal(p.sent.length, 0);
});

test('one reminder per window, deadline seven days after the later timestamp', () => {
  for (const age of [2.99, 3, 5.99, 6, 7, 8]) {
    const p = pilot(age);
    p.run();
    p.run();
    assert.equal(p.sent.length, age >= 3 && age < 7 ? 1 : 0);
    if (!p.sent.length) continue;
    assert.equal(p.sent[0][0], p.row[1]);
    assert.ok(p.sent[0][1].endsWith(age < 6 ? 'H+3' : 'H+6'));
    assert.ok(p.sent[0][2].includes(new Date(+p.row[12] + 7 * day).toISOString()));
  }
});

test('matching raw reports stop reminders before validation, including duplicate submissions', () => {
  const p = pilot(3);
  p.Reports.push([new Date(now), p.row[1], '0.1.1'], [new Date(now), 'other@example.invalid', '0.1.0']);
  p.run();
  assert.equal(p.sent.length, 1);
  p.row[11] = p.row[12] = new Date(now - 6 * day);
  p.Reports.push([new Date(now), ' PILOT@EXAMPLE.INVALID ', ' v0.1.0 Beta '], [new Date(now), p.row[1], '0.1.0']);
  p.run();
  assert.equal(p.sent.length, 1);
  assert.equal(p.row[16], '');
});

test('missing times, withdrawn testers, duplicate selections and quota exhaustion block delivery', () => {
  for (const [col, value] of [[10, 'Mundur'], [11, ''], [12, ''], [11, new Date(now)], [1, 'a@x,b@y']]) {
    const p = pilot(6);
    p.row[col] = value;
    p.run();
    assert.equal(p.sent.length, 0);
  }
  const p = pilot(6);
  p.Testers.push([...p.row]);
  assert.throws(p.run, /duplikasi/);
  assert.equal(p.sent.length, 0);
  const q = pilot(3, { quota: 0 });
  assert.throws(q.run, /Kuota/);
  assert.equal(q.row[15], '');
});

test('uncertain send is held for review even on rerun', () => {
  const p = pilot(3, { fail: true });
  assert.throws(p.run, /baris 2/);
  assert.match(p.row[15], /PERIKSA/);
  p.run();
  assert.equal(p.sent.length, 1);
});

test('a second registration stays inactive and cannot cause a second reminder', () => {
  const p = pilot(3);
  const duplicate = [...p.row];
  duplicate[10] = 'Cadangan';
  p.Testers.push(duplicate);
  p.run();
  p.run();
  assert.equal(p.sent.length, 1);
  assert.deepEqual(duplicate.slice(15,17), ['', '']);
});

test('a repaired access date moves the deadline without repeating a sent H+3', () => {
  const p = pilot(3);
  p.run();
  p.row[12] = new Date(now - 9 * day);
  for (const age of [0, 3, 6, 7]) {
    p.row[11] = new Date(now - age * day);
    p.run();
    assert.equal(p.sent.length, age < 6 ? 1 : 2);
  }
  assert.match(p.sent[1][1], /H\+6$/);
  assert.ok(p.sent[1][2].includes(new Date(now + day).toISOString()));
});

test('a single report stops reminders even when installation fails or evidence needs review', () => {
  for (const decision of ['Valid', 'Perlu dilengkapi', '']) {
    const p = pilot(3);
    const report = [new Date(now), p.row[1].toUpperCase(), ' v0.1.0 Beta '];
    report[6] = 'Bermasalah';
    report[14] = decision;
    report[15] = 'Instalasi';
    p.Reports.push(report);
    p.run();
    p.row[11] = p.row[12] = new Date(now - 6 * day);
    p.run();
    assert.equal(p.sent.length, 0);
    assert.deepEqual(p.row.slice(15,17), ['', '']);
  }
});
