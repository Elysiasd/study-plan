const KEY = 'studyplan.school.v1';
const volatile = '本地存储不可用，本次练习只在当前页面有效。';

export function beijingDate(now = new Date()) {
  return new Date(now.getTime() + 8 * 3600000).toISOString().slice(0, 10);
}

export function dayNumber(start, today) {
  return (Date.parse(today) - Date.parse(start)) / 86400000 + 1;
}

export function questionFor(skill, attempts) {
  const last = attempts.findLast(a => a.skillId === skill.id);
  const index = skill.questions.findIndex(q => q.id === last?.questionId);
  return skill.questions[(index + 1) % skill.questions.length];
}

function valid(a, skills) {
  return typeof a?.correct === 'boolean' && typeof a.date === 'string' &&
    /^20\d\d-\d\d-\d\d$/.test(a.date) && Number.isFinite(Date.parse(a.date)) &&
    new Date(a.date).toISOString().startsWith(a.date) &&
    skills.some(s => s.id === a.skillId && s.questions.some(q => q.id === a.questionId));
}

// Malformed or newer data must never be silently overwritten by an older page.
export function openJournal(getStorage, skills) {
  let storage, snapshot, attempts = [], warning = '';
  try {
    storage = getStorage();
    snapshot = storage.getItem(KEY);
    const items = JSON.parse(snapshot ?? '[]');
    if (!Array.isArray(items) || !items.every(a => valid(a, skills))) throw Error();
    attempts = items;
  } catch {
    warning = snapshot != null ? '旧记录无法读取，已保留原数据。本次练习只在当前页面有效。' : volatile;
  }

  function save(next, reset = false) {
    if (storage && (!warning || reset)) {
      try {
        if (storage.getItem(KEY) !== snapshot) return false;
        const raw = reset ? null : JSON.stringify(next);
        if (reset) storage.removeItem(KEY);
        else storage.setItem(KEY, raw);
        snapshot = raw;
        warning = '';
      } catch {
        if (reset) return false;
        warning = volatile;
      }
    }
    attempts = next;
    return true;
  }

  return {
    get attempts() { return attempts; },
    get warning() { return warning; },
    add(a) {
      if (!valid(a, skills) || attempts.some(prev => prev.skillId === a.skillId && prev.date >= a.date)) return false;
      return save([...attempts, a]);
    },
    clear() { return save([], true); },
  };
}
