"use strict";
/**
 * Ponytail 常驻注入插件。
 *
 * 机制：after_compose_system_prompt 阶段把 resources/SKILL.md 拼进 systemPrompt。
 * 宿主是「整体替换」语义，所以必须返回完整字符串；空串等于不提供。
 * 用定界标记保证幂等：组装前先挖掉旧区段，再重新追加，避免滚雪球。
 */

const MARKER_START = "<<<PONYTAIL_START>>>";
const MARKER_END = "<<<PONYTAIL_END>>>";
const PACKAGE_ID = "com.polear234.operit_ponytail";
const LEVEL_ENV_KEY = "PONYTAIL_LEVEL";
const LEVELS = ["lite", "full", "ultra", "off"];

let skillText = null;

function getLevel() {
  const raw = typeof getEnv === "function" ? getEnv(LEVEL_ENV_KEY) : undefined;
  const v = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  return LEVELS.indexOf(v) !== -1 ? v : "full";
}

async function loadSkillText() {
  if (skillText !== null) return skillText;
  const path = await ToolPkg.readResource("skill_md");
  const res = await Tools.Files.read(path);
  skillText = typeof res.content === "string" ? res.content : "";
  return skillText;
}

function stripExisting(text) {
  const s = text.indexOf(MARKER_START);
  if (s === -1) return text;
  const e = text.indexOf(MARKER_END, s);
  if (e === -1) return text.slice(0, s);
  return (text.slice(0, s) + text.slice(e + MARKER_END.length)).replace(/\s+$/, "");
}

async function onSystemPromptCompose(event) {
  try {
    const stage = (event && (event.eventName || event.event)) || "";
    if (stage !== "after_compose_system_prompt") return null;
    const level = getLevel();
    if (level === "off") return null;
    const body = await loadSkillText();
    if (!body) return null;
    const payload = (event && event.eventPayload) || {};
    const hostPrompt = typeof payload.systemPrompt === "string" ? payload.systemPrompt : "";
    const base = stripExisting(hostPrompt);
    const block =
      MARKER_START +
      "\n" +
      body +
      "\n\nCurrent level: " +
      level +
      "（由 /ponytail lite|full|ultra 切换，/ponytail off 关闭；常驻由插件控制，无需等用户说 stop）\n" +
      MARKER_END;
    return { systemPrompt: base ? base + "\n\n" + block : block };
  } catch (error) {
    console.error("[ponytail] system prompt hook failed", error);
    return null;
  }
}

async function onPonytailCommand(event) {
  try {
    const payload = (event && event.eventPayload) || {};
    const args = Array.isArray(payload.args) ? payload.args : [];
    const arg = typeof args[0] === "string" ? args[0].trim().toLowerCase() : "";
    if (!arg) {
      return { stdout: "ponytail level: " + getLevel() + "（可选 lite|full|ultra|off）" };
    }
    if (LEVELS.indexOf(arg) !== -1) {
      await Tools.SoftwareSettings.writeEnvironmentVariable(PACKAGE_ID, LEVEL_ENV_KEY, arg);
      return { stdout: "ponytail level -> " + arg };
    }
    return { stderr: "unknown level: " + arg + "（可选 lite|full|ultra|off）" };
  } catch (error) {
    return { stderr: "ponytail command failed: " + (error && error.message ? error.message : String(error)) };
  }
}

function registerToolPkg() {
  ToolPkg.registerSystemPromptComposeHook({ id: "ponytail_inject", function: onSystemPromptCompose });
  ToolPkg.registerCoreCommand({
    id: "ponytail_level",
    name: "ponytail",
    title: { zh: "Ponytail 档位", en: "Ponytail level" },
    description: { zh: "切换 Ponytail 注入档位或关闭", en: "Switch Ponytail level or turn it off" },
    usage: "/ponytail [lite|full|ultra|off]",
    args: [{ name: "level", required: false, options: LEVELS.slice() }],
    function: onPonytailCommand,
  });
  return true;
}

exports.registerToolPkg = registerToolPkg;
exports.onSystemPromptCompose = onSystemPromptCompose;
exports.onPonytailCommand = onPonytailCommand;
