# 测试 Fixtures

此目录包含离线页面快照工作流，用于在不访问 Boss 直聘的情况下开发和回归测试打标逻辑。

**隐私警告**：按流程生成的 `*.html` 快照包含你真实账号的页面内容（姓名、简历附件、沟通记录等），已被 `.gitignore` 排除，严禁提交到仓库或分享给他人。

## 文件说明

| 文件 | 说明 | 是否入库 |
| --- | --- | --- |
| `build-fixtures.mjs` | 快照转换脚本（可入库） | ✅ |
| `oon-bundle.js` | 内容脚本合并产物（cat 命令再生） | ❌ |
| `*.html` | 页面快照（含个人数据） | ❌ |
| `*.json` | DevTools 捕获的原始响应 | ❌ |

## 再生流程

1. **捕获快照**（需登录 Boss 直聘的浏览器）：

   在 Chrome DevTools Console 里对以下三个页面分别执行
   `document.documentElement.outerHTML`，把返回的大 JSON 响应保存为
   `jobs.json`、`recommend.json`、`detail.json` 放进本目录
   （响应格式为 `{"result":{"value":"<!DOCTYPE html>..."}}`）：

   - `https://www.zhipin.com/web/geek/jobs`（职位列表，免登录可用）
   - `https://www.zhipin.com/web/geek/recommend`（个人中心，需登录）
   - `https://www.zhipin.com/job_detail/xxx.html`（任一独立详情页）

2. **构建 fixture**：

   ```sh
   # 仓库根目录下，先把内容脚本合并为 bundle
   cat extension/data/companies.js extension/data/keywords.js extension/data/selectors.js \
       extension/shared/store.js extension/shared/aiprompt.js \
       extension/content/judge.js extension/content/extract.js \
       extension/content/inject.js extension/content/main.js > test/fixtures/oon-bundle.js

   node test/fixtures/build-fixtures.mjs <存放 json 的目录>
   ```

3. **本地预览**：

   ```sh
   cd test/fixtures && python3 -m http.server 8931
   ```

   打开 `http://127.0.0.1:8931/jobs.html` 等三个页面。加载约 0.6s / 2.5s 后，
   页面标题会变成自检报告，例如：
   `OON L15:ggggggggggggggg JD=red|... st=0/15/0/0`
   （15 张列表卡全绿、详情面板红标、统计落库）。
