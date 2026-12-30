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

const fields = ['skillId','questionId','date','correct','kind','choice'];
export function valid(a, skills) {
  if (!a || Object.keys(a).some(key => !fields.includes(key))) return false;
  const skill = skills.find(s => s.id === a.skillId);
  if (!skill || (a.kind !== undefined && a.kind !== 'assessment')) return false;
  const q = a.kind ? skill.assessment : skill.questions.find(item => item.id === a.questionId);
  if (!q || a.questionId !== q.id) return false;
  if (a.kind || 'choice' in a) {
    if (!Number.isInteger(a.choice) || a.choice < 0 || a.choice >= q.options.length ||
        a.correct !== (a.choice === q.answer)) return false;
  }
  return typeof a?.correct === 'boolean' && typeof a.date === 'string' &&
    /^20\d\d-\d\d-\d\d$/.test(a.date) && Number.isFinite(Date.parse(a.date)) &&
    new Date(a.date).toISOString().startsWith(a.date);
}

// Keep distinct offline submissions in the archive. Only the first counts for each slot.
function firstPerSlot(records, exam) {
  const slots = new Map();
  for (const r of records) {
    if (Boolean(r.kind) !== exam) continue;
    const key = exam ? r.skillId : r.skillId + ':' + r.date;
    if (!slots.has(key)) slots.set(key, r);
  }
  return [...slots.values()];
}

// Malformed or newer data must never be silently overwritten by an older page.
export function openJournal(getStorage, skills, activeSkills = skills) {
  // The archive and the sync protocol still recognize every original ID. Only
  // the selected course supplies evidence to quotas, reports, and coaching.
  const active = new Set(activeSkills.map(s => s.id));
  const inCourse = a => active.has(a.skillId);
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
    get records() { return attempts; },
    get attempts() { return firstPerSlot(attempts.filter(inCourse), false); },
    get assessments() { return firstPerSlot(attempts.filter(inCourse), true); },
    replace(records) {
      if (warning || !records.every(a => valid(a, skills))) return false;
      return save(records) && !warning;
    },
    get warning() { return warning; },
    add(a) {
      if (!valid(a, skills) || !inCourse(a) || attempts.some(prev => prev.skillId === a.skillId && prev.kind === a.kind && (a.kind || prev.date >= a.date))) return false;
      return save([...attempts, a]);
    },
    clear() {
      // A damaged shared file cannot safely be partitioned by course.
      if (warning && activeSkills !== skills) return false;
      const kept = attempts.filter(a => !inCourse(a));
      return save(kept, !kept.length);
    },
  };
}
