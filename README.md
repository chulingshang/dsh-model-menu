# DSH 模型菜单 · DSH Model Menu

给 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 聊天框的模型菜单加上两项功能：**按提供商分组折叠**，以及**模型品牌图标**。这是独立的社区项目，不包含侧栏图标插件，也不改 DSH 的设置页。

## 按你的 DSH 版本选安装方式

| 你的 DSH | 折叠 | 图标 |
| --- | --- | --- |
| `0.3.x` 及以上 | [`fold/`](./fold) 普通插件（**推荐**，不再改安装包） | [`icons/`](./icons) 插件 |
| `0.2.2-rc.5` | [`desktop/apply.py`](./desktop) 补丁（版本 + SHA-256 锁定） | [`icons/`](./icons) 插件 |

DSH 0.3 自带了「按提供商分组 + 组标题吸顶」，但**分组不可折叠**；同时它把客户端打包进了 `resources/app.asar`，磁盘上不再有可修补的 `resources\app\...\client.js`，而且运行中的 `app.asar` 被进程锁住（写入和改名都会失败）。所以 0.2 那套补丁在 0.3 上彻底失效 —— 折叠改由 `fold/` 这个标准 bundle 从外部实现，**不需要退出 DSH，也不动安装包**。

## 为什么会有这个项目

起因很朴素：到处领「赛博鸡蛋」。各家免费额度、试用活动、中转站、本地部署轮着来，注册一个客户端就多一组模型——官方的、中转的、免费的、跑在自己机器上的，全都接进同一个 DSH。

结果就是模型菜单里堆了几十个提供商、上百个模型，**选模型变成翻菜单**：不知道哪个是自己常用的，不知道两个同名模型到底走的哪一家，想切回上次那个要滚很久，还容易点错。问题不在于模型多，而在于所有模型被平铺在同一个长列表里，提供商这条最有用的线索反而被淹没了。

所以做了两件很小的事：

- **按提供商分组折叠**——先看有哪几家，点开哪一家才展开那家的模型。
- **品牌图标**——按钮上和每一行前面显示对应厂牌图标，一眼看出这是 DeepSeek、Claude、GLM 还是 Qwen，不用逐字读名字。

搜索、键盘操作、模型路由、思考强度全部保留原样，改的只是「你怎么看这个列表」。

## 下载哪个文件？

| 需求 | 在 [Releases](https://github.com/chulingshang/dsh-model-menu/releases/latest) 下载 | 安装范围 |
| --- | --- | --- |
| 只要模型图标 | `local-dsh-composer-model-icons-1.0.0.tgz` | 标准 DSH bundle，通过插件管理安装、停用；不替换核心文件 |
| 0.3+ 上要折叠 | 仓库 [`fold/`](./fold) 目录（无构建步骤，直接装目录） | 标准 DSH bundle，通过插件管理安装、停用；不替换核心文件 |
| 0.2.2 上要分组 | `dsh-model-menu-windows-dsh-0.2.2-rc.5.zip` | 版本锁定的桌面补丁，**仅**用于匹配指纹的 Windows DSH `0.2.2-rc.5` |
| 看代码、审查差异或自行构建 | 仓库源码或 GitHub 自动生成的 `Source code` | 不是桌面安装包 |

### 只安装图标

在 **DSH → 插件 → 添加插件** 中安装下载的 `.tgz`（或使用 `plugin_manager` 的 `install_bundle`，`target` 填 `.tgz` 的绝对路径）。如果当前界面没有 tarball 入口，解包后选含有 `package.json` 的目录。若已装过同名的本地链接版，无需重复安装。停用「模型菜单图标」即可恢复原生文字样式。

支持 12 个品牌（包括 MiniMax、DeepSeek、Claude、GLM、Gemini、GPT、Kimi），未知模型显示通用图标。极窄窗口保留 DSH 原生紧凑按钮，展开菜单后仍显示品牌图标。图标通过 `conversation.input.model.label` 插槽渲染，可能和其他占用同一标签插槽的插件互斥。

### 在 DSH 0.3+ 上恢复折叠（`fold` 插件）

1. 把本仓库的 `fold/` 目录放到本机任意位置（或直接 `git clone` 本仓库）。
2. 安装这个 bundle：**DSH → 插件 → 添加插件**，选 `fold/` 目录；或用 `plugin_manager` 的 `install_bundle`，`target` 填 `link:` + `fold/` 的绝对路径（例如 `link:C:/path/to/dsh-model-menu/fold`）。用 `link:` 装的好处是改完 `fold/client.js` 刷新页面就生效，不必重装。
3. 刷新页面（`Ctrl+R`）。打开模型菜单：每个供应商标题右边有一个三角，点标题即折叠/展开。

行为：

- **每次打开都以当前模型为起点**：正在使用的模型所在的供应商分组展开并滚到可见处，其余分组一律折叠（不记住上次开过哪些）；供应商顺序保持原样，不重排。同一次打开里可以再点开别的组，下次打开又回到当前模型。
- 菜单搜索框里有输入时强制全展开，否则会把搜索结果藏起来。
- 顺手放大了菜单字号：组标题 11px/500 → 13px/600，模型名 13px → 14px，行高 34px → 38px，搜索框 12px → 13px。这些数字都在 `fold/client.js` 顶部的 `CSS` 数组里，想再大直接改。

原理与失效条件：0.3 的菜单渲染成 `<div data-model-menu>` 下的 `<section role="group" data-menu-group>`，每组一个 `<div data-menu-group-heading>` 标题加若干模型行。插件只依赖这三个稳定的 `data-*` 属性（不碰会随构建变化的 hashed class 名），给 `<section>` 打 `data-fold-open` 并用一条 CSS 控制显隐。官方若改掉这几个属性，折叠会静默失效、但不会影响菜单本身，届时改 `fold/client.js` 顶部的常量即可。

### 在 DSH 0.2.2-rc.5 上安装分组和图标

分组标题可单独展开或折叠，同一时间只展开一个分组：点哪一组，列表就落到哪一组的模型上并高亮其首行，不会回落到你原本正在使用的那组。打开菜单时，默认展开当前模型所在组。搜索覆盖折叠组，保留键盘操作、模型路由和思考强度。

> **本节仅适用于 DSH `0.2.2-rc.5`。** 若 `python desktop/apply.py status` 提示补丁不适用（0.3 及以上都会这样），说明当前 DSH 已把客户端打进 `app.asar`；此时脚本不会修改任何文件，请改用上面的 `fold/` 插件。

这一版的 DSH 标签插槽不能控制外层分组，因此**分组不是普通插件**。补丁从官方源码构建，只替换一个浏览器运行文件。安装脚本会验证版本和文件 SHA-256，遇到不匹配的版本或未知修改就停止；不覆盖其他版本，也不自动重启 DSH。

1. 核对 Release 附带的 `SHA256SUMS.txt`，下载并解压 Windows ZIP。准备 Python 3.10 或更新版本。
2. 完全退出 DSH，在解压目录打开 PowerShell，先检查，再安装：

   ```powershell
   python desktop/apply.py status
   python desktop/apply.py install
   ```

3. 重开 DSH，按上面的「只安装图标」步骤安装 ZIP 中的 `.tgz`。
4. 回滚分组：完全退出 DSH，执行 `python desktop/apply.py rollback` 后重新打开；图标可单独停用。

非默认安装目录用 `--package-dir` 指向 `@deepseek-ai/dsh-client-ui-model-selection` 的包目录。DSH 升级可能覆盖分组补丁；不应把旧补丁强行用于新版本。补丁不需要也不读取你的模型 API 密钥或 DSH profile。

## 源码与验证

- [fold](./fold)：DSH 0.3+ 的折叠插件（标准 bundle，无构建步骤）。
- [grouping](./grouping)：0.2.2 版本锁定的分组源码差异与构建说明。
- [desktop](./desktop)：0.2.2 的检查、安装、回滚脚本和隔离测试；0.3+ 会直接拒绝并说明原因。
- [icons](./icons)：可单独安装的标准 DSH 插件；[icon-source](./icon-source) 是品牌素材和生成脚本。
- [qa](./qa)：分组、搜索、键盘、模型切换、思考强度和图标的集成测试。验证覆盖 DOM 行为和文件回滚，不等同于真实桌面的视觉验收。

## 许可

项目代码使用 [MIT](./LICENSE)。分组源码和产物保留 DeepSeek MIT 许可；品牌素材归属与许可见[第三方声明](./icons/THIRD-PARTY-NOTICES.txt)。品牌商标属于各自权利人。

---

**English:** This community project adds collapsible provider groups and local brand icons to the DSH composer. It exists because collecting free credits from one provider after another leaves the model menu as one long flat list — dozens of providers, hundreds of models, no visible clue which is which. Grouping puts providers first and expands only the one you want; brand icons make each row readable at a glance. Search, keyboard control, routing and reasoning effort are untouched.

Pick by DSH version. On **0.3 and later**, install the [`fold/`](./fold) bundle through the plugin manager (`target` may be `link:<abs path to fold>`); each open starts on the model in use (its provider group is expanded and scrolled into view, every other group folds regardless of the previous visit, and the provider order is left untouched), and a typed search query expands everything. DSH 0.3 ships provider grouping with sticky group headers but **no collapsing**, and it packs the client into `resources/app.asar` — the file the 0.2 patch replaced no longer exists on disk, and the archive is locked while DSH runs. That is why folding moved to a standard bundle that touches nothing inside the install directory. Install the `.tgz` for icons only, and disable the icons separately in Plugins.

On the exact DSH `0.2.2-rc.5` build you can still use the Windows ZIP: close DSH, run `python desktop/apply.py status`, then `python desktop/apply.py install`, reopen DSH, and install the included `.tgz`. To undo grouping, close DSH and run `python desktop/apply.py rollback`. The desktop patch is version- and hash-locked and refuses to write on 0.3+. GitHub's automatic source archives are not installers.
