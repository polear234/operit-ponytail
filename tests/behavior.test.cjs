"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const repo = path.join(__dirname, "..");
const manifest = JSON.parse(fs.readFileSync(path.join(repo, "manifest.json"), "utf8"));
assert.equal(manifest.toolpkg_id, "com.polear234.operit_ponytail");
assert.equal(manifest.main, "main.js");

const env = {};
const hooks = {};
const commands = {};
const context = {
  exports: {},
  console,
  getEnv: (key) => env[key],
  ToolPkg: {
    readResource: async (key) => {
      assert.equal(key, "skill_md");
      return path.join(repo, "resources/SKILL.md");
    },
    registerSystemPromptComposeHook: (hook) => {
      hooks[hook.id] = hook.function;
    },
    registerCoreCommand: (command) => {
      commands[command.name] = command;
    },
  },
  Tools: {
    Files: {
      read: async (file) => ({ content: fs.readFileSync(file, "utf8") }),
    },
    SoftwareSettings: {
      writeEnvironmentVariable: async (packageName, key, value) => {
        assert.equal(packageName, manifest.toolpkg_id);
        assert.equal(key, "PONYTAIL_LEVEL");
        env[key] = value;
      },
    },
  },
};

vm.runInNewContext(fs.readFileSync(path.join(repo, "main.js"), "utf8"), context, {
  filename: "main.js",
});
context.exports.registerToolPkg();

assert.equal(typeof hooks.ponytail_inject, "function");
assert.equal(commands.ponytail.name, "ponytail");
assert.deepEqual(Array.from(commands.ponytail.args[0].options), [
  "lite",
  "full",
  "ultra",
  "off",
]);

const compose = (systemPrompt = "HOST") =>
  hooks.ponytail_inject({
    eventName: "after_compose_system_prompt",
    eventPayload: { systemPrompt },
  });
const run = (args) => commands.ponytail.function({ eventPayload: { args } });

(async () => {
  let result = await compose();
  assert.ok(result.systemPrompt.startsWith("HOST\n\n<<<PONYTAIL_START>>>"));
  assert.match(result.systemPrompt, /Current level: full/);
  assert.match(result.systemPrompt, /# Ponytail/);

  result = await compose(result.systemPrompt);
  assert.equal(result.systemPrompt.match(/<<<PONYTAIL_START>>>/g).length, 1);

  for (const level of ["lite", "full", "ultra"]) {
    assert.equal((await run([level])).stdout, `ponytail level -> ${level}`);
    assert.match((await compose()).systemPrompt, new RegExp(`Current level: ${level}`));
  }

  assert.equal((await run(["off"])).stdout, "ponytail level -> off");
  assert.equal(env.PONYTAIL_LEVEL, "off");
  assert.equal(await compose(), null);
  assert.match((await run([])).stdout, /ponytail level: off/);

  assert.match((await run(["bogus"])).stderr, /unknown level: bogus/);
  env.PONYTAIL_LEVEL = "bogus";
  assert.match((await compose()).systemPrompt, /Current level: full/);
  assert.equal(await hooks.ponytail_inject({ eventName: "other", eventPayload: {} }), null);

  console.log("behavior checks passed: inject, idempotence, lite/full/ultra/off, fallback");
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
