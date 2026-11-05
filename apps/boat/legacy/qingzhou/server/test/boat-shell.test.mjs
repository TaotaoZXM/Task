import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createContext, runInContext } from 'node:vm';
import test from 'node:test';

process.env.SERVE_STATIC = '1';
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-value-123456';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const serverSource = readFileSync(join(root, 'server', 'src', 'index.js'), 'utf8');

test('shell is 对话｜记录｜模块｜我的 and the hub has four entries', () => {
  assert.match(html, /<span>对话<\/span>/);
  assert.match(html, /<span>记录<\/span>/);
  assert.match(html, /<span>模块<\/span>/);
  assert.match(html, /<span>我的<\/span>/);
  assert.match(html, /id="chatNav" class="bottom-item active"/);
  assert.match(html, /<strong>任务<\/strong>/);
  assert.match(html, /<strong>健康<\/strong>/);
  assert.match(html, /<strong>记账<\/strong>/);
  assert.match(html, /<strong>生活秩序<\/strong>/);
  assert.match(html, /apps\/fitness-helper/);
  assert.doesNotMatch(html, /人格选择|选择陪伴人格|data-persona|data-scene|工作生活场景/);
  assert.doesNotMatch(html, /\/api\/physiology|heartRate|spo2|bloodOxygen/);
  assert.match(html, /allTodoItems\(\)\.length>=10/);
  assert.match(serverSource, /app\.get\('\/api\/physiology'/);
});

test('expense and routine rows merge through the existing state document', () => {
  const start = html.indexOf('function sameJson');
  const end = html.indexOf('function appStateSignature');
  assert.ok(start > 0 && end > start);
  const context = {};
  createContext(context);
  runInContext(`${html.slice(start, end)}
    globalThis.mergeAppState = mergeAppState;
  `, context);
  const merged = context.mergeAppState(
    { version: 1, todo: [], done: [], ideas: [], feedback: [], projects: [], expenses: [], routines: [] },
    {
      version: 1,
      expenses: [{ id: 'exp_1', amount: '12.5', note: '咖啡', createdAt: '2026-11-04T00:00:00.000Z' }],
      routines: [{ id: 'rt_1', title: '护肤', done: true, createdAt: '2026-11-04T00:00:00.000Z' }]
    },
    { version: 1, expenses: [], routines: [{ id: 'rt_2', title: '喝水', done: false, createdAt: '2026-11-04T00:00:00.000Z' }] }
  );
  assert.deepEqual(Array.from(merged.expenses, (item) => String(item.id)), ['exp_1']);
  assert.deepEqual(Array.from(merged.routines, (item) => String(item.id)).sort(), ['rt_1', 'rt_2']);
});

test('physiology stub stays empty', async () => {
  const { createApp } = await import('../src/index.js');
  const server = createServer(createApp({}));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const { port } = server.address();
    const response = await fetch(`http://127.0.0.1:${port}/api/physiology`);
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.enabled, false);
    assert.equal(body.spo2, null);
    assert.equal(body.heartRate, null);
    assert.equal(body.stress, null);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
