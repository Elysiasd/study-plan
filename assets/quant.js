// Optional, self-paced course. Progress never enters the check-in or school journals.
(function () {
  'use strict';
  const key = 'studyplan.quant.v1';
  const signed = n => (n > 0 ? '+' : '') + n;
  const lessons = [
    {
      id: 'bp', name: '基点换算', title: '1 万元的 5 bp 是多少钱？',
      text: '基点（bp）是用来表示很小比例的单位。把 1 万元平均分成 1 万份，每份 1 元。5 bp 就是其中的 5 份，也就是 5 元。',
      range: ['费率', 0, 100, 5, 'bp'],
      calc: n => [`${n} 元`, `10,000 元 × ${n} ÷ 10,000 = ${n} 元`, `${n} bp = ${(n / 100).toFixed(2)}%`],
      note: '100 bp 等于 1 个百分点。费率从 1% 变成 1.05%，只提高了 5 bp，并没有提高 5 个百分点。',
      question: '如果金额改为 2 万元，单边成本仍是 5 bp，一次要花多少？',
      choices: ['5 元', '10 元', '100 元'], correct: 1,
      why: '先把 5 bp 换成小数 0.0005，再乘 20,000。金额翻倍，费用也翻倍。'
    },
    {
      id: 'cost', name: '交易成本', title: '价格涨了，为什么还是亏？',
      text: '花 10,000 元买入，后来卖了 10,008 元。先不扣费，毛收益是 8 元。买入和卖出各收一次费用，剩下的才是净收益。',
      range: ['单边成本', 0, 15, 5, 'bp'],
      calc(n) {
        const fees = 20008 * n / 10000;
        return [`${(8 - fees).toFixed(2)} 元`, `8 − (10,000 + 10,008) × ${n} ÷ 10,000`, `两次费用合计 ${fees.toFixed(2)} 元`];
      },
      note: '试着从 0 拖到 5。单边 5 bp 时，买入花 5 元，卖出花约 5 元，最后净亏约 2 元。真实交易还可能遇到点差和滑点。',
      question: '如果买入和卖出的成交额都是 1 万元，单边 2 bp，合计费用是多少？',
      choices: ['2 元', '20 元', '4 元'], correct: 2,
      why: '买一次 2 元，卖一次也要 2 元。不能只减去单边成本。'
    },
    {
      id: 'bars', name: '读懂 K 线', title: '一根 K 线里发生了什么？',
      text: '把 09:00 到 09:15 之前的交易压缩成四个数：第一笔 100 元，最高 105 元，最低 95 元，最后一笔 102 元。它们是开、高、低、收。',
      range: ['收盘价', 95, 105, 102, '元'],
      diagram(close) {
        const y = 80 - (close - 100) * 12;
        return `<svg class="q-candle" role="img" aria-label="开盘 100，收盘 ${close}，最高 105，最低 95" viewBox="0 0 310 160">
          <g stroke="currentColor" stroke-width="2">
            <path d="M155 20V140"/>
            <rect x="139" width="32" y="${Math.min(y, 80)}" height="${Math.abs(y-80)}" fill="currentColor"/>
            <path d="M104 80H155M155 ${y}H205"/>
          </g>
          <g fill="currentColor" font-size="14">
            <text x="132" y="24" text-anchor="end">最高 105</text><text x="132" y="144" text-anchor="end">最低 95</text>
            <text x="96" y="85" text-anchor="end">开盘 100</text><text x="210" y="${y+5}">收盘 ${close}</text>
          </g></svg>`;
      },
      calc: n => [`${signed(n - 100)}%`, `(${n} − 100) ÷ 100 × 100%`, '开盘 100 · 最高 105 · 最低 95'],
      note: '粗柱连接开盘和收盘，细线两端标出最高和最低。收益率用变化量除以起点。09:15 之前最后一笔还可能改变；收盘价只有在这段时间结束后才确定。',
      question: '仅凭这根 K 线，你能确定是先涨到 105 还是先跌到 95 吗？',
      choices: ['无法确定', '先到 105', '先到 95'], correct: 0,
      why: '四个价格没有记录中间的先后顺序。需要看更细的成交时间记录。'
    },
    {
      id: 'flow', name: '主动成交与 CVD', title: '每笔都有买卖双方，为什么还会有量差？',
      text: '区别在于谁先接受对方挂出的价格。买方立刻吃掉卖单，算主动买入；卖方立刻卖给等候的买家，算主动卖出。每笔成交量只记一次。',
      range: ['100 个中，主动买入', 0, 100, 60, '个'],
      calc: n => [`${signed(2 * n - 100)} 个`, `${n} 个主动买 − ${100 - n} 个主动卖`, `上一段 CVD 为 12，现在为 ${signed(12 + 2 * n - 100)}`],
      note: '上面的大数字是这一段的量差，把它加到上一次的累计值上，就是新的 CVD。它不表示买家人数，也不是未成交的挂单。',
      question: '上一段 CVD 为 12，本段主动买 46 个、主动卖 54 个。新的 CVD 是多少？',
      choices: ['−8', '4', '20'], correct: 1,
      why: '本段的量差为 46 − 54 = −8。累计值还要算上之前的 12，所以是 4。'
    },
    {
      id: 'divergence', name: '识别底背离', title: '价格创新低，CVD 也跟着下去了吗？',
      text: '我们只看 20 根已收盘的 K 线。前 19 根的最低收盘价是 100，现在收在 99。再单独看 CVD：它之前最低是 −10。把当前值拖到 −10 的两侧试试。',
      range: ['当前 CVD', -20, 0, -8, ''],
      calc: n => [n >= -10 ? '符合底背离' : '不符合底背离', `价格 99 < 100，CVD 为 ${n} ${n >= -10 ? '≥' : '<'} −10`, n >= -10 ? '只有价格创新低' : '两者都创新低'],
      note: '这里的定义允许 CVD 等于前低。它只给事件分组，不保证之后会反弹。每次先判断条件，再看未来的结果。',
      question: '价格从前低 100 跌到 98，CVD 从前低 −10 变成 −12。属于哪一组？',
      choices: ['背离组', '价格未创新低', '不背离组'], correct: 2,
      why: '−12 小于 −10，两个量都创新低。注意负数越靠左，数值越小。'
    },
    {
      id: 'risk', name: '风险与 R 倍数', title: '视频里的 +1.79R，等于赚了 179% 吗？',
      text: '假设账户有 1 万元，这一笔按买入价和计划止损价算，起初愿意承担的亏损是 100 元。我们把这 100 元叫作 1R。R 和账户收益率用的分母不同。',
      range: ['最终盈亏', -150, 250, 179, '元'],
      calc: n => [`${(n / 100).toFixed(2)}R`, `${n} 元 ÷ 100 元`, `相对于 1 万元账户：${(n / 100).toFixed(2)}%`],
      note: '在这个例子里，+1.79R 是赚 179 元。若起始风险换成 50 元，同样的 +1.79R 只赚 89.50 元。实际亏损可能超过计划的 1R。',
      question: '一笔计划风险 50 元，最终赚了 75 元。相当于多少 R？',
      choices: ['1.5R', '0.75R', '75R'], correct: 0,
      why: '用实际盈亏除以最初的风险金额：75 ÷ 50 = 1.5。'
    },
    {
      id: 'mean', name: '胜率与均值', title: '三次有两次赚钱，合起来却亏了？',
      text: '三次各用相同金额，前两次分别赚 1 元和 3 元。拖动第三次的亏损额。只要第三次仍然亏，胜率就一直是三分之二，但平均结果可能变号。',
      range: ['第三次亏损', 1, 20, 10, '元'],
      calc: n => [`${((4 - n) / 3).toFixed(2)} 元`, `(1 + 3 − ${n}) ÷ 3`, `每次平均盈亏 · 中位数仍是 1 元`],
      note: '中位数是排好序后的中间值。报告中 308 次背离事件的毛收益中位数为 +0.47 bp，均值为 −2.80 bp。少数较大的亏损可能拉低均值。',
      question: '四笔各赚 1 元，另一笔亏 9 元。平均每笔是多少？',
      choices: ['+0.8 元', '−1 元', '−5 元'], correct: 1,
      why: '合计 4 − 9 = −5 元，除以 5 笔，每笔平均亏 1 元。80% 的胜率没有告诉你每次赚亏多少。'
    },
    {
      id: 'evidence', name: '读懂实验结论', title: '差了 −3.33 bp，能证明背离有害吗？',
      text: '一项 2025 年 BTCUSDT 现货练习，用上半年探索，下半年留作样本外检查。每次新低后等 15 分钟，再看一小时。308 次背离的毛收益均值是 −2.80 bp，469 次不背离的是 +0.53 bp。',
      range: ['假设的不背离组均值', -5, 5, 0.53, 'bp', 0.01],
      calc: n => [`${(-2.8 - n).toFixed(2)} bp`, `−2.80 − (${n.toFixed(2)})`, '背离组减不背离组 · 拖动只是假设，不重算区间'],
      note: '真实样本的差是 −3.33 bp。按周分块重采样 5,000 次，近似 95% 置信区间是 [−10.47, +3.84] bp。区间包括零，证据还不足以确定方向。它不是 95% 的交易都落在这个范围内。',
      question: '看完下半年结果后又改了多次规则，怎样更公平地做回测？',
      choices: ['只展示最好的一版', '继续把下半年当作盲测', '固定规则，另留没看过的数据'], correct: 2,
      why: '用过的结果已经影响了选择。需要新样本，也要检查前视偏差，例如不能在开盘时就用当天的最终收盘价。'
    }
  ];

  // Only known lesson IDs can be restored. A missed answer never erases a prior pass.
  let temporary = false;
  const passed = new Set();
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(saved)) lessons.forEach(l => { if (saved.includes(l.id)) passed.add(l.id); });
  } catch { temporary = true; }
  const storageNote = () => temporary ? '浏览器存储不可用，进度仅本次有效。' : '进度只存本浏览器，不计入打卡。';
  const progress = () => `已通过 ${passed.size} / ${lessons.length}`;
  const href = lesson => '#quant/' + lesson.id;

  function view(id) {
    const lesson = lessons.find(l => l.id === id) || lessons.find(l => !passed.has(l.id)) || lessons[0];
    const [label, min, max, initial, , step = 1] = lesson.range;
    const index = lessons.indexOf(lesson);
    return `<div class="quant" data-lesson="${lesson.id}">
      <header class="q-head"><h1>量化入门</h1><a class="btn sm" href="#gloss/quant">量化名词表 →</a></header>
      <div class="q-body">
        <aside class="q-path"><div class="q-between"><strong>读懂第一份报告</strong><span id="q-progress">${progress()}</span></div>
          <progress aria-label="已通过的课数" max="${lessons.length}" value="${passed.size}"></progress>
          <nav aria-label="量化课程目录">${lessons.map((l,i) => `<a href="${href(l)}" ${l === lesson ? 'aria-current="step"' : ''}>
            <span class="q-index" ${passed.has(l.id) ? 'aria-label="已通过"' : ''}>${passed.has(l.id) ? '✓' : i+1}</span>${l.name}</a>`).join('')}</nav>
          <p class="q-save">${storageNote()}</p>
        </aside>
        <section id="reading" tabindex="-1"><div class="panel-title">第 ${index+1} 课 · 约 3 分钟</div>
          <article class="lcard"><h2>${lesson.title}</h2><p>${lesson.text}</p>
            <div class="q-sim">
              <div class="q-between"><label for="q-range">${label}</label><b id="q-value"></b></div>
              <input id="q-range" type="range" min="${min}" max="${max}" step="${step}" value="${initial}">
              ${lesson.diagram ? '<div class="q-diagram"></div>' : ''}
              <output for="q-range" id="q-result"></output>
            </div>
            <p>${lesson.note}</p>
            <div class="q-quiz"><strong>随堂自测</strong><p id="q-question">${lesson.question}</p>
              <div class="q-options" role="group" aria-labelledby="q-question">${lesson.choices.map((text,i)=>`<button class="btn" data-choice="${i}">${text}</button>`).join('')}</div>
              <p class="q-feedback" role="status"></p>
            </div>
            <div class="q-bottom"><a href="${href(lessons[index-1] || lessons[0])}" ${index ? '' : 'hidden'}>← 上一课</a><span></span>
              ${lessons[index+1] ? `<a href="${href(lessons[index+1])}" class="btn primary">下一课 →</a>` : '<a href="#quant" class="btn primary">返回课程 →</a>'}
            </div>
          </article>
          <p class="q-help">点虚线词查解释。答对即记录通过，可随时重练。数字仅供学习。</p>
        </section>
      </div>
    </div>`;
  }

  function mount(root) {
    const query = selector => root.querySelector(selector);
    const id = query('.quant').dataset.lesson;
    const lesson = lessons.find(l => l.id === id);
    // A local host can supply an accompanying report without linking private files on Pages.
    const report = document.getElementById('quant-report');
    if (report) query('.q-head').append(report.content.cloneNode(true));
    const range = query('#q-range');
    const result = query('#q-result');
    function recalc() {
      const [value, formula, detail] = lesson.calc(range.valueAsNumber);
      const label = `${range.value} ${lesson.range[4]}`;
      range.setAttribute('aria-valuetext', label);
      query('#q-value').textContent = label;
      if (lesson.diagram) query('.q-diagram').innerHTML = lesson.diagram(range.valueAsNumber);
      result.innerHTML = `<b>${value}</b><span>${formula}</span><span>${detail}</span>`;
    }
    range.addEventListener('input', recalc);
    recalc();
    const options = query('.q-options');
    const feedback = query('.q-feedback');
    options.addEventListener('click', event => {
      const choice = event.target.closest('button');
      if (!choice) return;
      const correct = Number(choice.dataset.choice) === lesson.correct;
      options.querySelectorAll('button').forEach(b => b.removeAttribute('data-result'));
      choice.dataset.result = correct ? 'right' : 'wrong';
      feedback.textContent = (correct ? '答对了。' : '再试一次。') + lesson.why;
      if (!correct) return;
      passed.add(lesson.id);
      try {
        localStorage.setItem(key, JSON.stringify([...passed]));
        temporary = false;
      } catch { temporary = true; }
      const badge = query('[aria-current="step"] .q-index');
      badge.textContent = '✓';
      badge.setAttribute('aria-label', '已通过');
      query('#q-progress').textContent = progress();
      query('progress').value = passed.size;
      query('.q-save').textContent = storageNote();
      if (passed.size === lessons.length) feedback.textContent += ' 全部通过！现在可以试着解释实验结果了。';
    });
  }
  window.QuantCourse = { view, mount };
})();
