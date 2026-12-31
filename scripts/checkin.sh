#!/usr/bin/env bash
# 记录一次打卡：写入私有仓库 Elysiasd/study-plan-checkins 的 checkins.json（按日期去重、排序）。
# 用法：scripts/checkin.sh DATE LEVEL [--no-push]
#   DATE   YYYY-MM-DD（北京时间），或 today
#   LEVEL  full（完整打卡）| min（最低标准）| none（撤销这一天）
#   --no-push  只在本地算出新内容并打印，不写 GitHub（测试用）
# 环境变量：CHECKIN_REPO 覆盖仓库，CHECKIN_FILE 覆盖文件名，CHECKIN_MIRROR 额外镜像到本地文件。
# 依赖已登录的 gh CLI（gh auth status）；网页端同步见 assets/checkin-sync.js。
set -euo pipefail
usage() { echo "usage: $0 DATE(YYYY-MM-DD|today) LEVEL(full|min|none) [--no-push]" >&2; exit 2; }
[ $# -ge 2 ] || usage
DATE="$1"; LEVEL="$2"; PUSH=1
[ "${3:-}" = "--no-push" ] && PUSH=0
[ "$DATE" = "today" ] && DATE="$(TZ=Asia/Shanghai date +%F)"
[[ "$DATE" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]] || usage

case "$LEVEL" in full|min|none) ;; *) usage ;; esac

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REPO="${CHECKIN_REPO:-Elysiasd/study-plan-checkins}"
FILE="${CHECKIN_FILE:-checkins.json}"
MIRROR="${CHECKIN_MIRROR:-}"
cd "$ROOT"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

sha=""
if gh api -H "Accept: application/vnd.github+json" "repos/$REPO/contents/$FILE?ref=main" > "$TMP/remote.json" 2> "$TMP/err.txt"; then
  sha="$(node - "$TMP/remote.json" "$TMP/checkins.json" <<'JS'
const fs = require("fs");
const r = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
fs.writeFileSync(process.argv[3], Buffer.from(r.content || "", "base64").toString("utf8"));
process.stdout.write(r.sha || "");
JS
)"
elif grep -q "HTTP 404" "$TMP/err.txt"; then
  printf '%s\n' '{"days":[]}' > "$TMP/checkins.json"
else
  cat "$TMP/err.txt" >&2; exit 1
fi

cp "$TMP/checkins.json" "$TMP/before.json"
node - "$TMP/checkins.json" "$DATE" "$LEVEL" "$ROOT" <<'JS'
const fs = require("fs");
const [, , file, date, level, root] = process.argv;
const t = Date.parse(date);
const start = JSON.parse(fs.readFileSync(root + "/data/plan.json", "utf8")).start;
const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
if (!Number.isFinite(t) || new Date(t).toISOString().slice(0, 10) !== date || date < start || date > today) {
  console.error(`bad date: ${date} (expected ${start} … ${today})`); process.exit(2);
}
const j = JSON.parse(fs.readFileSync(file, "utf8"));
const map = new Map((j.days || []).filter(d => d.date >= start).map((d) => [d.date, d.level]));
if (level === "none") map.delete(date); else map.set(date, level);
j.note = j.note || "学习计划打卡记录（私有仓库，仅存日期与等级）";
j.days = [...map.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([date, level]) => ({ date, level }));
fs.writeFileSync(file, JSON.stringify(j) + "\n");
JS

if cmp -s "$TMP/before.json" "$TMP/checkins.json"; then echo "nothing changed: $DATE $LEVEL"; exit 0; fi
if [ -n "$MIRROR" ]; then mkdir -p "$(dirname "$MIRROR")" && cp "$TMP/checkins.json" "$MIRROR"; fi
if [ "$PUSH" = 0 ]; then cat "$TMP/checkins.json"; echo "not pushed: $DATE $LEVEL"; exit 0; fi

CONTENT="$(base64 -i "$TMP/checkins.json" | tr -d '\n')"
ARGS=(-X PUT "repos/$REPO/contents/$FILE" -f message="checkin: $DATE $LEVEL" -f content="$CONTENT" -f branch=main)
if [ -n "$sha" ]; then ARGS+=(-f sha="$sha"); fi
if gh api "${ARGS[@]}" > /dev/null; then echo "pushed: $DATE $LEVEL"; else echo "push failed: $DATE $LEVEL" >&2; exit 1; fi
