#!/usr/bin/env bash
# 记录一次打卡：更新 data/checkins.json（按日期去重、排序），可选镜像到 CHECKIN_MIRROR，提交并推送。
# 用法：scripts/checkin.sh DATE LEVEL [--no-push]
#   DATE   YYYY-MM-DD（北京时间），或 today
#   LEVEL  full（完整打卡）| min（最低标准）| none（撤销这一天）
set -euo pipefail
usage() { echo "usage: $0 DATE(YYYY-MM-DD|today) LEVEL(full|min|none) [--no-push]" >&2; exit 2; }
[ $# -ge 2 ] || usage
DATE="$1"; LEVEL="$2"; PUSH=1
[ "${3:-}" = "--no-push" ] && PUSH=0
[ "$DATE" = "today" ] && DATE="$(TZ=Asia/Shanghai date +%F)"
[[ "$DATE" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]] || usage

case "$LEVEL" in full|min|none) ;; *) usage ;; esac

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MIRROR="${CHECKIN_MIRROR:-}"
cd "$ROOT"
if [ "$PUSH" = 1 ]; then git pull --rebase --autostash -q origin main; fi

node - "$ROOT/data/checkins.json" "$DATE" "$LEVEL" <<'JS'
const fs = require("fs");
const [, , file, date, level] = process.argv;
const t = Date.parse(date);
const start = require(process.cwd() + '/data/plan.json').start;
const today = new Date(Date.now()+8*3600000).toISOString().slice(0,10);
if (!Number.isFinite(t) || new Date(t).toISOString().slice(0,10) !== date || date < start || date > today) {
  console.error(`bad date: ${date} (expected ${start} … ${today})`); process.exit(2);
}
const j = JSON.parse(fs.readFileSync(file, "utf8"));
const map = new Map((j.days || []).map((d) => [d.date, d.level]));
if (level === "none") map.delete(date); else map.set(date, level);
j.days = [...map.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([date, level]) => ({ date, level }));
fs.writeFileSync(file, JSON.stringify(j) + "\n");
JS

if [ -n "$MIRROR" ]; then mkdir -p "$(dirname "$MIRROR")" && cp data/checkins.json "$MIRROR"; fi
git add data/checkins.json
if git diff --cached --quiet -- data/checkins.json; then echo "nothing changed: $DATE $LEVEL"; exit 0; fi
git commit -q -m "checkin: $DATE $LEVEL" -- data/checkins.json
if [ "$PUSH" = 1 ]; then git push -q origin main && echo "pushed: $DATE $LEVEL"; else echo "committed (not pushed): $DATE $LEVEL"; fi
