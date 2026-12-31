// Course IDs stay fixed when Sunday reviews move to new dates.
(function (root) {
  'use strict';
  const parts = ['foundations','vector','systems','capstone'];
  const modules = {
    '数据与向量':'base', '系统基础':'base', '实验方法':'base',
    '意图转译':'eng', '向量检索':'eng', '向量索引':'eng', '检索评测':'eng',
    '存储系统':'llm', 'GPU 性能':'llm', '训练系统':'llm', '推理系统':'llm',
    '毕设实证':'app', '研究与求职':'app', '周日复盘':'rev',
  };
  const phases = [
    [1,22,'基础回查','从照片、向量、内存到实验设计。'],
    [23,48,'向量数据库毕设','从一句找图需求到带过滤的检索系统，交付查询集和消融表。'],
    [49,76,'AI Infra','跟踪数据从 SSD 到 GPU 的路径，交付吞吐、延迟与显存预算。'],
    [77,90,'答辩、读研与求职','复现一张论文图，用同一组证据写研究提案和面试陈述。'],
  ];
  const reviews = [
    '画出照片、元数据和向量之间的关系，解释点积为何受长度影响。',
    '从页、缓存行到批处理，选一个最可能限制查询延迟的环节，说明怎么测。',
    '交一张含数据版本、真值、查询集和 P95 定义的实验卡。',
    '拿一条新的找图请求，写出语义主体、硬条件、偏好和一条反例。',
    '对一组向量分别执行穷举和过滤，解释为什么会少返回一条结果。',
    '对比 HNSW、IVF、PQ：各改变了什么，省下什么，可能丢掉什么？',
    '提交毕设中期结果：固定查询、精确参照、失败样本和一组消融。',
    '画一条向量读写路径，标出缓存、持久化边界与恢复步骤。',
    '口述一次性能诊断：是搬运、访存还是计算？哪条证据会改变你的结论？',
    '给出一张训练数据流水图，说明断点恢复后如何检查样本顺序。',
    '用显存预算解释并发上限，再拆开首字与逐词元延迟。',
    '整理毕设证据包：复现实验入口、对照表、反例、已知局限。',
    '用同一个实验做答辩和面试陈述，各留一个下一轮可验证的问题。',
  ];
  function build(calendar, lessons, drills = {}) {
    const byDay = new Map(lessons.map(item => [item.day, item]));
    if (byDay.size !== lessons.length || lessons.length !== calendar.stats.studyDays) throw Error('课程日数量异常');
    const days = calendar.days.map(({n,date,week,weekday,wd,type,minutes,lessonId}) => {
      const base = {n,date,week,weekday,wd,type,minutes};
      if (type === 'sun') return {...base,mod:'周日复盘',sun:reviews[week-1]};
      const item = byDay.get(lessonId);
      if (!item || !Object.hasOwn(modules,item.mod)) throw Error(`缺少第 ${n} 天课程`);
      return {...base,...item,lessonId,day:n,drill:drills[lessonId]};
    });
    return {days, start:calendar.start,cycle:calendar.cycle,minutes:calendar.minutes,glossary:[],
      stats:{days:days.length,studyDays:lessons.length,sundays:reviews.length}};
  }
  async function load(prefix, legacy) {
    const read = async path => {
      const response = await fetch(prefix+'data/'+path+'.json', {cache:'no-store'});
      if (!response.ok) throw Error('课程加载失败：'+path);
      return response.json();
    };
    if (legacy) return read('plan');
    const [calendar,drills,...sections] = await Promise.all([read('plan'), read('code-drills'), ...parts.map(part => read('infra/'+part))]);
    return build(calendar,sections.flat(),drills);
  }
  root.StudyCourse = {load,build,parts,modules,phases};
})(globalThis);
