import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'falcon-i18n-'));
process.env.WA_DATA_DIR = tmp;

const { getLanguage, setLanguage, tr, localizeText } = await import('../src/i18n.js');

test('language toggles and tr follows it', () => {
  setLanguage('ar');
  assert.equal(getLanguage(), 'ar');
  assert.equal(tr('عربي', 'english'), 'عربي');
  setLanguage('en');
  assert.equal(tr('عربي', 'english'), 'english');
  setLanguage('ar');
});

test('localizeText leaves Arabic alone in Arabic mode', () => {
  assert.equal(localizeText('تم'), 'تم');
});
