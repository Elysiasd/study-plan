# 面试学习习惯计划

90 天、每天约 45 分钟（周日 10 分钟）、只抓 P0 的学习计划站点。纯静态，部署在 GitHub Pages。

- 线上：https://elysiasd.github.io/study-plan/
- 页面：今天（自动按北京时间选第 N 天）· 打卡日历 · 90 天序列（按周分组）· P0 八股 · 名词讲解表 · 每日资讯与周报

## 结构

```
index.html              单页应用入口
assets/style.css        基础样式、图解与动图
assets/desk.css         学习工作区与导航（浅色、深色、跟随系统）
news/content/           日报、周报源文件（JSON 及历史 TSX）
news/build/             静态生成与互动模板
scripts/verify-site.mjs  站点校验，可传北京时间日期检查更新缺口
assets/app.js           渲染、打卡、导入导出
assets/checkin-sync.js  打卡云端同步（私有仓库 + GitHub API，三方合并）
data/plan.json          90 天计划（由计划页源码生成）
data/checkins.json      旧版公开打卡记录（仅兼容读取，已不再写入）
data/lc-slugs.json      题号 → leetcode.cn 题目 slug、难度、是否已做过
scripts/checkin.sh      记录一次打卡并推送
scripts/extract-plan.mjs  从计划页 Canvas 源码重新生成 plan.json
scripts/verify-plan.mjs   校验 plan.json（90 天、日期、星期、链接）
PUBLISH.md              维护说明
```

## 随文查词

正文中带虚线的词可以悬停预览，左键或手机点按固定，点击空白处或按 Esc 关闭。键盘聚焦后可按 Enter 打开。名词表可搜索中文、英文全称和别名。词库随站点加载，查词不发送阅读内容。新增词条见 PUBLISH.md。

## 打卡怎么保存

- 网页上点「完成」/「最低标准」：先保存在当前浏览器（localStorage）；在「打卡日历」→「连接云端私有仓库」粘贴令牌后，会自动同步到私有仓库 `Elysiasd/study-plan-checkins`，换设备、换浏览器也能看到。首次连接会把本浏览器已有记录合并上去；令牌只存在当前浏览器，不会写进公开仓库。
- 在聊天里回复「打卡」：由助手运行 `scripts/checkin.sh` 写入同一个私有仓库。
- 页面会把云端记录和本浏览器记录合并显示；「导出 / 导入」可在浏览器之间搬运或备份本地记录。

站点是公开的：打卡只存日期和等级，放在私有仓库与本浏览器里，不含任何联系方式。

## 个人 AI 学校试验区

[升级路线图](docs/ai-school-roadmap.md) · [执行计划、多 Agent 分工与验收](docs/ai-school-delivery.md)

[线上技能复测](https://elysiasd.github.io/study-plan/school/) · V2.0b 选做试点：第 21–26 天的 Go / Python 首测与间隔复测。只按本地规则推荐，不调用大模型、不代打卡。作答记录仅存当前浏览器与站点地址，不随私库打卡同步。

从「今日学习」的学习路径下方进入，可隐藏至次日。每个北京日最多 2 题，周日 1 题。支持当天暂缓、错题回看及本周 / 上周的个人学习周报。试用区不向服务器提交答案。

在仓库根目录运行 `python3 -m http.server 8766 --bind 127.0.0.1`，打开 [技能复测](http://127.0.0.1:8766/school/)。只想看流程可用 [不留记录的日期预览](http://127.0.0.1:8766/school/?today=2027-01-02)。
