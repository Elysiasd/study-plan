#!/usr/bin/env bash
# 把一期每日资讯（日报）或每周资讯（周报）加进学习计划网站的「资讯」标签，并发布。
#   scripts/add-news.sh <daily|weekly> <YYYY-MM-DD> <ReadCanvas 输出文件> [--no-push]
#   scripts/add-news.sh --rebuild [--no-push]      # 只重新构建（改了 news/build 或 news/assets 之后）
# <ReadCanvas 输出文件> 可以带读取结果的包裹行，脚本会去掉。
# 周报的日期用所汇总那一周的周一，例如 2026-11-30 表示 11月30日–12月6日 那一期。
# 同一 kind + date 再运行一次即覆盖（修订）。
set -euo pipefail
cd "$(dirname "$0")/.."
push=1
args=()
for a in "$@"; do if [[ "$a" == "--no-push" ]]; then push=0; else args+=("$a"); fi; done

git pull -q --rebase --autostash origin main || { echo "git pull --rebase 失败，请先处理" >&2; exit 5; }

if [[ "${args[0]:-}" != "--rebuild" ]]; then
  kind="${args[0]:?kind: daily|weekly}"; date="${args[1]:?date YYYY-MM-DD}"; src="${args[2]:?path to ReadCanvas output}"
  [[ "$kind" == daily || "$kind" == weekly ]] || { echo "kind must be daily or weekly" >&2; exit 2; }
  [[ "$date" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]] || { echo "bad date (YYYY-MM-DD)" >&2; exit 2; }
  [[ -f "$src" ]] || { echo "source not found: $src" >&2; exit 2; }
  out="news/content/${kind}-${date}.tsx"
  # 从第一行 import 开始保留；去掉 </cursor_untrusted...> 之类的包裹行
  awk 'f||/^import[ ]*\{/{f=1} f' "$src" | grep -v 'cursor_untrusted' > "$out.tmp"
  grep -q 'from "grok/canvas"' "$out.tmp" || { rm -f "$out.tmp"; echo "源文件里没有 grok/canvas 的 import，不像是 Canvas 源码" >&2; exit 3; }
  mv "$out.tmp" "$out"
  label="${kind} ${date}"
else
  label="rebuild"
fi

if [[ ! -d news/node_modules ]]; then (cd news && npm ci --no-audit --no-fund >/dev/null); fi
if ! node news/build/build.mjs; then
  echo "BUILD FAILED - 没有发布。多半是新一期用了 news/build/kit.tsx 里没有的组件，在 kit.tsx 里补上同名组件再运行。" >&2
  exit 4
fi

# 隐私检查：不发布手机号、邮箱（忽略 SVG 小数坐标里的数字串）
if ! python3 - <<'PY'
import re, glob, os, sys
ph = re.compile(r'(?<![\d.])1[3-9]\d{9}(?!\d)')
em = re.compile(r'[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}')
bad = []
for root in ("news", "data", "assets"):
    for f in glob.glob(root + "/**/*", recursive=True):
        if not os.path.isfile(f) or "node_modules/" in f:
            continue
        try:
            t = open(f, encoding="utf-8").read()
        except Exception:
            continue
        for m in list(ph.finditer(t)) + list(em.finditer(t)):
            bad.append(f"{f}: {m.group(0)}")
if bad:
    print("\n".join(bad)); sys.exit(1)
PY
then echo "PRIVACY CHECK FAILED - 发现疑似手机号或邮箱，没有发布。" >&2; exit 6; fi

git add -A -- news data/news.json
if git diff --cached --quiet; then echo "nothing changed"; exit 0; fi
git commit -q -m "news: ${label}"
if [[ "$push" == 1 ]]; then git push -q origin main && echo "pushed: ${label}"; else echo "committed (not pushed): ${label}"; fi
