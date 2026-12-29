import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'falcon-panel-'));
process.env.WA_DATA_DIR = tmp;
process.env.WA_RATE_MIN_GAP_MS = '0';
process.env.WA_RATE_CHAT_GAP_MS = '0';

const { manager } = await import('../src/accounts.js');
const { fieldsFor, composeCommandText } = await import('../src/panel/command-schema.js');

function stubAccount(id = 'acc_test') {
  const sent = [];
  const sock = {
    user: { id: '201000000001@s.whatsapp.net' },
    sendMessage: async (jid, payload) => {
      sent.push({ jid, payload });
      return { key: { id: `stub_${sent.length}` } };
    },
    ev: { on() {}, off() {}, removeAllListeners() {} },
  };
  const account = {
    id,
    phone: '201000000001',
    status: 'connected',
    sock,
    sentIds: new Map(),
    removed: false,
    authDir: path.join(tmp, 'acc'),
    state: { creds: { registered: true } },
  };
  manager.accounts.set(id, account);
  return { account, sent };
}

test('a panel command runs through the chat handler and its replies are captured', async () => {
  const { sent } = stubAccount();
  const result = await manager.runPanelMessage({ accountId: 'acc_test', text: '.stats', dryRun: true });
  assert.ok(Array.isArray(result.output));
  assert.ok(result.output.length >= 1, 'the stats command should reply');
  assert.match(result.output[0].text, /فالكون|Falcon/);
  assert.equal(sent.length, 0, 'dry run must not touch the socket');
  assert.equal(result.chatJid, '201000000001@s.whatsapp.net');
});

test('a real run sends through the socket as well', async () => {
  const { sent } = stubAccount('acc_live');
  const result = await manager.runPanelMessage({ accountId: 'acc_live', text: '.ping', dryRun: false });
  assert.ok(result.output.length >= 1);
  assert.equal(sent.length, result.output.length);
  assert.equal(sent[0].jid, '201000000001@s.whatsapp.net');
});

test('an unknown command produces no reply and no crash', async () => {
  stubAccount('acc_quiet');
  const result = await manager.runPanelMessage({ accountId: 'acc_quiet', text: 'مش أمر خالص', dryRun: true });
  assert.equal(result.output.length, 0);
});

test('a command that needs an account fails cleanly when none is connected', async () => {
  await assert.rejects(
    () => manager.runPanelMessage({ accountId: 'nope', text: '.ping', dryRun: true }),
    /الحساب مش موجود|Account not found/
  );
});

test('field schema and command text composition', () => {
  assert.deepEqual(fieldsFor({ name: 'stats' }), []);
  const profileFields = fieldsFor({ name: 'profile' });
  assert.equal(profileFields[0].key, 'phone');
  assert.equal(composeCommandText({ name: 'profile' }, { phone: '01012345678' }), 'profile 01012345678');
  assert.equal(composeCommandText({ name: 'schedule' }, { arg: '10m hi' }), 'schedule 10m hi');
  assert.equal(composeCommandText({ name: 'stats' }, {}), 'stats');
});
