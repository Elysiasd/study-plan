// Render only course material. No access to learning records, credentials or external services.
(function (root) {
  'use strict';
  const references = {
    '意图转译': ['Milvus · 带过滤的向量搜索','https://milvus.io/docs/filtered-search.md'],
    '向量检索': ['Faiss · 向量度量与归一化','https://github.com/facebookresearch/faiss/wiki/MetricType-and-distances'],
    '向量索引': ['Faiss · 索引结构与空间开销','https://github.com/facebookresearch/faiss/wiki/Faiss-indexes'],
    '检索评测': ['ACORN · 过滤条件与图检索','https://arxiv.org/abs/2403.04871'],
    'GPU 性能': ['PyTorch · CUDA 异步执行与测量','https://docs.pytorch.org/docs/stable/notes/cuda.html'],
    '训练系统': ['PyTorch · 训练数据加载','https://docs.pytorch.org/docs/stable/data.html'],
    '推理系统': ['PagedAttention · 论文原文','https://arxiv.org/abs/2309.06180'],
  };
  function road() {
    return '<div class="road">' + StudyCourse.phases.map(([first,last,title,summary]) =>
      `<a href="#day/${first}"><span>第 ${first}–${last} 天</span><b>${title}</b><small>${summary}</small></a>`).join('') + '</div>';
  }
  function review(d, days) {
    const back = d.n === 1 ? null : days.slice(0,d.n-1).reverse().find(x=>x.type==='study');
    return back ? {title:back.ask,answer:back.answer,day:back.n} : {
      title:'找两张海湾的帆船照片，越清楚越好。哪些要求是必须满足的？',
      answer:'先确认“海湾”指拍摄地点还是画面内容。数量是上限，清晰度是偏好，不能用无关照片凑数。',
    };
  }
  function tasks(d,days) {
    return [['闭卷回想',review(d,days).title,5], [d.mod,d.title,10],
      ['动手实验','改一个条件，检查结果',20], ['独立验收',d.ask,5], ['研究记录','留下今天的证据',5]];
  }
  const photos = [['A',2024,'海湾',80,95],['B',2023,'海湾',99,99],['C',2024,'山谷',95,90],['D',2024,'海湾',85,60],['E',2024,'海湾',70,75]];
  function simulator(day) {
    if (day===23) return `<div class="infra-demo" data-demo="photos">
      <div><label>拍摄地 <select name="place"><option>海湾</option><option>山谷</option><option>雪谷</option></select></label>
      <label>清晰度权重 <input name="weight" type="range" min="0" max="100" step="5" value="20"> <b></b></label></div>
      <output aria-live="polite"></output><table class="ltable"><thead><tr><th>ID</th><th>年份</th><th>地点</th><th>帆船</th><th>清晰</th><th>筛选结果</th></tr></thead><tbody></tbody></table>
      <p class="note">年份固定为 2024。综合分 = 帆船分 × (1 − 权重) + 清晰分 × 权重。示例分数为手填。</p></div>`;
    if (day===71) return `<div class="infra-demo" data-demo="kv"><div>
      <label>每请求词元数 <select name="tokens"><option>2048</option><option>4096</option><option>8192</option></select></label>
      <label>KV 头数 <select name="heads"><option>8</option><option>4</option></select></label></div>
      <output aria-live="polite"></output><p class="note">只算 4 GiB 的 KV 区：32 层，每头 128 维，元素 2 字节，K 和 V 各一份。</p></div>`;
    return '';
  }
  function updateDemo(box) {
    const field = key => box.querySelector(`[name="${key}"]`).value;
    const out = box.querySelector('output');
    if (box.dataset.demo==='kv') {
      const bytes = 2*32*Number(field('heads'))*128*2*Number(field('tokens'));
      out.textContent = `每请求 ${bytes/2**20} MiB · 理论上限 ${Math.floor(4*2**30/bytes)} 个并发请求`;
      return;
    }
    const weight = Number(field('weight'));
    box.querySelector('b').textContent = weight+'%';
    const rows = photos.map(([id,year,place,subject,clear]) => ({id,year,place,subject,clear,
      exclusion:year!==2024?'年份不符':place!==field('place')?'地点不符':'',score:((100-weight)*subject+weight*clear)/100}));
    const top = rows.filter(r=>!r.exclusion).sort((a,b)=>b.score-a.score).slice(0,2).map(r=>r.id);
    out.textContent = top.length ? `检索结果：${top.join(' → ')}${top.length<2?'（只找到一张）':''}` : '没有合格照片，不放宽硬条件。';
    const tbody=box.querySelector('tbody');
    tbody.replaceChildren();
    for (const row of rows) {
      const tr = tbody.insertRow();
      if (top.includes(row.id)) tr.className='hit';
      for (const text of [row.id,row.year,row.place,row.subject,row.clear,row.exclusion || row.score+' 分']) tr.insertCell().textContent=text;
    }
  }
  function mount(scope) {
    scope.querySelectorAll('.infra-demo').forEach(box=>{
      box.oninput = () => updateDemo(box);
      updateDemo(box);
    });
  }
  function extension(d) {
    if (![33,42,47,79].includes(d.lessonId)) return '';
    return `<div class="kp"><h4>进阶实验 · 用 Milvus Lite 验证过滤顺序</h4>
      <p>用第 48 天的五条虚构记录建立临时数据库。先用 Python 穷举合格项，再核对向量库结果，最后故意把过滤放到截断之后。</p>
      <p><a href="labs/filtered_search.py" download>下载 filtered_search.py</a> · 已安装 uv 时，在下载目录运行：</p>
      <figure class="code-card"><pre tabindex="0"><code>uv run --python 3.12 filtered_search.py</code></pre></figure>
      <p class="note">可选扩展。首次可能下载 Python 和依赖，不需要账户、GPU 或真实照片。脚本只操作临时库，退出后清理。</p>
      <details class="infra-check"><summary>预期结果</summary><p>海湾 [2, 4]，山谷 [5, 3]，雪谷为空。全库先取两条再筛海湾，只剩 [2]。这里只核对语义，不用五条数据推断生产性能。</p></details></div>`;
  }
  function detail(d, i, days, esc, hiCode) {
    const reveal = (label,text) => `<details class="infra-check"><summary>${esc(label)}</summary><p>${esc(text)}</p></details>`;
    if (d.type==='sun') {
      const prior = days.slice(Math.max(0,d.n-7),d.n-1).filter(x=>x.type==='study');
      return '<p>用 3 分钟回想、5 分钟核对、2 分钟决定下周要重做的实验。没有做过的项目留空。</p>' + prior.map(x=>
        `<div class="kp"><a href="#day/${x.n}">第 ${x.n} 天 · ${esc(x.title)} →</a>${reveal(x.ask,x.answer)}</div>`).join('');
    }
    if (i===0) {
      const r = review(d,days);
      return '<p>先用一句话回答，再核对。遇到概念缺口再回查，不必按日期补课。</p>'+reveal('核对思路',r.answer)+
        (r.day ? `<a href="#day/${r.day}">回看第 ${r.day} 天 →</a>` : '');
    }
    const example = `<figure class="code-card"><figcaption class="code-head"><b>最小实验</b><span class="code-lang">Python 3</span></figcaption><pre tabindex="0" aria-label="Python 示例"><code>${hiCode(d.code,'py')}</code></pre></figure>`;
    if (i===1) {
      const ref = d.lessonId===33 ? ['Milvus Lite · 本地向量数据库入门','https://milvus.io/docs/milvus_lite.md'] : references[d.mod];
      return `<p class="lone">${esc(d.concept)}</p>` + simulator(d.lessonId) + example +
        (ref ? `<a class="infra-ref" target="_blank" rel="noopener" href="${ref[1]}">${ref[0]} ↗</a>` : '');
    }
    if (i===2) return `<p>${esc(d.lab)}</p>` + simulator(d.lessonId) + example +
      '<p class="note">复制到本机 Python 3 运行，只需标准库。先预测输出，再改一个变量重跑。</p>' + reveal('核对实验结果与适用边界',d.check) + extension(d);
    if (i===3) return '<p>关掉示例，用新输入推导一次。说清适用条件，并举一个会改变结论的反例。</p>'+reveal('答完再核对',d.answer);
    return `<p class="lone">${esc(d.output)}</p><p>按「问题 → 对照 → 结果 → 局限」写四行。模拟值和实测值分列，没测过的不要填。复盘后再到下方确认打卡。</p>`;
  }
  root.InfraCourse={tasks,detail,road,mount};
})(globalThis);
