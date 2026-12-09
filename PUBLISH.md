# 维护说明

站点没有构建步骤：`index.html` + `assets/` + `data/*.json`，推送到 `main` 后 GitHub Pages 约 1 分钟内更新。
本仓库不使用 GitHub Actions（令牌没有 workflow 权限）；Pages 来源是 `main` 分支根目录，带 `.nojekyll`。

## 记录打卡（用户在聊天里说「打卡」时）

```bash
cd /workspace/study-plan-site
scripts/checkin.sh DATE LEVEL [--no-push]
```

- `DATE`：`YYYY-MM-DD`（北京时间），或 `today`（取 Asia/Shanghai 当天）
- `LEVEL`：`full`（完整打卡）｜`min`（只做了最低标准，用户说「打卡 最低」）｜`none`（撤销这一天）
- 同一天重复运行会覆盖，不会产生重复；记录按日期排序。

示例：

```bash
scripts/checkin.sh today full            # 今天完整打卡
scripts/checkin.sh 2026-12-09 min        # 补记 12-09 最低标准
scripts/checkin.sh 2026-12-09 none       # 撤销 12-09
```

脚本会：`git pull --rebase` → 更新 `data/checkins.json` → 镜像到 `/workspace/study/checkins.json` → `git commit` → `git push origin main`。
成功输出 `pushed: DATE LEVEL`；没有变化输出 `nothing changed`。`--no-push` 只提交不推送（测试用）。

用户从网页「导出」贴来的 JSON（`{"days":[{"date","level"}]}`）：逐条对每个日期运行一次 `checkin.sh` 即可。

连续打卡规则（在 `assets/app.js` 的 `streaks()`）：周日也算一天；漏掉的周日不断连续；今天还没打卡不算断。

## 从计划页刷新 plan.json

计划页（Canvas `661d273d-7f90-44f4-adf4-84992546888b`）是内容来源。计划页改了以后：

1. `ReadCanvas` 读取该 Canvas，并写入文件（`write_to_file: true`），得到源码路径 `<SRC>`。
2. 运行：

```bash
cd /workspace/study-plan-site
git pull --rebase origin main
node scripts/extract-plan.mjs "<SRC>"      # 生成 data/plan.json
node scripts/verify-plan.mjs               # 90 天、日期、星期、链接校验，必须输出 OK
git add -A && git commit -m "plan: refresh from canvas" && git push origin main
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

## 学习内容与动图（第 1–14 天已完成）

每天页面 `#day/N`（旧链接 `#today/N` 仍可用）在任务卡片下面显示「学习内容 · 图解」。数据和代码分开放：

| 文件 | 内容 |
| --- | --- |
| `assets/anim.js` | 动图框架 `SA`：帧数据 → SVG，播放/暂停/单步/拖动/倍速，键盘 ←/→/空格，进入视口自动播一次，尊重 `prefers-reduced-motion` |
| `assets/anims-net.js` / `anims-os.js` / `anims-db.js` | 八股与小点的动图（网络 / 操作系统 / 数据库） |
| `assets/anims-algo.js` | 算法动图：真跑一遍算法记录每一步，带 Python 代码行高亮和变量面板 |
| `assets/learn.js` | `LEARN.days[序列第几天]`：bagu（一句话、知识点+动图 id、对比表、追问、易错点、名词）、micro；`LEARN.algos[题号]`：思路、复杂度、动图 id、易错点 |

新增一天的内容：

1. 在 `anims-*.js` 里 `SA.def("新id", { title, build() { return [{cap, svg, line?, vars?}] } })`，或者时序图直接写 `seq: { lanes, steps }`（参考 `tcp-3way`）。
2. 在 `learn.js` 的 `days` 里按计划的序列天数加一项，`points[].anim` 填动图 id（可以是数组）；算法在 `algos` 里按题号加。
3. 本地预览：`python3 -m http.server 8765`，打开 `http://localhost:8765/#day/N`；用 `/workspace/study-plan-shot-tool/alldays.mjs` 检查每天的动图数量和控制台错误。
4. 八股 tab 会自动给有内容的知识点加「展开图解」，90 天列表会显示动图数量。

简历相关的小点（BootAgent、评测框架、透明网关）只放答题框架和通用知识，不写项目细节。
