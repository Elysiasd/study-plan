// Same Beijing day, same case. Version the storage key if changing the generator or grading rules.
export function challenge(date) {
  let seed = Number(date.replaceAll('-', ''));
  function pick(n) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return Math.floor((seed / 4294967296) * n);
  }
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      let j = pick(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  const ids = shuffle(Array.from('ABCDEFGHI')),
    angles = [-39, 135, 47, -125, 170, -4, 84, -76, 205];
  const eligible = [pick(2), 2 + pick(2), 4 + pick(2), 6 + pick(2), 8];
  const data = ids.map((id, i) => ({
    id,
    i,
    angle: angles[i],
    ball: eligible.includes(i),
    d: +(1.26 + i * 0.386 + pick(3) * 0.035).toFixed(2),
  }));
  const truth = data
      .filter((p) => p.ball)
      .slice(0, 3)
      .map((p) => p.id),
    M = eligible[2] + 1,
    cut = 3 + pick(M - 3),
    ground = truth.join(' → ');
  const N = 8192 + pick(6) * 512,
    G = 1024 + pick(6) * 256,
    K = 4 + pick(9),
    D = [512, 768, 1024][pick(3)],
    bound = N - G + K,
    bytes = bound * D * 2;
  const testIds = shuffle(Array.from('JKLMNPQRSTUV')),
    testTruth = testIds.slice(0, 4);
  const codes = shuffle(['甲', '乙', '丙', '丁']),
    times = [8 + pick(3), 14 + pick(3), 19 + pick(2), 23 + pick(4)];
  const configs = [
    pick(2) ? [0, 4, 1, 5] : [2, 4, 7, 6],
    pick(2) ? [1, 0, 4, 3] : [0, 4, 5, 3],
    [0, 3, 2, 1],
    [1, 2, 0, 4],
  ].map((row, i) => ({ id: codes[i], hits: row.map((j) => testIds[j]), p95: times[i] }));
  const passes = configs.filter(
      (c) => c.hits.filter((id) => testTruth.includes(id)).length >= 3 && c.p95 <= 20,
    ),
    best = passes.sort((a, b) => a.p95 - b.p95)[0],
    probe = configs[0];
  const displayed = shuffle([...configs]);
  const ranks = Array.from({ length: 9 }, (_, i) => i + 1);
  const validInt = (v, n) => /^\d+$/.test(v.trim()) && Number(v) === n;
  function grade(n, a) {
    const { selected, flags } = a;
    if (n === 0) {
      if (selected.length !== 3 || !a.hits || !a.min) return [null, '请依次选三篇，并填写两个数值。'];
      if (selected.some((id) => !data.find((v) => v.id === id)?.ball))
        return [false, '权限是硬条件。先排除受限文档。'];
      if (selected.join() !== truth.join())
        return [false, '检查公开文档的距离排序，别用画面上的投影长度代替标注距离。'];
      if (!validInt(a.hits, eligible.filter((i) => i < cut).length))
        return [false, '只统计全局候选中与精确 Top-3 重合的篇数。'];
      if (!validInt(a.min, M)) return [false, '找出第三篇公开文档在全库中的名次。'];
      return [
        true,
        `真值 ${ground}。先取 ${cut} 篇只命中 ${eligible.filter((i) => i < cut).length}/3，至少取 ${M} 篇。`,
      ];
    }
    if (n === 1) {
      if (!a.strategy || !a.recall || !a.slack) return [null, '填完三项再提交。'];
      if (!validInt(a.recall, probe.hits.filter((id) => testTruth.includes(id)).length * 25))
        return [false, '用返回集合与真值的交集大小除以 4，再换成百分数。'];
      if (a.strategy !== best.id) return [false, '同时检查两项门槛，再比较达标方案的 P95。'];
      if (!validInt(a.slack, 20 - best.p95)) return [false, '余量是延迟上限减去实测 P95。'];
      return [
        true,
        `${best.id} 命中 ${best.hits.filter((id) => testTruth.includes(id)).length}/4，P95 为 ${best.p95} ms，比上限低 ${20 - best.p95} ms。`,
      ];
    }
    if (n === 2) {
      if (
        flags.length !== 4 ||
        !flags.every((r, i) => ranks.includes(r) && (!i || r > flags[i - 1])) ||
        !a.need
      )
        return [null, '请设置四条公开文档并填写最小候选数。'];
      if (flags.filter((i) => i <= 3).length !== 1 || flags.filter((i) => i <= 6).length !== 2)
        return [false, '分别检查前三条和前六条里的公开数量。'];
      if (!validInt(a.need, flags[2])) return [false, '目标是找齐最近的三条，不是全部公开文档。'];
      return [true, `公开排名 ${flags.join('、')}。扩大到 6 条仍漏掉第 ${flags[2]} 条。`];
    }
    if (!a.bound || !a.bytes || !a.less || !a.memo.trim())
      return [null, '请完成三个计算，并留下自己的解释。'];
    if (!validInt(a.bound, bound) || !validInt(a.bytes, bytes) || !validInt(a.less, K - 1))
      return [false, '至少一项不成立。检查最坏排列、少一条的边界，以及传输量单位。'];
    return [
      true,
      `最坏时 ${N - G} 条受限文档全部在前。M = N − G + K = ${bound}，传输 ${bytes} 字节。再少一条只能保证 ${K - 1} 条。`,
    ];
  }
  return { data, ids, cut, testTruth, configs, displayed, probe, ranks, N, G, K, D, bound, grade };
}
