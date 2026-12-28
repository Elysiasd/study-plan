import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openMemory } from '../school/memory.mjs';

const key = 'studyplan.school.memory.v1';
const skills = [{ id: 'alpha' }, { id: 'beta' }, { id: 'gamma' }];
const empty = { version: 1, settings: { mode: 'standard', limit: 2, focus: [] }, notes: {} };
const settings = { mode: 'adaptive', limit: 1, focus: ['beta', 'alpha'] };
const note = { date: '2028-02-29', text: '复习："A:B" 与 \\n 的区别', tag: 'concept' };
const backup = { version: 1, settings, notes: { alpha: note } };
const json = JSON.stringify(backup, null, 2);
const denied = () => { throw Error('disabled'); };

// 仅模拟 Web Storage，记录访问过的所有键，包括失败的读写。
function device(raw = null) {
  const calls = [];
  const store = {
    getItem(k) { calls.push(['get', k]); return raw; },
    setItem(k, text) { calls.push(['set', k]); raw = text; },
    removeItem(k) { calls.push(['remove', k]); raw = null; },
  };
  return { store, calls, read: () => raw, open: () => openMemory(() => store, skills) };
}

test('按需写入独立键，重开、编辑、单条删除与彻底清除', () => {
  const disk = device();
  const memory = disk.open();
  assert.deepEqual(memory.value, empty);
  assert.equal(memory.warning, '');
  assert.equal(disk.read(), null);
  assert.equal(memory.saveSettings(settings), true);
  assert.equal(memory.setNote('alpha', note), true);
  assert.deepEqual(JSON.parse(disk.read()), backup);
  const reopened = disk.open();
  assert.deepEqual(reopened.value, backup);
  for (const tag of ['coding', 'careless', 'review']) {
    assert.equal(reopened.setNote('beta', { ...note, tag }), true);
    assert.equal(disk.open().value.notes.beta.tag, tag);
  }
  assert.equal(reopened.setNote('beta', null), true);
  assert.deepEqual(disk.open().value, backup);
  assert.equal(reopened.clear(), true);
  assert.equal(disk.read(), null);
  assert.deepEqual(reopened.value, empty);
  assert.ok(disk.calls.every(([, k]) => k === key));
});

test('备份往返，恢复完全替换且不合并旧笔记', () => {
  const disk = device(json);
  const memory = disk.open();
  const text = memory.dump();
  assert.deepEqual(JSON.parse(text), backup);
  assert.equal(disk.read(), json);
  assert.equal(memory.setNote('gamma', { ...note, text: '🧩'.repeat(240) }), true);
  assert.equal(memory.saveSettings(empty.settings), true);
  assert.equal(memory.restore(text), true);
  assert.deepEqual(disk.open().value, backup);
  assert.equal(memory.restore(JSON.stringify(empty)), true);
  assert.deepEqual(memory.value, empty);
});

test('输入对象、技能列表和读取结果均与内部状态隔离', () => {
  const list = skills.map(skill => ({ ...skill }));
  const memory = openMemory(denied, list);
  list[0].id = 'changed';
  const input = JSON.parse(json);
  assert.equal(memory.saveSettings(input.settings), true);
  assert.equal(memory.setNote('alpha', input.notes.alpha), true);
  assert.equal(memory.setNote('changed', note), false);
  for (const copy of [input, memory.value]) {
    copy.settings.mode = 'standard';
    copy.settings.focus.reverse();
    copy.notes.alpha.text = '改动';
    delete copy.notes.alpha;
  }
  assert.deepEqual(memory.value, backup);
  assert.deepEqual(JSON.parse(memory.dump()), backup);
});

test('严格校验设置、笔记与技能键；拒绝后不修改内存或存储', () => {
  const disk = device(json);
  const memory = disk.open();
  for (const input of [null, [], {}, { ...settings, mode: 'auto' }, { ...settings, limit: '1' },
    { ...settings, limit: 3 }, { ...settings, token: 'synthetic' }, Object.create(settings),
    ...['alpha', null, ['alpha', 'alpha'], ['unknown'], ['alpha', 'beta', 'gamma'], [1],
      Array(1), Object.assign([], { chat: [] })].map(focus => ({ ...settings, focus }))]) {
    assert.equal(memory.saveSettings(input), false);
  }
  for (const input of [undefined, false, {}, [], { ...note, tag: 'other' }, { ...note, choice: 1 },
    { ...note, get text() { throw Error('getter'); } }, { ...note, toJSON: denied },
    ...['', ' \n\t', 7, null, '文'.repeat(241), '🧩'.repeat(241)].map(text => ({ ...note, text })),
    ...['2027-02-29', '2028-04-31', '2028-13-01', '2028-2-09', '2028-01-01T00:00Z', 20280101]
      .map(date => ({ ...note, date }))]) {
    assert.equal(memory.setNote('alpha', input), false);
  }
  for (const id of ['unknown', '__proto__', 'constructor', 'prototype', 'toString', ['alpha'], 1]) {
    assert.equal(memory.setNote(id, note), false);
    assert.equal(memory.setNote(id, null), false);
  }
  assert.deepEqual(memory.value, backup);
  assert.equal(disk.read(), json);
  assert.deepEqual(disk.calls, [['get', key]]);
});

test('拒绝畸形、重复键、原型键和夹带其他数据的备份，不能部分恢复', () => {
  const disk = device(json);
  const unsafe = ['__proto__', 'constructor', 'prototype', 'toString'];
  const memory = openMemory(() => disk.store, [...skills, ...unsafe.map(id => ({ id }))]);
  for (const id of unsafe) {
    assert.equal(memory.setNote(id, note), false);
    assert.equal(memory.saveSettings({ ...settings, focus: [id] }), false);
  }
  for (const text of [null, backup, '{', '{}', 'null', '[]', ' '.repeat(1000000) + json,
    json.replace('"version":', '"ver\\u0073ion": 2, "version":'),
    ...[null, [], { unknown: note }, { beta: null }, { beta: { ...note, correct: true } },
      ...unsafe.map(id => ({ [id]: note }))].map(notes => JSON.stringify({ ...empty, notes })),
    ...[{ settings }, { ...empty, version: '1' }, { ...empty, version: 2 }, { ...empty, chat: [] },
      { ...empty, settings: { ...settings, token: 'synthetic' } },
      { ...empty, notes: { beta: note, gamma: { ...note, date: '2027-02-29' } } }]
      .map(input => JSON.stringify(input))]) {
    assert.equal(memory.restore(text), false);
  }
  assert.deepEqual(memory.value, backup);
  assert.deepEqual(disk.calls, [['get', key]]);
  assert.equal(disk.read(), json);
});

test('损坏和未知版本只允许显式清除，清除后可以恢复', () => {
  for (const raw of ['', '{', 'null', '{}', JSON.stringify({ ...backup, version: 2 }),
    JSON.stringify({ ...backup, attempts: [] })]) {
    const disk = device(raw);
    const memory = disk.open();
    assert.match(memory.warning, /损坏|版本/);
    assert.deepEqual(memory.value, empty);
    assert.equal(memory.saveSettings(settings), false);
    assert.equal(memory.setNote('alpha', note), false);
    assert.equal(memory.restore(json), false);
    assert.equal(disk.read(), raw);
    assert.equal(memory.clear(), true);
    assert.equal(disk.read(), null);
    assert.equal(memory.warning, '');
    assert.equal(memory.restore(json), true);
    assert.deepEqual(disk.open().value, backup);
  }
});

test('清除损坏记录失败后仍然只读，直到成功清除', () => {
  const disk = device('{');
  const memory = disk.open();
  const remove = disk.store.removeItem;
  disk.store.removeItem = denied;
  assert.equal(memory.clear(), false);
  assert.match(memory.warning, /清除失败/);
  assert.equal(memory.restore(json), false);
  assert.equal(memory.setNote('beta', note), false);
  assert.equal(disk.read(), '{');
  disk.store.removeItem = remove;
  assert.equal(memory.clear(), true);
  assert.equal(memory.warning, '');
  assert.equal(memory.restore(json), true);
  assert.deepEqual(disk.open().value, backup);
});

test('过时页面不得写入、恢复或清除，包括已被修复的损坏记录', () => {
  for (const raw of [null, json, '{']) {
    const disk = device(raw);
    const stale = disk.open();
    const before = stale.value;
    const fresh = disk.open();
    if (fresh.warning) assert.equal(fresh.clear(), true);
    assert.equal(fresh.setNote('beta', note), true);
    const changed = disk.read();
    assert.equal(stale.clear(), false);
    assert.match(stale.warning, /刷新/);
    assert.equal(stale.saveSettings(settings), false);
    assert.equal(stale.setNote('alpha', null), false);
    assert.equal(stale.restore(json), false);
    assert.deepEqual(stale.value, before);
    assert.equal(disk.read(), changed);
  }
  const disk = device(json);
  const stale = disk.open();
  disk.open().clear();
  assert.equal(stale.setNote('gamma', note), false);
  assert.match(stale.warning, /刷新/);
  assert.equal(disk.read(), null);
});

test('预览完全不获取存储；存储禁用时可临时编辑、导出并收到告警', () => {
  let calls = 0;
  const preview = openMemory(() => { calls++; return denied(); }, skills, true);
  for (const memory of [preview, openMemory(denied, skills), openMemory(() => ({ getItem: denied }), skills)]) {
    assert.deepEqual(memory.value, empty);
    assert.equal(memory.restore(json), true);
    assert.deepEqual(JSON.parse(memory.dump()), backup);
    assert.equal(memory.clear(), true);
    assert.equal(memory.saveSettings(settings), true);
    assert.equal(memory.setNote('alpha', note), true);
    assert.deepEqual(memory.value, backup);
    if (memory === preview) assert.equal(memory.warning, '');
    else assert.match(memory.warning, /当前页面/);
  }
  assert.equal(calls, 0);
});

test('写满时暂存并保留原文，清除失败不丢数据，重试仍检查快照', () => {
  const disk = device(json);
  const memory = disk.open();
  const write = disk.store.setItem;
  disk.store.setItem = denied;
  assert.equal(memory.setNote('beta', note), true);
  assert.match(memory.warning, /当前页面/);
  assert.deepEqual(memory.value.notes.beta, note);
  assert.equal(disk.read(), json);
  disk.store.removeItem = denied;
  assert.equal(memory.clear(), false);
  assert.ok(memory.warning);
  assert.deepEqual(memory.value.notes.beta, note);
  assert.equal(disk.read(), json);
  disk.store.setItem = write;
  const fresh = disk.open();
  assert.equal(fresh.setNote('gamma', note), true);
  assert.equal(memory.restore(json), false);
  assert.match(memory.warning, /刷新/);
  assert.deepEqual(disk.open().value, fresh.value);
});

test('写入恢复后可一并保存临时更改并解除告警', () => {
  const disk = device(json);
  const memory = disk.open();
  const read = disk.store.getItem;
  disk.store.getItem = denied;
  assert.equal(memory.setNote('beta', note), true);
  assert.match(memory.warning, /当前页面/);
  assert.equal(disk.read(), json);
  disk.store.getItem = read;
  assert.equal(memory.saveSettings(empty.settings), true);
  assert.equal(memory.warning, '');
  assert.deepEqual(disk.open().value, { ...empty, notes: { alpha: note, beta: note } });
});
