# 维护说明

GitHub Pages 从 `main` 根目录发布。主站是静态文件，资讯有构建步骤。以下命令从仓库根目录执行。

## 日常维护（北京时间）

1. 核对 Git 远端及工作区，干净时才快进同步。检查 `data/news.json`，从上次更新后第一期开始补缺。同日增补写回原期号，不重复建期，不覆盖已核实内容。禁止根据日期自动填写打卡。
2. 北京时间 12:30 出刊，20:30 复查同一期；上午不发布。以最近一次真实核查时间为起点，至少回看 24 小时；对近期安全事件追溯 72 小时查找新披露和纠正。优先排重要性和时效，不按领域各限一条，也不要凑数。**标题只做线索，点开读正文与原始链接**。特别查 [OpenAI 失配与控制事件报告](https://openai.com/safety-alignment/misalignment-reports/)（按首次公开日期，不只看新闻 RSS）、各实验室研究与产品公告、国内 AI 动态和主流媒体。已有当期日报也要看当天后续，实质性新消息、报告更新和遗漏更正才增补；无变化不刷新时间。

   每日新增 `news/content/daily-YYYY-MM-DD.json`，参考 `daily-2026-12-21.json`。选取最近约 24 小时的 AI、科技、政治、人文和游戏资讯；补历史日期时用当时已发表的来源。逐项查证，优先第一手来源，`date` 记录所链原文标注的发布日期（精确时间可换算北京时间，只有日期则沿用原文），`updatedAt` 填本站实际更新的北京时间，格式 YYYY-MM-DDTHH:mm+08:00。区分事件、首次公开和转述的时间，不把新转载当新发布。重要事件附 `related: {source,url}` 作交叉引用，可用 `detail` 说明背景和证据边界。区分事实与评论。查不到就明确留缺，不编造。配一节不同主题的 AI 每日一学、可切换示例和自测。模板见 `news/build/Brief.tsx`，不用 Canvas。
3. 周一另加上周一日期命名的 `weekly-YYYY-MM-DD.json`，总结上一完整自然周，review 按日期链接七期日报。旧版 TSX 仍可构建，不能与 JSON 同名。
4. **默认主线是向量数据库与 AI Infra。** 查看 `data/infra/` 与 `assets/curriculum.js`，保持未来七天的原理、实验、自测与交付有覆盖。不要按旧计划继续出 Go / Node 项目八股、补 LeetCode 或覆盖新课；`data/plan.json` 只提供原始日历和旧版选修。仅在必要时改脚本；若更新了主站 JS 或 CSS，记得更新 `index.html` 对应资源版本。
   **术语查词**：新增课程、日报和周报时，核对技术名词，特别是“每日一学”标题与正文缩写。编辑 `assets/terms.js`，每条含规范名和别名（英文逗号分隔）、全称、准确定义、具体例子和参考链接键；没有可靠链接时用 `-`，不要编造引用或用同形缩写覆盖已有词。英文短词注意大小写。主站由 `assets/lookup.js` 标注，资讯由 `news/build/terms-runtime.js` 统一生成服务端和客户端标记，不手改生成物。改词库时同步更新 `index.html` 和 `news/build/build.mjs` 的 `terms.js` 版本号，重建后测试悬停、点击固定、触屏和 Escape。

5. 首次或依赖变化运行 `npm ci --prefix news --no-audit --no-fund`，之后运行：

```bash
npm run build --prefix news
node scripts/verify-site.mjs "$(TZ=Asia/Shanghai date +%F)"
# 修改 Python 原题或变式还须更新 data/code-drills.json（按 lessonId）。加载本地服务器后运行：
# ALL_CODE=1 node scripts/verify-code-browser.cjs http://127.0.0.1:8765/
# ALL_CODE=1 node scripts/verify-challenge-browser.cjs http://127.0.0.1:8765/
node scripts/verify-challenge.mjs        # 23 门基础实验 + 向量检索，90 个日期
# 本地服务器与 Playwright 就绪后：node scripts/verify-challenge-browser.cjs http://127.0.0.1:8765/
node scripts/verify-checkin-sync.mjs     # 改动 assets/checkin-sync.js 或 app.js 的同步逻辑时
git diff --check
```

6. 检查首页、日报、周报、动图、窄屏与深色模式。只提交已核对的源文件、`data/news.json`、`news/editions` 与 `news/assets/js` 的对应变化，检查隐私后正常推送 `main`，不强推。核对 Pages 构建的 commit、线上清单与新一期正文。未上线不要报告已发布。

## 记录打卡（用户在聊天里说「打卡」时）

打卡记录保存在**私有仓库** `Elysiasd/study-plan-checkins` 的 `checkins.json`（`{"days":[{"date","level"}]}`，按北京时间日期去重、排序）。网页端在「打卡日历」连接私有仓库令牌后会自动读写同一个文件；下面的脚本是聊天里的路径：

```bash
scripts/checkin.sh DATE LEVEL [--no-push]
```

- `DATE`：`YYYY-MM-DD`（北京时间），或 `today`（取 Asia/Shanghai 当天）
- `LEVEL`：`full`（完整打卡）｜`min`（只做了最低标准，用户说「打卡 最低」）｜`none`（撤销这一天）
- 同一天重复运行会覆盖，不会产生重复；记录按日期排序。

示例：

```bash
scripts/checkin.sh today full            # 今天完整打卡
scripts/checkin.sh 2026-12-31 min        # 补记 12-31 最低标准
scripts/checkin.sh 2026-12-31 none       # 撤销 12-31
```

脚本会：用 `gh api` 读取私有仓库的 `checkins.json` → 更新 → 带 `sha` 乐观锁 PUT 回去；可选镜像到 `CHECKIN_MIRROR` 指定的文件。
成功输出 `pushed: DATE LEVEL`；没有变化输出 `nothing changed`；`--no-push` 只在本地算出并打印新内容，不写 GitHub（测试用）。依赖已登录的 `gh` CLI（`CHECKIN_REPO` 可覆盖仓库名）。

### 网页端云端同步

- 入口：「打卡日历」→「连接云端私有仓库」，粘贴一枚只授予 `Elysiasd/study-plan-checkins` **Contents: Read and write** 的 GitHub Fine-grained PAT。
- 令牌仅存当前浏览器 localStorage（`studyplan.sync.v1`），只发往 `api.github.com`，不写进公开仓库、代码或日志；「断开连接」即清除。
- 同步逻辑在 `assets/checkin-sync.js`：本地 / 云端 / 上次同步基线三方合并（`reconcile`），本地改动优先；删除（撤销）会同步到云端，另一台设备的删除也会在下次同步时生效；并发写入遇 409/422 自动重读重试。
- 首次连接会把本浏览器已有记录并入云端；连接前先点「导出本地记录」留备份。
- 公开仓库的 `data/checkins.json` 仅作旧版兼容读取，不再写入。

用户从网页「导出」贴来的 JSON（`{"days":[{"date","level"}]}`）：逐条对每个日期运行一次 `checkin.sh` 即可。

连续打卡规则（在 `assets/app.js` 的 `streaks()`）：周日也算一天；漏掉的周日不断连续；今天还没打卡不算断。

## 维护新主线

课程源为 `data/infra/{foundations,vector,systems,capstone}.json`，按稳定的 `day` 与 `data/plan.json` 中的 `lessonId` 关联，`n` 是重新排课后的日历日；周日任务由 `assets/curriculum.js` 提供。更新字段后运行 `node scripts/verify-site.mjs` 与 `node scripts/verify-infra-browser.cjs http://127.0.0.1:8766/`。标准库示例应单独运行，禁止用真实个人数据构造公开课。扩展实验按 README 运行。

**题干自检**：`ask` 会单独出现在验收、次日回想、周日复盘和路线页。遮住代码和讲解后，仍应能读出对象、条件与所求；计算题给出必要数值和单位。`data/code-drills.json` 的 `prompt` 与代码同屏，原题和改码共用，勿把可变参数写死在题干里。

复测使用 `school/infra-skills.mjs`；`school/skills.mjs` 是归档。两套 ID 不得复用。同步层保留全部 ID，按当前路线投影到复测、班主任、画像、周报中。笔记和暂缓各自隔离。登录与打卡沿用原有设置；量化保持独立。

## 仅在明确要求修改后端归档时，从旧计划页刷新 plan.json

计划页（Canvas `661d273d-7f90-44f4-adf4-84992546888b`）是内容来源。计划页改了以后：

1. `ReadCanvas` 读取该 Canvas，并写入文件（`write_to_file: true`），得到源码路径 `<SRC>`。
2. 运行：

```bash
git pull --rebase origin main
node scripts/extract-plan.mjs "<SRC>"      # 生成 data/plan.json
node scripts/verify-plan.mjs               # 90 天、日期、星期、链接校验，必须输出 OK
git add data/plan.json && git commit -m "plan: refresh from canvas" && git push origin main
```

3. 若报 `data/lc-slugs.json 缺少题号 N`：在该文件里补一条 `"N": {"slug": "...", "title": "中文题名", "diff": "EASY|MEDIUM|HARD", "solved": false}`（slug 即 leetcode.cn 题目网址里的名字），再重新运行。已做过的题 `solved: true`（来源：`/workspace/study/leetcode-solved.md`）。
4. `<SRC>` 里的 `LEARN`、`SUN`、`THEMES`、`GLOSS`、`P1LATER`、`CYCLE`、`BASE` 是被解析的常量，计划页改动时请保持这几个名字和格式。

## 本地预览

```bash
python3 -m http.server 8765      # 然后打开 http://localhost:8765/
# 预览别的日期：http://localhost:8765/?today=2026-12-20#today（预览模式下打卡按钮关闭）
```

## 隐私

站点公开。不要提交手机号、邮箱、简历原文或任何凭证。提交前可跑：

```bash
grep -rniE "[0-9]{11}|@[a-z0-9.-]+\.[a-z]{2,}" . --exclude-dir=.git
```

## 旧版选修的学习内容与动图

每天页面 `#day/N`（旧链接 `#today/N` 仍可用）选择任务后在右侧或下方显示对应讲解。数据和代码分开放：

| 文件 | 内容 |
| --- | --- |
| `assets/anim.js` | 动图框架 `SA`：帧数据 → SVG，播放/暂停/单步/拖动/倍速，键盘 ←/→/空格，进入视口自动播一次，尊重 `prefers-reduced-motion` |
| `assets/anims-net.js` / `anims-os.js` / `anims-db.js` | 八股与小点的动图（网络 / 操作系统 / 数据库） |
| `assets/anims-algo.js` | 算法动图：真跑一遍算法记录每一步，带 Python 代码行高亮和变量面板 |
| `assets/learn.js` | `LEARN.days[序列第几天]`：bagu（一句话、知识点+动图 id、对比表、追问、易错点、名词）、micro；`LEARN.algos[题号]`：思路、复杂度、动图 id、易错点 |

新增一天的内容：

1. 在 `anims-*.js` 里 `SA.def("新id", { title, build() { return [{cap, svg, line?, vars?}] } })`，或者时序图直接写 `seq: { lanes, steps }`（参考 `tcp-3way`）。
2. 在 `learn.js` 的 `days` 里按稳定 `lessonId` 加一项，`points[].anim` 填动图 id（可以是数组）；算法在 `algos` 里按题号加。
3. 本地预览：`python3 -m http.server 8765`，打开 `http://localhost:8765/#day/N`；用 `node scripts/verify-site.mjs` 校验动图注册和帧生成，并检查浏览器控制台错误。
4. 八股 tab 会自动给有内容的知识点加「展开图解」，90 天列表会显示动图数量。

简历相关的小点（BootAgent、评测框架、透明网关）只放答题框架和通用知识，不写项目细节。

## 资讯（每日资讯日报、每周资讯、「AI每日一学」）

「资讯」标签：`https://elysiasd.github.io/study-plan/#news`；某一期：`#news/daily-2026-12-11`、`#news/weekly-2026-11-30`。
「今天」页的任务列表下面有「今日资讯」入口（当天没有日报时显示最新一期）。

| 路径 | 内容 |
| --- | --- |
| `news/content/<daily\|weekly>-YYYY-MM-DD.tsx` | 原始 Canvas 源码（周报日期 = 所汇总那一周的周一） |
| `news/build/kit.tsx` | 静态版 `grok/canvas` 组件库（来自 daily-news 站点的构建工具） |
| `news/build/build.mjs` | 构建：源码 → `news/editions/*.html`、`news/assets/js/*`、`data/news.json` |
| `news/editions/<id>.html` | 每一期的独立页面，带作业本页头和标签；也被「资讯」标签用 iframe 嵌入 |
| `news/assets/style.css` | 原日报样式（正文、图示） |
| `news/assets/news.css` | 作业本风格的页头、期号条；嵌入时隐藏重复的页头 |
| `data/news.json` | 期列表（标题、摘要、「AI每日一学」主题），「资讯」标签读取它 |
| `assets/news-tab.js` | 「资讯」标签的归档、筛选、阅读框，以及今天页的入口 |

### 旧版 Canvas 导入（仅维护历史格式时使用）

1. 用 `ReadCanvas` 读取那一期的 Canvas，并写入文件（`write_to_file: true`），记下路径 `<SRC>`。
2. 运行：

```bash
scripts/add-news.sh daily 2026-12-12 "<SRC>"          # 日报，日期与标题一致
scripts/add-news.sh weekly 2026-12-07 "<SRC>"         # 周报，日期用那一周的周一
```

脚本会：`git pull --rebase --autostash` → 去掉包裹行后存为 `news/content/<kind>-<date>.tsx` → 构建 → 隐私检查（手机号、邮箱）→ 提交 → 推送 `main`。
成功输出 `pushed: daily 2026-12-12`；没有变化输出 `nothing changed`。`--no-push` 只提交不推送。同一期再运行一次即覆盖（修订）。
只重新构建：`scripts/add-news.sh --rebuild`。

3. 验证：`curl -s -o /dev/null -w "%{http_code}" https://elysiasd.github.io/study-plan/news/editions/daily-2026-12-12.html` 返回 200。

- 构建失败多半是新一期用了 `news/build/kit.tsx` 里没有的组件，补上同名组件再运行，不要推送半成品。
- 这一步不会改动任何例行任务；日报、周报例行任务目前不会自动调用这个脚本。
- 资讯页面跟随学习计划的主题（`studyplan.theme`），只在点主题按钮时写入该键；不读写打卡记录 `studyplan.checkins.v2`。


## 技能复测（`school/`）

- 线上用户记录只允许由用户主动启用后同步到私库 `school-attempts.json`。禁止向公开站点提交记录、令牌、真实响应或用合成数据写入生产私库。保留题目 ID、选项次序和正确答案的语义，若必须重写，应迁移旧记录或保留旧题解析。
- 修改后运行 `node scripts/verify-skills.mjs`、`node scripts/verify-school.mjs`、`node --test scripts/verify-{schedule,daily,report,school-sync,profile,trends,memory,path,coach}.mjs`，用 `scripts/verify-school-browser.cjs`、`scripts/verify-exam-browser.cjs`、`scripts/verify-growth-browser.cjs` 和 `scripts/verify-coach-browser.cjs` 做隔离验证。复测前端的模块或样式变更要同步更新引用的版本号。
- 班主任的路径偏好与卡点笔记只允许写入专用的本机记忆键。不要将明文记忆备份或真实作答用作测试夹具。覆盖确认前后、暂缓、切回标准模式、损坏数据及预览隔离。

## 飞行手记与量化选修

更新导航、阅读区或路由后，在本机静态服务上运行 `node scripts/verify-flight-browser.cjs http://127.0.0.1:8766/` 和 `node scripts/verify-quant-browser.cjs http://127.0.0.1:8766/`（需 Playwright）。检查移动端全部导航可达，选择书签只改变阅读位置；量化练习仅保存本机通过的课程 ID。词库改动要同时更新主站与资讯模板的版本，重新构建全部期刊。
