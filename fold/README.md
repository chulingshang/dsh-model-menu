# fold · DSH 0.3+ 模型菜单折叠

给 DSH 0.3 及以上的「模型」菜单加回分组折叠，并把菜单字号调大一点。DSH 0.3 原生只有分组 + 吸顶组标题，
没有折叠；旧方案（[`../desktop`](../desktop)）直接改安装包里的
`resources\app\dsh\...\lib\client.js`，而 0.3 把整个前端打进 `app.asar`（`resources\app` 已不存在，
运行中的 `app.asar` 还被进程锁住），那条路在 0.3 上不成立。这个插件从外部做同一件事：
**不动安装目录、不用退出 DSH**。

## 安装

```text
DSH → 插件 → 添加插件 → 选本目录
```

或者用 `plugin_manager` 的 `install_bundle`，`target` 填 `link:` + 本目录绝对路径，例如
`link:C:/path/to/dsh-model-menu/fold`。用 `link:` 装的话，改完 `client.js` 刷新页面（`Ctrl+R`）即生效。

## 它依赖的 DOM 契约

`dsh-client-ui-model-selection` 的菜单渲染（0.3.0-rc.1 实测）：

```html
<div data-model-menu>                     <!-- MenuSurface -->
  <div role="menu" class="…groups scrollable">
    <section role="group" data-menu-group>            <!-- MenuGroup，一家供应商一个 -->
      <span aria-hidden="true" data-menu-group-start></span>   <!-- 吸顶观察锚点 -->
      <div data-menu-group-heading>DeepSeek</div>              <!-- 组标题，文本=供应商名 -->
      <button role="menuitemradio">…</button>                  <!-- 模型行 -->
    </section>
  </div>
</div>
```

折叠实现：菜单**每次打开都以「正在使用的模型」为起点**——那个模型所在的供应商分组展开并滚到可见处，
其余分组一律折叠，不管上次开过哪些；供应商的先后顺序保持 DSH 原样，不做重排。同一次打开里还可以点开别的组，下次打开又回到当前模型。

展开/折叠本身靠一条 CSS：`<section>` 没有 `data-fold-open` 时，把该 section 里除
`[data-menu-group-start]` 和 `[data-menu-group-heading]` 以外的子元素 `display:none`；点标题加上
`data-fold-open` 即展开。属性挂在 `<section>` 上（React 不写这个属性），所以重渲染不会把状态冲掉。

- 组标题可点（`role="button"` + `aria-expanded`），带 ▾/▸ 三角。
- 当前模型靠 `button[role="menuitemradio"][aria-checked="true"]` 认出来；它所在的 `section` 打上 `data-fold-current`（标题不压暗），
  并用 `scrollIntoView({block:'nearest'})` 在必要时把它拉回可见范围——只是滚动，不动顺序。
  供应商列表那一屏没有这个标记，就保持全折叠。
- 状态按「这次打开」算，不落 `localStorage`：需求是每次打开都只看当前模型那一家。
- 菜单搜索框有输入时强制全展开（否则会把搜索结果藏起来）。
- 字号：组标题 11px/500 → 13px/600；模型名 13px → 14px；行高 34px → 38px；搜索框 12px → 13px。
  这些值都在 `client.js` 顶部的 `CSS` 数组里，想再大就改那里的数字。
- 没有用任何 hashed class 名（`_9r0rkG_*` / `NnxF4a_*` 会随构建变），只依赖
  `data-model-menu` / `data-menu-group` / `data-menu-group-heading` 这几个稳定 data 属性。

## 失效条件

官方若改掉上面这几个 data 属性，或把 MenuGroup 换成别的结构，折叠会静默失效（不会报错、
不影响菜单本身）。届时改 `client.js` 顶部的常量即可。

## 关掉

在插件管理里停用本 bundle，或删掉 profile `package.json` 里 `@local/dsh-model-menu-fold`
那条依赖与 `dsh.profile.bundles` 里的那一行。
