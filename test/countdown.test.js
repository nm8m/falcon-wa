import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'falcon-cd-'));
process.env.WA_DATA_DIR = tmp;

const { formatRemaining, cadenceMs, runningText, startCountdown, stopCountdown, listCountdowns } = await import('../src/countdown.js');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('formatRemaining keeps a fixed width', () => {
  assert.equal(formatRemaining(272000), '04:32');
  assert.equal(formatRemaining(9_000), '00:09');
  assert.equal(formatRemaining(3_723_000), '1:02:03');
  assert.equal(formatRemaining(-5000), '00:00');
});

test('the running text never changes shape between ticks', () => {
  const a = runningText(272000);
  const b = runningText(268000);
  assert.equal(a.length, b.length);
  assert.match(a, /الوقت المتبقي: 04:32/);
});

test('the edit cadence tightens near zero and stays jittered', () => {
  const far = cadenceMs(10 * 60 * 1000);
  const mid = cadenceMs(3 * 60 * 1000);
  const near = cadenceMs(30 * 1000);
  const end = cadenceMs(5 * 1000);
  assert.ok(far >= 24000, `far=${far}`);
  assert.ok(mid < far && mid >= 8000, `mid=${mid}`);
  assert.ok(near < mid && near >= 2400, `near=${near}`);
  assert.ok(end < near && end >= 800, `end=${end}`);
  // مش منتظم بالظبط
  const samples = new Set(Array.from({ length: 20 }, () => cadenceMs(5 * 1000)));
  assert.ok(samples.size > 1, 'cadence must have jitter');
});

test('a short countdown sends one message, edits it, then starts a new cycle in a new message', async () => {
  const sends = [];
  const edits = [];
  const send = async (text) => {
    sends.push(text);
    return { key: { id: `m${sends.length}` } };
  };
  const edit = async (key, text) => {
    edits.push({ key, text });
    return { key };
  };

  const chatJid = '201000000009@s.whatsapp.net';
  await startCountdown({ accountId: 'acc_cd', chatJid, durationMs: 1200, send, edit });
  assert.equal(sends.length, 1, 'one message to start');
  assert.match(sends[0], /الوقت المتبقي/);

  await sleep(1600);
  assert.ok(edits.length >= 1, 'the same message must be edited');
  assert.equal(edits[0].key.id, 'm1', 'edits target the first message');
  assert.ok(sends.length >= 2, 'a new message starts the next cycle');
  assert.match(sends[1], /خلصت الجولة/);

  const running = listCountdowns('acc_cd');
  assert.equal(running.length, 1);
  assert.equal(running[0].cycles, 1);

  assert.equal(stopCountdown(chatJid), true);
  assert.equal(listCountdowns('acc_cd').length, 0);
  const after = sends.length;
  await sleep(1300);
  assert.equal(sends.length, after, 'nothing is sent after stop');
});

test('stopping a chat with no countdown is a no-op', () => {
  assert.equal(stopCountdown('nobody@s.whatsapp.net'), false);
});
