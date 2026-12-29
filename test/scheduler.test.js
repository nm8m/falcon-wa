import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'falcon-test-'));
process.env.WA_DATA_DIR = tmp;

const { parseWhen, addJob, listJobs, removeJob, removeAllFor, describeJob, initScheduler } = await import('../src/scheduler.js');

const at = (y, m, d, h, min) => new Date(y, m - 1, d, h, min, 0, 0).getTime();

test('relative durations', () => {
  const now = at(2026, 12, 29, 12, 0);
  assert.equal(parseWhen('10m', now).at, now + 10 * 60000);
  assert.equal(parseWhen('2h', now).at, now + 2 * 3600000);
  assert.equal(parseWhen('٣٠ دقيقة', now).at, now + 30 * 60000);
  assert.equal(parseWhen('45s', now).at, now + 45000);
});

test('clock time today or tomorrow', () => {
  const now = at(2026, 12, 29, 12, 0);
  assert.equal(parseWhen('18:30', now).at, at(2026, 12, 29, 18, 30));
  assert.equal(parseWhen('8:00', now).at, at(2026, 12, 30, 8, 0));
  assert.equal(parseWhen('بكرة 8:30', now).at, at(2026, 12, 30, 8, 30));
  assert.equal(parseWhen('8 م', now).at, at(2026, 12, 29, 20, 0));
});

test('daily and weekly repeats keep the clock', () => {
  const now = at(2026, 12, 29, 12, 0);
  const daily = parseWhen('كل يوم 7:00', now);
  assert.equal(daily.repeat, 'daily');
  assert.equal(daily.at, at(2026, 12, 30, 7, 0));
  assert.equal(daily.clock.hour, 7);

  const weekly = parseWhen('كل اسبوع الجمعة 9:00', now);
  assert.equal(weekly.repeat, 'weekly');
  assert.equal(new Date(weekly.at).getDay(), 5);
  assert.ok(weekly.at > now);
});

test('iso dates and garbage', () => {
  const now = at(2026, 12, 29, 12, 0);
  assert.equal(parseWhen('2027-01-05 08:15', now).at, at(2027, 1, 5, 8, 15));
  assert.equal(parseWhen('كلام فاضي', now), null);
  assert.equal(parseWhen('', now), null);
});

test('jobs persist, list and delete', () => {
  initScheduler({ send: async () => {} });
  const job = addJob({ accountId: 'acc1', chatJid: '201012345678@s.whatsapp.net', text: 'hi', when: '10m' });
  assert.equal(listJobs({ accountId: 'acc1' }).length, 1);
  assert.match(describeJob(job), /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/);
  assert.equal(removeJob(job.id), true);
  assert.equal(listJobs().length, 0);

  addJob({ accountId: 'acc2', chatJid: 'a@s.whatsapp.net', text: 'x', when: '1h' });
  addJob({ accountId: 'acc2', chatJid: 'b@s.whatsapp.net', text: 'y', when: '2h' });
  assert.equal(removeAllFor('acc2'), 2);
});

test('addJob rejects an unreadable time', () => {
  assert.throws(() => addJob({ chatJid: 'x@s.whatsapp.net', text: 'hi', when: 'بعد شوية' }), /مش فاهم الميعاد/);
});
