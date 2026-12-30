const KEY = 'studyplan.school.memory.v1';
const TEMPORARY = '本机存储不可用，学习记忆的更改仅在当前页面有效。';
const DAMAGED = '本机学习记忆已损坏或版本不受支持，原数据已保留。请核对后再清除。';
const CONFLICT = '本机学习记忆已在其他页面更改，未覆盖。请刷新页面后重试。';

function empty() {
  return { version: 1, settings: { mode: 'standard', limit: 2, focus: [] }, notes: {} };
}

// 只接收普通数据属性，不调用输入对象上的 getter 或 toJSON。
function dataField(object, key) {
  const field = Object.getOwnPropertyDescriptor(object, key);
  return field?.enumerable && Object.hasOwn(field, 'value');
}

function record(object, keys) {
  if (!object || typeof object !== 'object' || Array.isArray(object)) return false;
  const proto = Object.getPrototypeOf(object);
  return (proto === Object.prototype || proto === null) &&
    Reflect.ownKeys(object).length === keys.length && keys.every(key => dataField(object, key));
}

function copySettings(input, ids) {
  if (!record(input, ['mode', 'limit', 'focus'])) return null;
  const { mode, limit, focus } = input;
  if (!['standard', 'adaptive'].includes(mode) || ![1, 2].includes(limit) ||
      !Array.isArray(focus) || focus.length > 2 || Reflect.ownKeys(focus).length !== focus.length + 1) return null;
  const selected = [];
  for (let i = 0; i < focus.length; i++) {
    if (!dataField(focus, i)) return null;
    const id = focus[i];
    if (!ids.has(id) || selected.includes(id)) return null;
    selected.push(id);
  }
  return { mode, limit, focus: selected };
}

function copyNote(input) {
  if (!record(input, ['date', 'text', 'tag'])) return null;
  const { date, text, tag } = input;
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith('0000') ||
      !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date ||
      typeof text !== 'string' || text.length > 480 || !text.trim() || [...text].length > 240 ||
      !['concept', 'coding', 'careless', 'review'].includes(tag)) return null;
  return { date, text, tag };
}

export function openMemory(getStorage, skills, preview = false, key = KEY) {
  const ids = new Set(skills.map(skill => skill.id).filter(id => typeof id === 'string' &&
    id.trim() && id !== 'prototype' && !Object.hasOwn(Object.prototype, id)));
  // 为转义后的字符和缩进留出余量，在解析前限制导入大小。
  let maxLength = 4096;
  for (const id of ids) maxLength += 4096 + id.length * 12;

  function decode(text) {
    if (typeof text !== 'string' || text.length > maxLength) return null;
    let input;
    try { input = JSON.parse(text); } catch { return null; }
    if (!record(input, ['version', 'settings', 'notes']) || input.version !== 1) return null;
    const settings = copySettings(input.settings, ids);
    const { notes } = input;
    if (!settings || !notes || typeof notes !== 'object' || Array.isArray(notes)) return null;
    const result = { version: 1, settings, notes: {} };
    for (const id of Object.keys(notes)) {
      if (!ids.has(id)) return null;
      const note = copyNote(notes[id]);
      if (!note) return null;
      result.notes[id] = note;
    }
    // JSON.parse 会吞掉重复键。排除字符串内的冒号后，每个字段应恰好出现一次。
    const count = text.replace(/"(?:[^"\\]|\\.)*"/g, '').split(':').length - 1;
    return count === 6 + 4 * Object.keys(notes).length ? result : null;
  }

  let value = empty(), warning = '', storage, snapshot;
  let damaged = false, conflict = false;
  if (!preview) {
    try {
      storage = getStorage();
      snapshot = storage.getItem(key);
    } catch {
      storage = null;
      warning = TEMPORARY;
    }
    if (storage && snapshot !== null) {
      const saved = decode(snapshot);
      if (saved) value = saved;
      else {
        damaged = true;
        warning = DAMAGED;
      }
    }
  }

  function save(next, clear = false) {
    if (conflict || (damaged && !clear)) return false;
    if (storage) {
      // 比较原文而非重新序列化的对象；即使清除损坏记录也不能删除别处的新版本。
      try {
        if (storage.getItem(key) !== snapshot) {
          conflict = true;
          warning = CONFLICT;
          return false;
        }
        const raw = clear ? null : JSON.stringify(next);
        if (clear) storage.removeItem(key);
        else storage.setItem(key, raw);
        snapshot = raw;
        damaged = false;
        warning = '';
      } catch {
        if (clear) {
          warning = '清除失败。' + (damaged ? DAMAGED : '本机原数据已保留，当前页面的更改可能尚未保存。');
          return false;
        }
        warning = TEMPORARY;
      }
    }
    value = next;
    return true;
  }

  return {
    get value() { return JSON.parse(JSON.stringify(value)); },
    get warning() { return warning; },
    saveSettings(input) {
      const settings = copySettings(input, ids);
      return !!settings && save({ ...value, settings });
    },
    setNote(id, input) {
      if (!ids.has(id)) return false;
      const notes = { ...value.notes };
      if (input === null) delete notes[id];
      else {
        const note = copyNote(input);
        if (!note) return false;
        notes[id] = note;
      }
      return save({ ...value, notes });
    },
    clear() { return save(empty(), true); },
    restore(text) {
      const next = decode(text);
      return !!next && save(next);
    },
    dump() { return JSON.stringify(value); },
  };
}
