import { syncRecords, union } from './cloud.mjs';

// Reuse the existing browser connection only after an explicit opt-in. Do not
// copy the PAT or write any check-in state, including the sync baseline.
const enabledKey = 'studyplan.school.sync.v1';
const connectionKey = 'studyplan.sync.v1';
const $ = id => document.getElementById(id);
function read(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function credential() {
  try { return JSON.parse(read(connectionKey))?.token || ''; } catch { return ''; }
}

export function connectJournal(journal, skills, today, refresh) {
  const status = $('cloud-state');
  const toggle = $('cloud-toggle');
  const retry = $('cloud-retry');
  let controller, queued = false;
  const enabled = () => read(enabledKey) === 'on';

  function display(message) {
    const on = enabled();
    const linked = Boolean(read(connectionKey));
    $('cloud-link').hidden = linked;
    toggle.hidden = !linked && !on;
    toggle.textContent = on ? '停止同步' : '启用私库同步';
    retry.hidden = !on || !linked;
    retry.disabled = Boolean(controller);
    status.textContent = message || (on && !linked ? '未连接私库，记录仅保留在本机。' : '仅本机保存');
  }
  function stop() {
    controller?.abort();
    queued = false;
    try { localStorage.removeItem(enabledKey); } catch { /* state is reflected below */ }
    display(enabled() ? '无法关闭，请检查浏览器存储设置。' : '已停止同步，私库历史保留。');
  }
  async function sync() {
    if (!enabled()) return;
    if (controller) { queued = true; return; }
    if (journal.warning) { display('本机记录异常，已暂停同步。'); return; }
    const token = credential();
    if (!token) { display('请先在打卡日历连接私库。'); return; }
    controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(() => controller.abort(), 18000);
    display('正在同步作答记录…');
    try {
      const result = await syncRecords({ token, skills, today, records: journal.records, signal });
      if (signal.aborted || !enabled() || credential() !== token) return;
      const merged = union(result, journal.records);
      if (JSON.stringify(merged) !== JSON.stringify(journal.records)) {
        if (!journal.replace(merged)) { display('本机记录有变化，请刷新后重新同步。'); return; }
        refresh();
      }
      display(`私库已同步 · ${result.length} 条记录`);
    } catch (e) {
      if (enabled()) {
        // Never expose API bodies, invalid JSON fragments, or credentials in UI.
        const reason = e instanceof SyntaxError || signal.aborted ? '读取失败或超时。' : e.message;
        display(`未同步，保留本机记录。${reason}`);
      }
    } finally {
      clearTimeout(timer);
      controller = null;
      retry.disabled = false;
      if (queued) { queued = false; void sync(); }
    }
  }
  toggle.onclick = () => {
    if (enabled()) return stop();
    try { localStorage.setItem(enabledKey, 'on'); }
    catch { display('无法保存设置，请检查浏览器存储。'); return; }
    void sync();
  };
  retry.onclick = sync;
  window.addEventListener('online', sync);
  window.addEventListener('storage', event => {
    if (event.key === enabledKey || (event.key === connectionKey && !event.newValue) || !event.key) {
      controller?.abort();
      display('连接设置已变化，请刷新。');
    } else if (event.key === connectionKey && !enabled()) display();
  });
  $('cloud').hidden = false;
  display();
  return { sync, stop };
}
