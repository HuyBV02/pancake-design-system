// Chạy: node --test scripts/check-ui.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const hook = fileURLToPath(new URL('../plugins/pancake-ui-dev/hooks/check-ui.mjs', import.meta.url));
const cwd = mkdtempSync(join(tmpdir(), 'check-ui-'));
const bad = join(cwd, 'bad.tsx');
const good = join(cwd, 'good.tsx');
writeFileSync(bad, "const s = { color: '#ff0000' };\n");
writeFileSync(good, 'export const a = 1;\n');
const run = (payload) => spawnSync('node', [hook], { input: JSON.stringify(payload), encoding: 'utf8' });

test('Claude Code: exit 2 + stderr', () => {
  const r = run({ cwd, tool_input: { file_path: bad } });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /bad\.tsx:1/);
  assert.equal(run({ cwd, tool_input: { file_path: good } }).status, 0);
});

test('Codex: soát mọi file trong patch, đường dẫn tương đối theo cwd', () => {
  const patch = (...lines) => ({ cwd, tool_name: 'apply_patch', tool_input: { command: ['*** Begin Patch', ...lines, '*** End Patch'].join('\n') } });
  const r = run(patch('*** Update File: good.tsx', '*** Add File: bad.tsx', "+const s = { color: '#ff0000' };"));
  assert.equal(r.status, 2);
  assert.match(r.stderr, /bad\.tsx:1/);
  assert.equal(run(patch('*** Update File: old.tsx', '*** Move to: bad.tsx')).status, 2);
  assert.equal(run(patch('*** Update File: good.tsx', '*** Delete File: gone.tsx')).status, 0);
});

test('agy: exit 0, giữ kết quả gốc và nối lỗi vào overwriteResult', () => {
  const call = (Path, error = '') => ({ cwd, toolCall: { name: 'write_file', args: { Path } }, result: 'File written', error });
  const r = run(call(bad));
  assert.equal(r.status, 0);
  assert.match(JSON.parse(r.stdout).overwriteResult, /^File written\n[\s\S]*bad\.tsx:1/);
  assert.deepEqual(JSON.parse(run(call(good)).stdout), {});
  assert.deepEqual(JSON.parse(run(call(bad, 'write failed')).stdout), {});
});
