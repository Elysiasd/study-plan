import { valid } from './session.mjs?v=3';

const repo = 'Elysiasd/study-plan-checkins';
const api = 'https://api.github.com/repos/' + repo;
const file = api + '/contents/school-attempts.json';

// No arbitrary object fields or free text are accepted for upload. Keep legacy rows
// without a selected option; do not infer a choice from a historical correctness flag.
function check(records, skills, today) {
  if (!Array.isArray(records) || !records.every(a => valid(a, skills) && a.date <= today)) {
    throw new Error('记录格式或日期异常，未覆盖云端文件。');
  }
}

export function union(remote, local) {
  const byAnswer = new Map();
  for (const a of [...remote, ...local]) {
    const key = [a.skillId, a.questionId, a.date, a.choice ?? '-', a.correct].join(':');
    if (!byAnswer.has(key)) byAnswer.set(key, a);
  }
  // Stable sort keeps cloud order on a same-day tie.
  return [...byAnswer.values()].sort((a,b) => a.date.localeCompare(b.date));
}

export async function syncRecords({token, records, skills, today, fetchImpl = fetch, signal}) {
  check(records, skills, today);
  if (!token) throw new Error('请先连接私有仓库。');
  const headers = {Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json'};
  const request = async (url, body) => {
    const options = { headers, cache:'no-store', credentials:'omit', redirect:'error', referrerPolicy:'no-referrer', signal };
    if (body) Object.assign(options, {method:'PUT', headers:{...headers,'Content-Type':'application/json'}, body:JSON.stringify(body)});
    let response;
    try { response = await fetchImpl(url, options); }
    catch { throw new Error('无法连接 GitHub，请稍后重试。'); }
    if (!response.ok) {
      if (body && [409,422].includes(response.status)) return null;
      throw new Error(`GitHub ${response.status}，请检查私库连接和文件读写权限。`);
    }
    return response.json();
  };
  for (let i=0; i<3; i++) {
    const info = await request(api);
    if (info.full_name !== repo || info.private !== true || info.visibility !== 'private' || info.default_branch !== 'main') {
      throw new Error('无法确认指定仓库为私有，已停止同步。');
    }
    const remote = await request(file + '?ref=main');
    if (!remote.sha || remote.encoding !== 'base64' || !remote.content) throw new Error('无法读取原文件，已停止同步。');
    const data = JSON.parse(atob(remote.content));
    if (data?.version !== 1 || Object.keys(data).length !== 2) throw new Error('不支持的云端格式，未覆盖原文件。');
    check(data.records, skills, today);
    const merged = union(data.records, records);
    if (JSON.stringify(merged) === JSON.stringify(data.records)) return merged;
    // Validated IDs, ISO dates and scalar answer fields are all ASCII.
    const content = btoa(JSON.stringify({version:1, records:merged}) + '\n');
    const result = await request(file, {message:'Sync school answers',branch:'main',sha:remote.sha,content});
    if (result?.content?.sha) return merged;
  }
  throw new Error('云端正在更新，请稍后重试。');
}
