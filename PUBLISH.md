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
