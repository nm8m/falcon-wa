import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeArabic, parsePhone, jidToDigits, isGroupJid, isBroadcastJid, parsePositiveInt, parseCommand } from '../src/util.js';

test('normalizeArabic folds hamza, ta-marbuta and diacritics', () => {
  assert.equal(normalizeArabic('إِسْتِرَاحَة'), 'استراحه');
  assert.equal(normalizeArabic('  أهلا   بك  '), 'اهلا بك');
});

test('parsePhone turns local Egyptian numbers into international', () => {
  assert.equal(parsePhone('01012345678', '20'), '201012345678');
  assert.equal(parsePhone('+20 101 234 5678'), '201012345678');
  assert.equal(parsePhone('00201012345678'), '201012345678');
  assert.equal(parsePhone('abc'), null);
  assert.equal(parsePhone('', '20'), null);
});

test('jid helpers read the right parts', () => {
  assert.equal(jidToDigits('201012345678:12@s.whatsapp.net'), '201012345678');
  assert.equal(isGroupJid('123-456@g.us'), true);
  assert.equal(isGroupJid('201012345678@s.whatsapp.net'), false);
  assert.equal(isBroadcastJid('status@broadcast'), true);
});

test('parsePositiveInt accepts plain integers only', () => {
  assert.equal(parsePositiveInt('12'), 12);
  assert.equal(parsePositiveInt('0'), null);
  assert.equal(parsePositiveInt('-3'), null);
  assert.equal(parsePositiveInt('abc'), null);
});

test('parseCommand matches names and aliases, with and without the dot', () => {
  const commands = [{ name: 'ping', aliases: ['ping', 'بنج'], allowRawArg: false }];
  assert.equal(parseCommand('.ping', commands)?.def.name, 'ping');
  assert.equal(parseCommand('بنج', commands)?.def.name, 'ping');
  assert.equal(parseCommand('hello', commands), null);
});
