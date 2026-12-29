import test from 'node:test';
import assert from 'node:assert/strict';
import { viewKey } from '../web/public/viewkey.js';

const status = { accounts: [{ id: 'a1', status: 'connected', code: null, error: null, accountMode: 'auto', label: null }], stats: { connected: 1, total: 1, messagesSeen: 3, commandsRun: 1, jobs: 0, memoryMb: 100 }, bot: { uptimeMs: 60000 } };

test('same state gives the same key', () => {
  const a = viewKey('numbers', { status, lang: 'ar' });
  const b = viewKey('numbers', { status: JSON.parse(JSON.stringify(status)), lang: 'ar' });
  assert.equal(a, b);
});

test('a changed account status changes the key', () => {
  const a = viewKey('numbers', { status, lang: 'ar' });
  const changed = { ...status, accounts: [{ ...status.accounts[0], status: 'pairing', code: '1234' }] };
  assert.notEqual(a, viewKey('numbers', { status: changed, lang: 'ar' }));
});

test('language changes the key', () => {
  assert.notEqual(viewKey('dashboard', { status, lang: 'ar' }), viewKey('dashboard', { status, lang: 'en' }));
});

test('jobs drive the schedules key', () => {
  const base = { status, lang: 'ar', jobs: [] };
  assert.notEqual(viewKey('schedules', base), viewKey('schedules', { ...base, jobs: [{ id: 'j1', nextRun: 1, runs: 0, repeat: null }] }));
});
