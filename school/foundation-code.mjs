// These are small executable models of the stated assumptions, not live OS/network probes.
export function example(day, n) {
  return {
    1: `isn, payload = ${100 * n}, 240
ack = isn + 1 + payload  # SYN 占一个序号
print(ack, ack + 1)  # FIN 再占一个`,
    2: `cwnd, inflight = 9000, 1200
for rwnd in [${n * 1000}, 800]:
    print(max(0, min(cwnd, rwnd) - inflight))`,
    3: `requests = [${10 * n}] * 3
print(sum(requests), max(requests))`,
    4: `tcp, rtt = 1, ${n * 10}
for handshake in [2, 1]:
    print((tcp + handshake) * rtt)`,
    5: `incoming, outgoing = ${n + 6}, 6
capacity = ${n * (n + 4)}
growth = incoming - outgoing
print(growth * 5, capacity / growth)`,
    7: `processes, threads = ${n}, 3
heap, stack = 40, 2
print(processes * threads)
print(processes * (heap + threads * stack))`,
    8: `permits, tasks = ${n}, 10
running = min(permits, tasks)
print(running, tasks - running)`,
    9: `page = 4096
start, length = ${n * 4096 + 123}, 4096
first = start // page
last = (start + length - 1) // page
print(first, last - first + 1)`,
    10: `from math import ceil
size, chunk = ${n * 1024 + 1}, 1024
reads = ceil(size / chunk)
print(reads, reads + 1)  # 最后探测一次`,
    11: `from math import ceil
pages = ceil(${n * 1000 + 1} / 100)
levels = 1
print(pages)
while pages > 1:
    pages = ceil(pages / 100)
    levels += 1
print(levels)`,
    12: `committed, pending = 100, ${100 + n}
print(committed)
committed = pending  # 提交后开启新快照
print(committed)`,
    14: `chain = [${n + 30}, ${n + 20}, ${n + 10}, ${n}]
visible = [False, False, True, True]
for hops, value in enumerate(chain):
    if visible[hops]:
        print(value, hops)
        break`,
    15: `frames, commits, flushed = ${n}, 12, 4
print(frames * commits)
print(frames * (commits - flushed))`,
    16: `initial, clients = 20, ${n}
reads = [initial] * clients
for old in reads:
    value = old + 1
print(value, initial + clients - value)`,
    17: `requests = ['hot-key'] * ${n * 50}
print(len(requests), len(set(requests)))`,
    18: `t, limit = 2000, ${n + 2}
log = [999, 1000, 1001, 1500, 1999]
used = sum(t-1000 < x <= t for x in log)
print(used, max(0, limit - used))`,
    19: `processors, runnable = ${n}, 20
running = min(processors, runnable)
print(running, runnable - running)`,
    21: `capacity, sends = ${n}, ${n + 3}
print(min(sends, capacity))
if sends > capacity:
    print(capacity + 1)`,
    22: `cycle = ${n}
# 根只指向 0；0 → 1，其余对象自成环
edges = [[1], []] + [[2+(i+1)%cycle] for i in range(cycle)]
seen, stack = set(), [0]
while stack:
    obj = stack.pop()
    if obj not in seen:
        seen.add(obj)
        stack.extend(edges[obj])
print(len(seen), len(edges)-len(seen))`,
    23: `requests, tasks = 20, ${n}
exit_per_request = tasks - 1
started = requests * tasks
print(started, started - requests * exit_per_request)`,
    24: `work = [20] * ${n}
# 持同一把锁串行执行 vs. 每进程独占一核
print(sum(work), max(work))`,
    25: `waits = [30] * ${n}
print(sum(waits), max(waits))`,
    26: `busy_until, due = ${n * 10}, 10
start = max(busy_until, due)
print(start, start - due)`,
  }[day];
}

export function attachExperiment(panel, source) {
  const area = document.createElement('section');
  area.className = 'model-run';
  area.innerHTML = `<label>Python 推演 · 可改参数<textarea aria-label="实验代码" spellcheck="false" maxlength="8000"></textarea></label>
 <div><button type="button">运行代码</button><button type="button">还原</button><small>只在本机运行，不替你提交</small></div>
 <pre role="status"></pre>`;
  const editor = area.querySelector('textarea'),
    out = area.querySelector('pre');
  editor.value = source;
  editor.rows = Math.min(12, source.split('\n').length + 1);
  const [run, reset] = area.querySelectorAll('button');
  const task = new AbortController();
  editor.oninput = (e) => {
    e.stopPropagation();
    out.textContent = '';
  };
  reset.onclick = () => {
    editor.value = source;
    out.textContent = '';
    editor.focus();
  };
  run.onclick = async () => {
    editor.disabled = run.disabled = reset.disabled = true;
    out.textContent = '正在运行 Python…';
    try {
      out.textContent = (await window.runLessonPython(editor.value, task.signal)) || '（无输出）';
    } catch (e) {
      out.textContent = e.message;
    } finally {
      run.disabled = reset.disabled = false;
      editor.disabled = area.closest('form')?.querySelector('.fields input')?.disabled || false;
    }
  };
  panel.append(area);
  return () => task.abort();
}
