# FigureForge 本地科研绘图

在 Windows 上双击 `start.bat`，默认浏览器打开 [作者原版四步绘图页](http://127.0.0.1:8000/forge/)。控制台显示实际端口。桌面快捷方式可指向同一个脚本。

| 用途 | 操作 |
| --- | --- |
| 首次检查 | 双击 `setup.bat`，使用已有的 Git、Node.js 22+ 和完整仓库。不需要 npm install、Conda、CUDA 或外部模型下载。 |
| 日常使用 | `start.bat` 首选 8000，遇到占用改用 8001 至 8099。重复启动复用活动服务。 |
| 停止 | 先下载结果，再双击 `stop.bat`。只对记录的回环端口发送带随机校验值的停止请求，不按进程名清理。 |
| 更新 | 先保存结果并停止服务，运行 `update.bat`。只在干净的 custom-api 分支执行，更新后重新启动。 |
| 恢复旧版 | 用 `git log --oneline` 找到稳定提交，在仓库外用 `git worktree add --detach ../FigureForge-review <SHA>` 建独立副本，检查后启动该副本。不要重置带工作内容的分支。 |

## 日常入口与接口

1. 在 [FigureForge](http://127.0.0.1:8000/forge/) 第 1 步右侧选择 OpenAI 官方。默认地址固定为 `https://api.openai.com/v1`，默认浏览器直连。仅在跨域受限时手动勾选本地代理。输入密钥后自动 GET /models，亦可点「刷新模型列表」。个人账户凭据只保存在当前页内存，不从旧标签页迁移。关闭或刷新后需重新输入。
2. 自定义 OpenAI-compatible 可使用带版本前缀的 HTTPS 或回环 HTTP 地址。默认 Chat Completions，可选 Responses，兼容端须允许浏览器跨域。修改地址会清空密钥。Infistar、NoneLinear 保留上游的服务、存储与任务策略。不要在这两项下输入个人官方密钥。
3. 可在原下拉框选择或手填模型 ID。官方 PDF 走 Responses，兼容端需支持原生 PDF 内容或使用手动粘贴正文。第 2 步使用本机图库、BM25、CLIP 和已有向量，首次搜索会加载本地模型。[完整图库](http://127.0.0.1:8000/) 也可离线浏览。检索输入不再提交作者的服务器。论文图像仅作参考，版权见下方图片政策。
4. 第 3 步按原版选择 SVG 或 AI 位图。直接模式至少 1 张参考图，两阶段至少 4 张。位图走 multipart images/edits；兼容服务需支持 image[]、指定像素尺寸及返回图像。官方位图请从账户可用的 GPT Image 2.5/2.6 Flare、Sunburst 中选择。原版会核验返回的宽高比和分辨率。第 4 步可上传位图或使用生成结果，整图识别返回图元后，可导出 SVG、PPTX、draw.io、VSDX。
5. 云端模型操作会发送相应内容和图像并可能计费。上传 PDF 在按意图提取模式会触发解析。两阶段包含参考图分析，SVG 可能进行额外修正，位图生成后会自动请求一次整图识别。请先确认模型、额度与数据使用权限。版本图及重建档案可能留存在浏览器本地存储中。个人直连没有作者后台的断线找回保证。超时先核查用量，避免重复提交。
6. 旧的独立工作台仅保留为可选兼容入口 `/custom/`，启动器默认打开 `/forge/`。个人接口的请求转换与本地检索由 custom/providers 提供。custom/local-server/forge.mjs 在服务端组合本地页面，启动时检查上游锚点。若上游结构改变，请先复核适配层和验收测试，不要重写保护清单。

## 第 4 步的可选多轮修复

日常双击桌面「FigureForge 科研绘图」，默认仍是「单次整图识别」。不需要新快捷方式或额外安装。每次打开新页面都要单独填写个人 API Key。旧标签页如果还没有「位图重建方式」选项，请先下载未保存的结果，再从快捷方式打开新页面。

- 已有位图时，在第 4 步「编辑并导出」中选择「高精度 · 多轮修复」，确认模型、轮数和请求上限，再点「重建为可编辑内容」。可使用第 3 步的位图或自己上传的 PNG、JPEG、WebP。若想直接从生图开始用高精度，在第 3 步生成位图前先去第 4 步设置。
- 只影响下一次位图重建，运行结束、取消或中断后自动切回单次。改变选项本身不会发起请求。已有结果不因切换选项而重算。SVG 直接生成及导出流程不受影响。
- 高精度先清点原图元素，做全局与分区识别，对比渲染图后只修复已定位的问题。出现退化时拒绝候选或回退。通过复核、没有可用改善或到上限时停止。原作者切换到单次之前的版本每次最多修复一轮，本地扩展允许最多 1、2 或 3 轮，预设 2 轮。
- 每轮可处理多个区。请求上限按本次第 4 步的视觉请求计算，可选 12、24、48 或 80 次，预设 48 次。分区与复核都可能收费，轮数不等于调用次数，上限也不是金额上限。此前的参考分析、生图费用单独计算。停止不能撤回已提交的请求。建议先从小图、1 轮试用。
- 取消、达到请求上限或 API 失败时，优先保留同一位图的上次结果，否则尝试保留最近的完整草稿。尚无可用草稿时不会把局部骨架当作成功结果。浏览器对照和 PPTX 结构检查不能替代 Office 实际渲染或科学内容审校，请重点核对小字、数值、箭头与公式。
- 有 Edge 和可解析的 Playwright 模块时，运行 `node custom/tests/precision-edge.cjs` 可在隔离浏览器用模拟接口复测，不需真实密钥或计费。输出位于 `.local/precision-acceptance/`。

## 上游维护

[同步工作流](https://github.com/tianjunyuan/topconf-paper-figure-gallery/actions/workflows/00-figureforge-sync.yml) 在默认分支 custom-api 每天 02:23 UTC 运行，可选 Run workflow 手动触发。只向 upstream-main 做快进推送。CI 以只读权限测试临时合并提交，再由独立发布作业核对树对象，按上游 SHA 去重建 PR。请用普通合并保留上游祖先关系。

冲突、历史分叉、关键脚本、工作流、服务、绘图入口或模型执行文件变化以及超过 80 个文件或 3000 行的改动会暂停，查看失败步骤再人工审阅。若上游含工作流变更，GitHub 可能拒绝默认令牌推送。此时在已授权的本机执行 `git fetch upstream main`、`git fetch origin upstream-main`、`git merge-base --is-ancestor origin/upstream-main upstream/main`，仅在祖先检查成功后运行 `git push origin upstream/main:refs/heads/upstream-main`。如历史分叉请停止。手动审阅在独立分支合并，执行 `node custom/check.mjs`、`python scripts/validate_gallery.py` 后向 custom-api 提 PR。保持工作流和锁清单原样，重新审查受保护的变动。

当前仓库没有启用自动合并或保护规则。只有仓库允许、目标分支受保护且 PR 仍待满足规则时，工作流才尝试排队自动合并。其他情况人工审阅。update.bat 仅快进已经进入个人远端 custom-api 且通过本地独立工作树测试的版本。离线浏览不需要运行更新脚本。

可选本机验收需已有 Playwright 和 Edge。启动后执行 `node custom/tests/forge-edge.cjs`，旧版回归可另跑 `node custom/tests/edge.cjs`，模块需可由 Node 解析。该测试拦截云端请求，仅产生模拟文件，输出目录分别为 `.local/forge-acceptance/` 与 `.local/acceptance/`。请单独核对 [维护记录](PROJECT_LOG.md) 中的已验证范围。

本项目沿用 [上游](https://github.com/qwdwqfwq/topconf-paper-figure-gallery) 的 [MIT 代码许可](LICENSE)。论文图像版权归原作者及出版方，使用前阅读 [图片政策](docs/IMAGES_POLICY.md)。
