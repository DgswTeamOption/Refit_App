const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');

class ApiError extends Error { constructor(status) { super(String(status)); this.status = status; } }
const source = fs.readFileSync(path.join(__dirname, '../src/auth/sessionRefresh.ts'), 'utf8');
const javascript = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const loaded = { exports: {} };
new Function('require', 'module', 'exports', javascript)(name => name === '../services/http' ? { ApiError } : require(name), loaded, loaded.exports);
const { createSessionRefresh } = loaded.exports;
const session = (id, accessToken) => ({ accessToken, refreshToken: `refresh-${id}`, user: { id, name: 'user', role: 'STUDENT' } });
function deferred() { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; }

test('old account requests cannot use a newly signed-in account', async () => {
  const controller = createSessionRefresh(async () => { throw new Error('unexpected refresh'); }, () => {});
  controller.set(session(1, 'old'));
  controller.set(session(2, 'new'));
  await assert.rejects(controller.renew('old'), /세션이 변경/);
});

test('a refresh completed after logout or account switch cannot publish or retry', async () => {
  for (const next of [null, session(2, 'new')]) {
    const wait = deferred();
    const published = [];
    const controller = createSessionRefresh(() => wait.promise, value => published.push(value));
    controller.set(session(1, 'old'));
    const pending = controller.renew('old');
    controller.set(next);
    wait.resolve({ accessToken: 'renewed', refreshToken: 'rotated' });
    await assert.rejects(pending, /세션이 변경/);
    assert.deepEqual(controller.get(), next);
    assert.deepEqual(published, []);
  }
});

test('concurrent requests share a refresh and old tokens remain in the same login lineage', async () => {
  const wait = deferred(); let calls = 0; const published = [];
  const controller = createSessionRefresh(() => { calls++; return wait.promise; }, value => published.push(value));
  controller.set(session(1, 'old'));
  const first = controller.renew('old'); const second = controller.renew('old');
  wait.resolve({ accessToken: 'renewed', refreshToken: 'rotated' });
  assert.deepEqual(await Promise.all([first, second]), ['renewed', 'renewed']);
  assert.equal(await controller.renew('old'), 'renewed');
  assert.equal(calls, 1); assert.equal(published.length, 1);
});

test('only rejected refresh credentials end a session; server failures propagate', async () => {
  for (const status of [401, 403, 500, 503]) {
    const controller = createSessionRefresh(async () => { throw new ApiError(status); }, () => {});
    controller.set(session(1, 'old'));
    if (status < 500) assert.equal(await controller.renew('old'), null);
    else await assert.rejects(controller.renew('old'), error => error.status === status);
  }
});
