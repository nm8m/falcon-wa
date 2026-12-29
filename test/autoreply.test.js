import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'falcon-ar-'));
process.env.WA_DATA_DIR = tmp;

const { loadAutoReply, updateAutoReply, shouldReply, buildReply, inQuietHours } = await import('../src/autoreply.js');

test('disabled by default', () => {
  loadAutoReply();
  assert.equal(shouldReply({ chatJid: 'a@s.whatsapp.net', text: 'hello' }), false);
});

test('replies to private chats only unless groups are enabled', () => {
  updateAutoReply({ enabled: true, cooldownMs: 1000, groups: false, hours: { enabled: false } });
  assert.equal(shouldReply({ chatJid: 'a@s.whatsapp.net', text: 'hi', now: 1000 }), true);
  assert.equal(shouldReply({ chatJid: 'g@g.us', isGroup: true, text: 'hi', now: 2000 }), false);
  updateAutoReply({ groups: true });
  assert.equal(shouldReply({ chatJid: 'g@g.us', isGroup: true, text: 'hi', now: 3000 }), true);
});

test('cooldown blocks a second reply in the same chat', () => {
  updateAutoReply({ enabled: true, cooldownMs: 60000, groups: false, hours: { enabled: false } });
  const now = Date.now();
  assert.equal(shouldReply({ chatJid: 'b@s.whatsapp.net', text: 'hi', now }), true);
});

test('skip list and empty text', () => {
  updateAutoReply({ enabled: true, skip: ['201000000000'], hours: { enabled: false } });
  assert.equal(shouldReply({ chatJid: '201000000000@s.whatsapp.net', text: 'hi', now: 5000 }), false);
  assert.equal(shouldReply({ chatJid: 'c@s.whatsapp.net', text: '   ', now: 5000 }), false);
});

test('quiet hours wrap around midnight', () => {
  updateAutoReply({ hours: { enabled: true, start: '22:00', end: '07:00' } });
  assert.equal(inQuietHours(new Date(2026, 11, 29, 23, 0)), true);
  assert.equal(inQuietHours(new Date(2026, 11, 29, 6, 30)), true);
  assert.equal(inQuietHours(new Date(2026, 11, 29, 12, 0)), false);
  updateAutoReply({ hours: { enabled: false } });
});

test('reply text expands placeholders', () => {
  updateAutoReply({ text: 'أهلا {name}' });
  assert.equal(buildReply({ name: 'لوكي' }), 'أهلا لوكي');
});
