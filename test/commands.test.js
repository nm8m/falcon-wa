import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'falcon-cmd-'));
process.env.WA_DATA_DIR = tmp;

let commands = [];
try {
  ({ commands } = await import('../src/commands/index.js'));
} catch {
  // من غير npm install مفيش baileys، فالاختبار بيتخطى بدل ما يفشل
  commands = null;
}
const skip = commands ? false : 'dependencies not installed';

test('every command has the shape the router expects', { skip }, () => {
  for (const cmd of commands) {
    assert.equal(typeof cmd.name, 'string', 'name');
    assert.equal(typeof cmd.run, 'function', `${cmd.name} run`);
    assert.ok(Array.isArray(cmd.aliases), `${cmd.name} aliases`);
    assert.ok(cmd.category, `${cmd.name} category`);
  }
});

test('no two commands answer to the same key', { skip }, () => {
  const owner = new Map();
  for (const cmd of commands) {
    for (const key of new Set([cmd.name, ...(cmd.aliases || [])])) {
      if (owner.has(key)) assert.equal(owner.get(key), cmd.name, `duplicate command key: ${key}`);
      owner.set(key, cmd.name);
    }
  }
});

test('every command answers to its own english name', { skip }, () => {
  for (const cmd of commands) {
    assert.ok((cmd.aliases || []).includes(cmd.name), `${cmd.name} must be in its own aliases`);
  }
});

test('v2 commands are registered', { skip }, () => {
  const names = commands.map((c) => c.name);
  for (const name of ['schedule', 'away', 'stats']) assert.ok(names.includes(name), name);
});
