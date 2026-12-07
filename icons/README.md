# 模型菜单图标 · Model menu icons

此本地插件为 DeepSeek Harness 聊天框的模型按钮、菜单内的当前模型以及展开后的模型行显示品牌图标。图标优先按模型 ID、再按显示名识别，最后尝试使用能明确识别的提供商 ID；未知模型显示通用星形图标。中转渠道名不优先于模型品牌。图标本地随包提供，无联网请求。

模型名称与目录徽标继续显示，选择、搜索、分组、思考强度、快捷键和侧栏图标不由此插件管理。窗口很窄且 DSH 隐藏模型按钮的文字时，仍显示原生紧凑图标；展开后的模型行仍可显示品牌图标。

兼容基线：DSH 0.2.2-rc.5。停用「模型菜单图标」即可恢复默认模型标签，无需替换任何 DSH 核心文件。此插件使用单一模型标签插槽，不宜与其他专门替换模型标签的插件同时启用。

品牌图形来自 [ZG2017/dsh-plugin-model-icons](https://github.com/ZG2017/dsh-plugin-model-icons/tree/edae62af495feb14b7cdd417b39650669fc8beeb) 与 [Lobe Icons](https://github.com/lobehub/lobe-icons)；许可证随包分发。商标属于各自权利人。
