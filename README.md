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

[线上技能复测](https://elysiasd.github.io/study-plan/school/) · V2.1 试点：Go、Python、Node、容器与分布式限流。12 项技能，24 道练习、12 道独立验收题。第 21–26、28–33 天按课表开放。每天最多 2 题，周日 1 题，含验收。答完同一技能两道不同练习后可选择独立验收，首次提交单独计分，不纳入练习周报和间隔排程。静态题库仅供自测。

[个人能力画像与成长趋势](https://elysiasd.github.io/study-plan/school/#profile) · 在「技能复测」和「能力画像」之间切换，不丢失未提交的选项。按课表领域筛选，展开技能查看首测、复测、回落、验收及下次复测日期。近 4 / 8 / 12 周可切换暂时稳定数、练习正确率、复测正确率和独立验收通过率。没有作答不当作答错。画像按现有记录在本地计算，不额外保存或上传评分，不需要先连接私库。

**作答私库同步**：在同一浏览器先通过「打卡日历」连接私有仓库，再回到「技能复测」点「启用私库同步」。首次会合并当前站点的旧记录，之后打开页面、提交或网络恢复时自动同步。每台设备分别启用。请等到看到「私库已同步」再换设备。失败时点「立即同步」重试。若从未启用则只保存在本浏览器。

- 作答单独保存在 `Elysiasd/study-plan-checkins` 的 `school-attempts.json`，不写公开仓库、不改 `checkins.json`。记录日期、技能和题目 ID、验收标识、选项序号和对错；旧记录没有选项，不补猜。预览不读写个人记录或私库。
- 「停止同步」只停止作答同步。「清除本机作答记录」同时停止作答同步，不删除私库和 Git 历史；重新启用会合并回来。要清除共享的浏览器令牌，请到「打卡日历」断开连接。不同域名（包括 localhost 与线上）不共享本机记录或授权。

在仓库根目录运行 `python3 -m http.server 8766 --bind 127.0.0.1`，打开 [技能复测](http://127.0.0.1:8766/school/)。只想看流程可用 [不留记录的日期预览](http://127.0.0.1:8766/school/?today=2027-01-02)。
