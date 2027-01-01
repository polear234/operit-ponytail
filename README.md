<h1 align="center">operit-ponytail</h1>

<p align="center">
  <strong>把 Ponytail 的懒人资深开发者模式带进 Operit：少写没必要的代码，但把该做的完整做完。</strong>
</p>

<p align="center">
  <a href="https://github.com/polear234/operit-ponytail/releases/latest">从 Releases 下载最新版 toolpkg</a>
</p>

---

## 这是什么？

`operit-ponytail` 是一个面向 Android 版 [Operit](https://github.com/AAswordman/Operit) 的工具包插件。它把 [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail) 的 Ponytail 规则写进系统提示词，让模型在编码时先找最小、最直接的可行解法，而不是堆抽象、样板代码和用不上的扩展。

规则由插件常驻注入，不依赖每轮重新调用 skill。你可以用 `/ponytail` 切换 `lite`、`full`、`ultra` 三档强度，或用 `/ponytail off` 关闭注入。

## 特性

- **常驻系统提示词注入** — 在 `after_compose_system_prompt` 阶段把随包附带的 Ponytail 规则拼入 Operit 的系统提示词。
- **幂等拼接** — 注入内容带有起止标记；每次组装前先移除旧区段，再追加当前内容，不会一轮轮重复堆叠。
- **运行时切档** — `/ponytail lite`、`/ponytail full`、`/ponytail ultra` 立即切换档位，`/ponytail` 无参数时只报告当前档位。
- **可关闭** — `/ponytail off` 把档位设为 `off`，钩子返回 `null`，不再注入 Ponytail 规则。
- **未配置时回退 `full`** — 没有设置 `PONYTAIL_LEVEL`，或值不是合法档位时，默认使用完整的 Ponytail 规则。
- **零外部依赖** — 入口只有 `main.js`，使用 Operit 注入的 `ToolPkg`、`Tools` 与 `getEnv`；不引入 npm 包，不注册额外工具。
- **宿主错误隔离** — 提示词钩子与命令处理器各自捕获异常：钩子记录日志后返回 `null`，命令通过 `stderr` 返回错误信息。

## 档位

| 命令 | 行为 |
|---|---|
| `/ponytail` | 报告当前档位，不修改配置 |
| `/ponytail lite` | 只做要求的事，并指出更小的可选项供你决定 |
| `/ponytail full` | 默认档：最小的完整改动、必要的检查，以及一行跳过项或风险说明 |
| `/ponytail ultra` | 在 `full` 基础上先质疑需求本身，不值得做的部分先提出异议 |
| `/ponytail off` | 关闭 Ponytail 注入 |

档位保存在 Operit 的软件环境变量 `PONYTAIL_LEVEL` 中。可选值为 `lite`、`full`、`ultra`、`off`；`/ponytail` 命令按 Operit2 ToolPkg API 2.0.1 的包作用域签名 `writeEnvironmentVariable(PACKAGE_ID, "PONYTAIL_LEVEL", value)` 写入变量，插件的提示词钩子每轮通过 `getEnv("PONYTAIL_LEVEL")` 读取它。

## 安装

插件面向 Android，`manifest.json` 声明 `supported_platforms: ["android"]`，工具包 ID 为 `com.polear234.operit_ponytail`，版本 `0.1.3`。

1. 打开 [Releases](https://github.com/polear234/operit-ponytail/releases/latest)，下载 `operit-ponytail-0.1.3.toolpkg`。
2. 在 Operit 中导入并启用这个工具包。
3. 新建或继续一个会话，插件会在系统提示词组装时注入 Ponytail 规则。

工具包内已经包含打包好的 `main.js` 与随包资源，不需要安装 Node.js 依赖。

## 工作方式

```text
Operit 组装系统提示词
        │
        ▼
after_compose_system_prompt
        │
        ├─ 读取 PONYTAIL_LEVEL → lite / full / ultra / off（默认 full）
        ├─ 读取 resources/SKILL.md
        ├─ 移除旧的 <<<PONYTAIL_START>>> … <<<PONYTAIL_END>>> 区段
        └─ 追加 Ponytail 规则与 Current level
        │
        ▼
{ systemPrompt: 完整提示词 }
```

`main.js` 在注册阶段做两件事：

- 用 `ToolPkg.registerSystemPromptComposeHook` 注册 `ponytail_inject`，接管 `after_compose_system_prompt` 事件。
- 用 `ToolPkg.registerCoreCommand` 注册核心命令 `ponytail`，参数选项为 `lite`、`full`、`ultra`、`off`。

规则正文位于 `resources/SKILL.md`。首次需要注入时通过 `ToolPkg.readResource("skill_md")` 定位，再经 `Tools.Files.read` 读取；读取成功后在当前进程内缓存，避免每轮重复读文件。

## 仓库结构

```text
operit-ponytail/
├── manifest.json              # 工具包元数据、入口与资源声明
├── main.js                    # 提示词钩子、/ponytail 命令与注册入口
├── resources/
│   └── SKILL.md               # 注入的 Ponytail 规则正文
├── LICENSE                    # 随包分发的上游 Ponytail 规则所附的 MIT 许可证
├── tests/
│   └── behavior.test.cjs      # 宿主桩行为回归
└── README.md
```

可安装的 `operit-ponytail-0.1.3.toolpkg` 作为 GitHub Release 附件发布，不提交进源码分支。它是 ZIP 格式，包含 `manifest.json`、`main.js`、`resources/SKILL.md`，以及一份包内 `README.md`；三个运行文件与仓库源码一致。

## 开发

没有构建步骤，也没有第三方依赖。修改 `main.js` 或 `resources/SKILL.md` 后做语法检查与宿主桩回归：

```bash
node --check main.js
node tests/behavior.test.cjs
```

然后把 `manifest.json`、`main.js`、`resources/SKILL.md` 按同样的相对路径重新打包成 `operit-ponytail-<版本号>.toolpkg`，并作为对应 GitHub Release 的附件发布。如果改动了对外行为或命令，请同步更新 `manifest.json` 的版本号与描述。

## 来源与致谢

Ponytail 规则、档位设计及 `resources/SKILL.md` 的正文来自 [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail)。本仓库提供的是面向 Operit 的常驻注入适配与 `/ponytail` 命令封装。

## License

随插件分发的上游 Ponytail 规则按 [MIT License](LICENSE) 授权，版权归 DietrichGebert 所有；许可证原文保留在仓库根目录。Operit 适配层代码由仓库作者提供，未另行声明独立许可证。

---

<p align="center">
  Built by <a href="https://github.com/polear234">@polear234</a><br />
  Ponytail rules by <a href="https://github.com/DietrichGebert">@DietrichGebert</a>
</p>
