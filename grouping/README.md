# DSH 0.2.2-rc.5 模型选择器：供应商分组折叠

这是非官方的源码差异和最小构建工具。补丁仅修改模型选择器的 `ModelSelect.tsx` 和 `ModelSelect.module.css`，使供应商分组可折叠：同一时间只展开一个分组，点哪个分组就把哪个分组的模型滚入视野并高亮其首行；打开时展开当前模型所属组，搜索时跨组显示匹配项。不包含 DSH 安装程序、用户配置、依赖目录或编译产物。

## 从干净目录构建

需要 Node.js **26.13.1**、npm **11.20.0**、Git，以及对 `raw.githubusercontent.com` 和 `registry.npmjs.org` 的 HTTPS 访问。实测环境为 Windows x64，Git 2.53.0.windows.1；其他平台未验证。请将以下命令中的目录替换为你自己的源码目录路径：

```sh
cd dsh-model-menu/grouping
node build.mjs
```

脚本从官方 [dsh-v0.2.2-rc.5](https://github.com/deepseek-ai/DeepSeek-Harness/tree/dsh-v0.2.2-rc.5) 对应提交 `9c2670d3bce5275e0d1610272958121af87787bb` 获取最小源码集，逐文件核验 SHA-256，再用锁文件执行 `npm ci --ignore-scripts`。应用补丁后，通过 TypeScript 仅转译所需入口，并用上游 tsdown 构建浏览器 bundle。本流程不是完整 DSH 构建，也不包含独立的类型检查和运行时测试。

运行成功后，脚本返回 `0` 并打印 `Verified SHA-256` 和生成文件的绝对路径。文件位于本次运行的 `.build/run-*/packages/client/ui-model-selection/lib/client.js`，预期为 **65,889 字节**，SHA-256 为：

```text
d7e92bbf615e49ecae2e76fdcee83930192d63dd10574e136f478c1aedbc0227
```

上游 CSS Modules 的 `[hash]` 受 CSS 文件绝对路径影响。脚本仅在隔离工作区将 `ModelSelect.module.css` 的类名前缀固定为已验证产物中的 `G8ia1G`，避免依赖原机器路径。`client.js.map` 也会生成；在本次 Windows x64 验证中，它与参考构建器的 source map 同样字节一致，但脚本仅将 `client.js` 的 SHA-256 作为验收条件。

脚本不安装或替换任何 DSH 文件，不读取 DSH 用户配置。失败时以非零状态退出，构建目录保留供检查；结束后可自行删除 `.build/`。发布时只纳入 `README.md`、`LICENSE`、`THIRD-PARTY-NOTICES.txt`、`.gitignore`、`grouped-models.patch`、`build.mjs`、`package.json`、`package-lock.json`；不要打包 `.build/`。若另行分发生成的 bundle，请保留 `LICENSE` 与 `THIRD-PARTY-NOTICES.txt`。
