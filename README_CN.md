# FigureForge 本地科研绘图

在 Windows 上双击 `start.bat`，默认浏览器打开 [本地工作台](http://127.0.0.1:8000/custom/)。控制台显示实际端口。桌面快捷方式可指向同一个脚本。

| 用途 | 操作 |
| --- | --- |
| 首次检查 | 双击 `setup.bat`，使用已有的 Git、Node.js 22+ 和完整仓库。不需要 npm install、Conda、CUDA 或外部模型下载。 |
| 日常使用 | `start.bat` 首选 8000，遇到占用改用 8001 至 8099。重复启动复用活动服务。 |
| 停止 | 先下载结果，再双击 `stop.bat`。只对记录的回环端口发送带随机校验值的停止请求，不按进程名清理。 |
| 更新 | 先保存结果并停止服务，运行 `update.bat`。只在干净的 custom-api 分支执行，更新后重新启动。 |
| 恢复旧版 | 用 `git log --oneline` 找到稳定提交，在仓库外用 `git worktree add --detach ../FigureForge-review <SHA>` 建独立副本，检查后启动该副本。不要重置带工作内容的分支。 |

## 入口和隐私

- [本地图库](http://127.0.0.1:8000/) 支持离线关键词搜索、会议、年份、标签和预览。工作台的本地语义检索使用仓库中的 CLIP、WASM、向量和 BM25。首次搜索需加载本机资源。点击结果加入参考图，点击选中的缩略图移除。
- [个人绘图工作台](http://127.0.0.1:8000/custom/) 默认 OpenAI 官方。填写模型和密钥前先确认地址。云端按钮会传输对应的论文、摘要、提示、参考图或当前位图，可能收费。切换服务商不会清空编辑区，换服务商前检查材料。请勿上传未经许可的资料。
- [作者原版](http://127.0.0.1:8000/forge/) 保留原交互、两家聚合商及多轮重建算法。原版检索及部分任务会使用作者的线上服务，原版可能在浏览器本地存储密钥，也可能自动恢复任务。**官方密钥只在个人工作台录入**。原版服务商选择旁提供两个新入口。两页不自动互传密钥、论文或历史。
- 本地程序不写运行日志，不加载 .env，不记录请求内容。密钥和模型选择按服务商及地址保存在当前标签页内存，刷新或关闭页面会清空。仅语言偏好由工作台持久保存。请不要把真实密钥写进仓库、截图、命令行或发到聊天中。

## 接口配置与绘图

1. 选择 OpenAI 官方，Base 固定为 `https://api.openai.com/v1`。在本机页面粘贴 Key，点「测试连接并读取模型」，只请求 `GET /models`。读取的列表表示账号可见 ID，具体输入和接口支持仍由模型决定。没有对应权限时不要依据默认示例直接发起付费请求。
2. 分别设置论文、视觉、SVG、位图和重建模型。列表可选择，也可直接填 ID。官方文本默认 Responses，支持 Chat Completions 的模型可切换。官方 PDF 和 Astra 使用 Responses。推理强度只对适配过的官方系列或用户显式配置的兼容端发送。官方位图选择账号实际开通的 GPT Image 2.5 或 2.6 Flare、Sunburst。新型号需核对后再扩展 `custom/providers/api.mjs`。
3. 自定义服务选择 [兼容入口](http://127.0.0.1:8000/custom/?provider=compatible)，填写含版本前缀的 HTTPS 地址或本机 HTTP 地址，如 `http://127.0.0.1:9000/v1`。兼容端需允许浏览器 CORS，可无密钥。默认 Chat，可切换 Responses。图片端需支持 Images API、multipart 编辑及 b64_json 返回。Infistar、NoneLinear 的特殊协议、地区路由、任务恢复请走原版。
4. 输入绘图要求，可选择 PDF 后解析。核对摘要，搜索参考图或上传 PNG、JPEG、WebP。依次点「分析构图」「综合设计」，核对可编辑的文本结果。两个阶段各一次请求，可跳过。
5. 生成 SVG 或位图。无参考图的位图使用 generations，有参考图和修改使用 edits。重建默认取当前位图，或点击清空结果再用首张参考图。新入口使用视觉模型单次重绘为受限 SVG，复用上游场景解析和导出器；复杂渐变、嵌入图、标记、公式、文字位置和细连线需人工检查。导出链接在预览下方。每次替换结果前先下载文件。
6. 401 检查 Key，403 检查权限和地区，404 核对 Base 与模型，429 检查额度及限流。官方连接遇到跨域限制时可手动选择「本地代理」。代理仅支持固定官方地址的 models、responses、chat/completions、images/generations 和 images/edits，支持 JSON、SSE 透传和 multipart。工作台默认接收完整 JSON。模型列表超时 18 秒，其他调用 300 秒。超时后先核对用量，不自动重试。

## 上游维护

[同步工作流](https://github.com/tianjunyuan/topconf-paper-figure-gallery/actions/workflows/00-figureforge-sync.yml) 在默认分支 custom-api 每天 02:23 UTC 运行，可选 Run workflow 手动触发。只向 upstream-main 做快进推送。CI 以只读权限测试临时合并提交，再由独立发布作业核对树对象，按上游 SHA 去重建 PR。请用普通合并保留上游祖先关系。

冲突、历史分叉、关键脚本、工作流、服务、绘图入口或模型执行文件变化以及超过 80 个文件或 3000 行的改动会暂停，查看失败步骤再人工审阅。若上游含工作流变更，GitHub 可能拒绝默认令牌推送。此时在已授权的本机执行 `git fetch upstream main`、`git fetch origin upstream-main`、`git merge-base --is-ancestor origin/upstream-main upstream/main`，仅在祖先检查成功后运行 `git push origin upstream/main:refs/heads/upstream-main`。如历史分叉请停止。手动审阅在独立分支合并，执行 `node custom/check.mjs`、`python scripts/validate_gallery.py` 后向 custom-api 提 PR。保持工作流和锁清单原样，重新审查受保护的变动。

当前仓库没有启用自动合并或保护规则。只有仓库允许、目标分支受保护且 PR 仍待满足规则时，工作流才尝试排队自动合并。其他情况人工审阅。update.bat 仅快进已经进入个人远端 custom-api 且通过本地独立工作树测试的版本。离线浏览不需要运行更新脚本。

可选本机验收需已有 Playwright 和 Edge。启动后执行 `node custom/tests/edge.cjs`，模块需可由 Node 解析。该测试拦截云端请求，仅产生模拟文件，输出目录为 `.local/acceptance/`。请单独核对 [维护记录](PROJECT_LOG.md) 中的已验证范围。

本项目沿用 [上游](https://github.com/qwdwqfwq/topconf-paper-figure-gallery) 的 [MIT 代码许可](LICENSE)。论文图像版权归原作者及出版方，使用前阅读 [图片政策](docs/IMAGES_POLICY.md)。
