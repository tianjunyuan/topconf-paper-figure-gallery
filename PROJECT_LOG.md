# FigureForge 个人版维护记录

## 2026-12-18　可选的高精度多轮修复

- 38083ec、aa28d79。核对 77f0642 的父版本 8d885a2，确认作者旧版的识别、取证、定点修复与回滚实现仍在当前仓库。恢复旧版多阶段识别入口并在本地增加最多 3 轮复验修复。后续轮沿用上一轮的复验结果，避免重复盘点和重做整图。原始 forge 文件、导出算法和保护清单未改。仅本地启动器在返回网页时组合附加代码。
- 默认保留 direct-whole-image-v1。新选项一次有效，预设最多 2 轮及 48 次视觉请求。已发出的请求仍可能计费。上限耗尽、停止、接口异常时不再派发新请求。控制器锁定本次模型与连接，避免切换服务商导致串用。保留可用旧结果或最近完整草稿，未完成 Office 实际渲染验证时标记 needs-review。
- Edge 隔离浏览器合成三方块测试通过。默认单次路径 1 次请求。分别设计在第 1、2、3 轮补齐的场景，观察到 15、21、27 次模拟视觉请求。测试用例包含首轮通过后提前退出、限定一轮、拒绝无改善候选、手动停止、HTTP 429 和 12 次封顶。测试发现封顶时可能取消已分配的请求，已修复并重测。实际导出 SVG、PPTX、VSDX 和 draw.io，XML 均可解析，两种压缩包 CRC 正常。只验证流程和结构，未实测真实精度、成本或付费接口。
- node custom/check.mjs 43 项通过。原版四步 Edge 模拟回归通过。原作者锁检查仍有 8 项 modified 和 48 项 added，与原基线相同。已核对桌面快捷方式目标 start.bat、工作目录，并直接运行目标验证 /forge/ 返回 200。

## 2026-12-18　原网页接入个人 API

本节更新初次部署结论。默认入口改为 /forge/。线上与上游 e1fbe7c 的 HTML 控件 ID 集合一致，逐行差异仅为 boot() 初始化顺序。对照作者公开的 /api/retrieval/v1/catalog，figs 3449 条记录逐条相同。3449 张对应主图全部存在、非空且受 Git 跟踪，共 332163207 字节。BM25 文档数及 ID 顺序一致。未比对线上每张图片的二进制。仓库无跟踪的 PDF 全文，图片不适用代码 MIT 许可。

- a82141f 在原界面添加两个个人服务商，保留原两家。以本地运行时适配方式串接原版提示词、生成、修改、重建和导出。检索改用本机资源。未改上游 forge 目录、原图库及锁文件。服务端只接受固定官方代理路径。直接请求以标签页独立凭据执行，不送作者任务队列。原版 Step 4 当前为 direct-whole-image-v1 单次整图识别，早前关于默认多轮重建的描述有误。
- 20d0ead 增加原版 Edge 端到端测试与加载锚点检查。修复了 all 被当作实际分类的问题。原版拒绝同像素修改结果，测试改用不同像素的模拟修改图。node custom/check.mjs 40/40 通过，旧工作台回归也通过。原始冻结检查仍报告同样的 56 项历史差异。
- 原版 Edge 验收阻断外部网络。真实执行本地 CLIP、图库首批 60 张、四图上传、原页面交互与下载。12 个模拟请求覆盖模型目录、PDF、双阶段 SVG、双阶段位图、整图识别、改图保存及兼容接口。SVG、PPTX、draw.io、VSDX 均下载。未使用真实付费模型，不能据此评价实际生成质量、私有服务的所有协议或后台恢复能力。
- 旧标签页已显示官方模型目录连接成功，本轮未复制浏览器凭据。新标签页需单独输入，真实付费验收仍待用户授权。更新检查需覆盖本地动态适配的锚点、模型参数及原始 UI。原作者严格发布检查的历史限制见下方记录。

## 2026-12-18　初次部署与验收（历史版本）

**仓库**　[个人 Fork](https://github.com/tianjunyuan/topconf-paper-figure-gallery) 为公开仓库。origin 指向个人 Fork，upstream 指向 qwdwqfwq/topconf-paper-figure-gallery。首次上游 main 及 upstream-main 均为 `e1fbe7c0fe1ec8be4205710d48426c9864474aef`，该提交历史 482 个提交。GitHub 默认分支和日常分支为 custom-api。原 main 留存。

**依据**　审查 README、AGENTS、LICENSE、目录、图库数据、接口与目录模块、重建导出、services 和已有测试及工作流。历史 f9352983 的 initProviders 保留 oai，52f0bb05 移除官方入口。当前 imageJobRoute 和修改路径可能将请求交给作者任务服务。恢复旧选项不足以隔离官方密钥。原有保护规则要求保留 Step 3/4 实现及检查清单，因此新增工作台独立实现请求，直接复用原始检索和导出逻辑。未更改 forge、assets、images、scripts、services、LICENSE 或锁基线。服务端只为返回的 HTML 添加导航与提示。代码按 MIT 保留作者署名，图库另受原权利人许可约束。

| 提交 | 操作和决定 |
| --- | --- |
| 30d9d16 | 启动、停止、环境检查、受限静态服务器及官方回环代理。仅使用现有 Node、Git，无 npm 或 Python 依赖安装。 |
| 303f7a5 | 新增中英工作台、地址和密钥隔离、五类模型、两阶段分析、CLIP、图像编辑、SVG 重建和原生导出。 |
| e63b223 | Edge 模拟测试与代理测试。首次位图下载被 CSP 拦截，改为直接解码内存字节后通过。 |
| e9f7bec | GitHub Actions 镜像、独立测试和受控 PR。update.bat 对稳定版本作快进检查。 |
| ae9e977d00e35a25c8a99516fcc47c9382e200d0 | 官方跨域预检允许授权头，改为浏览器优先与手动代理。原版入口增加两条导航。预览模板内另有 body 标签，定位实际页面末端后重测。此为交付代码 SHA，文档提交另见 git log。 |

接口依据为 OpenAI 的 [文件输入](https://developers.openai.com/api/docs/guides/pdf-files/)、[视觉](https://developers.openai.com/api/docs/guides/images-vision/)、[模型目录](https://developers.openai.com/api/reference/resources/models/methods/list/)、[GPT-6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna)、[图像生成](https://developers.openai.com/api/reference/resources/images/methods/generate/) 与 [图像编辑](https://developers.openai.com/api/reference/resources/images/methods/edit/)。文档中的示例 ID 不保证任何账号具备访问权。

### 真实运行

- Windows，Git 2.56.1.windows.1，Node v26.12.1，Edge 159.0.4402.55。Git 原有代理连接失败，单次 GitHub 命令直连成功。没有修改全局代理、系统、驱动或 Conda。Fork 建立前核实 GitHub 登录归属并检查现有 Fork。未在源码、日志、工作流保存密钥。
- 初始 33 项选定回归全部通过。python scripts/validate_gallery.py 校验 3449 张，README 标示的 3452 与实际不同。Edge 初始 60 张卡片，阻断外网时完成 robot 搜索、会议筛选、灯箱预览。本地 CLIP 检索 robot learning 返回 12 张，可点选加入参考图。
- setup、start、stop、update 四个批处理均运行。双击入口指向 start.bat。回环 8000 被占时复用 8001，停止后独立监听仍在。正常启动后用 Edge 确认官方默认项、四个服务商、两种文本协议、五个模型栏、手动代理。停止后项目端口不可访问。更新实测为无新版。
- 官方 models 的 OPTIONS 预检 HTTP 200，允许 authorization。未带密钥的 curl 和 Node GET 均为 HTTP 401，仅证实网络层可达。未读取真实账号模型清单，未进行计费调用。
- node custom/check.mjs 合计 39 项通过、0 失败。包括上游选定回归、HTTP 本地实测和模拟契约，不能代表全部上游测试。代理实际监听回环并以模拟上游检查跨站、路径、SSE、multipart、超时。未做在线代理付费测试。

### 模拟验收与实际产物

- node custom/tests/edge.cjs 发出 9 个被本地拦截的请求，覆盖列表、兼容 Chat、PDF、两阶段多图、SVG、生成、编辑和单次重建。上传使用占位 PDF 和合成小图，验证请求格式与响应处理，不评估论文理解、视觉质量或重建精度。
- Edge 下载的模拟 SVG 与 draw.io XML 根为 svg、mxfile。PPTX 38 个归档条目和 VSDX 11 个条目 CRC 通过，分别解析 21、7 个 XML 文件并找到模拟文字。未做 Office/Visio 客户端视觉一致性测试。文件和截图仅存在本机 .local/acceptance。
- 临时 Git 库覆盖新增提交、预期快进、拒绝分叉和冲突、重大变更暂停、双亲合并与发布树不一致时拒绝，稳定引用保持不变。未人为向上游或 Fork 注入假更新。

### 自动同步与已知问题

1. GitHub 仓库权限初查显示 enabled，但 Fork 页面实际禁止运行。已通过 Edge 启用。个人仓库管理员权限已核对。仅对本 Fork 按授权开启创建及批准 PR 的组合权限，默认令牌仍只读。工作流不批准 PR，发布作业仅在需要时获写权限。作者定时同步腾讯的工作流在此 Fork 已停用，原始文件保留。
2. 定时任务每天 UTC 02:23。手动触发 [首次检查](https://github.com/tianjunyuan/topconf-paper-figure-gallery/actions/runs/50210350363) 和 [代码验收](https://github.com/tianjunyuan/topconf-paper-figure-gallery/actions/runs/50211010295) 均成功。没有上游增量，publish 按条件跳过。尚未自然触发定时运行或真实增量 PR。custom-api 未受保护，allow_auto_merge=false，不擅自自动合并。重大代码变更和工作流文件修改需人工审阅，详见 README_CN.md。
3. 初始和交付版运行 node scripts/check-forge-workflow-lock.mjs 均失败，8 项 modified、48 项 added。另一个[作者发布工作流](https://github.com/tianjunyuan/topconf-paper-figure-gallery/actions/runs/50210862160)在 scripts/check-nonelinear-source-release.mjs 第 42 行要求直接父提交为 a94a3ce987617e6c187d93da9d6725d45096820a，Fork 新提交无法满足，保留失败记录。未重录清单或跳过原检查。
4. 本地工作台使用单次 SVG 重建，原版多轮修复、专属任务队列和恢复仍限原入口。作者线上语义检索、参考分析、Infistar 图片中继、NoneLinear 中继、修改与接收任务、统计服务的代码见 services/README.md。未在本机部署作者云端基础设施，也未实测第三方账号、计费或恢复链路。后续更新检查导出代码提取锚点及模型能力列表。
