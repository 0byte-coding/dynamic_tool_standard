# oc_dynamic_tools — Vision & Build Plan

## The Problem

Modern AI harness systems suffer from tool bloat. Every tool registered in a session consumes tokens in the system prompt and tool definition block — even tools that will never be used in that session. This problem compounds as the ecosystem grows:

- More plugins → more tools → more wasted tokens per turn
- Context window pollution degrades model reasoning quality
- No way to change available tools or system prompt mid-session without breaking the prompt cache
- Short skill description snippets injected into the system prompt are also immutable once the session starts, making a static "skill registry" in the prompt useless for dynamic discovery

The standard approach of "just add another tool" is fundamentally broken at scale.

## The Vision

Replace the entire tool surface with exactly **two native tools**:

- **`list_tools`** — returns the current registry of available tools with their descriptions, grouped by category/plugin. The model calls this when it needs to discover what capabilities exist.
- **`call_tool`** — executes any registered tool by name with a given argument payload. The model calls this after discovering a tool via `list_tools`.

This means:
- The LLM always starts with a minimal, cache-stable context (2 tool definitions instead of 20+)
- Tool discovery is lazy and on-demand — only the tools actually needed in a session get described
- The system prompt never needs to change between sessions, preserving cache
- Skill descriptions are no longer injected statically into the system prompt — the model discovers them by calling `list_tools`
- Every other tool (builtin file ops, search, shell, plugin-contributed tools, skill tools) lives **behind** `call_tool` as a registered entry in the dynamic registry

### What Gets Routed Through the Registry

The dynamic registry wraps:
- All current opencode builtin tools (`read`, `edit`, `write`, `bash`, `glob`, `grep`, `web_fetch`, `web_search`, `todo_write`, `apply_patch`, etc.)
- All plugin-contributed tools from any loaded plugin (e.g. `oc_git_review_plugin`, `oc_desktop_control_plugin`, etc.)
- Skill-derived tools / capabilities (replaces the static skill guidance block)
- Any future tools without requiring system prompt or tool definition changes

### What the Model Sees

At session start the model sees exactly this in its tool list:

```
list_tools()         → discover available capabilities
call_tool(name, args) → invoke any discovered capability
```

Nothing else. The system prompt contains no skill descriptions, no tool enumerations. Cache never breaks.

---

## Why This Cannot Be a Plugin

This was investigated thoroughly. The opencode plugin API does not provide sufficient surface to achieve this from outside the core:

1. **No tool registry clearing** — there is no `tools.unregister()` or `tools.clear()` API. Builtin tools (`read`, `edit`, `write`, etc.) are hardcoded into the core service layer (`ApplicationTools.layer`) and cannot be removed by a plugin.

2. **No V2 tool registration** — the V2 `PluginContext` has no `tools` domain at all. Plugin tools can only be registered via the V1 `Hooks.tool` static map, which is read once at init and cannot change mid-session.

3. **System prompt is closed in V2** — the `SystemContextRegistry` (which injects skill descriptions) has no plugin hook to unregister the `"core/skill-guidance"` key or suppress its output. Even emptying the skill list still renders a "No skills are currently available" block.

4. **Plugin tool suppression is a workaround** — the only way a plugin can suppress a builtin is via permission deny rules, which requires enumerating every builtin by name and breaks silently when new builtins are added.

5. **Cross-plugin tool routing is impossible** — a plugin cannot intercept another plugin's tool registrations or proxy them through a different call path.

This must be implemented natively inside opencode core.

---

## Build Plan

### Branch Setup

Work happens on a new branch cut from `dev` in the `oc_latest` repo:

```bash
cd /home/dev/Projects/ts/oc_latest
git checkout dev
git pull
git checkout -b feat/dynamic-tool-standard
```

All changes land in this branch. The goal is eventually a PR back to `dev`.

### Implementation Layers

#### 1. Dynamic Tool Registry (core)

Location: `packages/core/src/tool/`

A new `DynamicToolRegistry` service that:
- Accepts registrations from any source (builtins, plugins, skills) at startup
- Exposes a `list(filter?)` method returning tool metadata grouped by source
- Exposes an `execute(name, args, context)` method that dispatches to the correct underlying tool handler
- Wraps the existing `ApplicationTools` and plugin tool surfaces so nothing is rewritten — they just become registry entries instead of first-class LLM tools

#### 2. `list_tools` Native Tool

Location: `packages/core/src/tool/builtins.ts` (new entry alongside existing builtins)

- Zero required parameters (optional `category` filter)
- Returns a structured list of all registered tool names, descriptions, parameter schemas, and source plugin
- Always available, never filtered by permissions (it's the discovery mechanism)
- Response is compact — descriptions are one-liners, full schemas are available on demand

#### 3. `call_tool` Native Tool

Location: `packages/core/src/tool/builtins.ts` (new entry)

- Parameters: `name: string`, `args: object`
- Looks up `name` in the `DynamicToolRegistry`
- Applies the existing permission system before execution (so `bash` deny rules still work)
- Streams output back identically to how the underlying tool would have streamed it
- Handles unknown tool names with a clear error pointing back to `list_tools`

#### 4. Suppress All Other Builtins from LLM Tool List

Location: `packages/core/src/tool/registry.ts` — `materialize()` function

When the dynamic tool standard mode is active (config flag `tool.dynamic: true` or agent flag), the `materialize()` step filters the `applications` tools list down to only `list_tools` and `call_tool` before building the LLM request. All other tools remain registered and callable via `call_tool` — they just don't appear directly in the LLM's tool definitions.

#### 5. Remove Skill Guidance from System Prompt

Location: `packages/core/src/skill/guidance.ts` and `packages/core/src/system-context/registry.ts`

When dynamic tool mode is active, the `"core/skill-guidance"` system context source is skipped or returns empty. Skill discovery instead happens through `list_tools` (skills are registered as callable entries in the `DynamicToolRegistry`).

#### 6. Plugin Tool Bridge

Location: `packages/core/src/plugin/host.ts`

When plugins are loaded, instead of (or in addition to) registering their tools as first-class LLM tools, they are also registered into the `DynamicToolRegistry`. In dynamic mode, the LLM-facing tool list still only shows `list_tools` + `call_tool`, but the plugin's tools are fully callable via `call_tool`.

---

## Running & Testing Locally

### Dev Mode

From the opencode package directory, run the CLI directly with bun:

```bash
cd /home/dev/Projects/ts/oc_latest/packages/opencode
bun run dev run "your message here"
```

This maps to `bun run --conditions=browser ./src/index.ts run "your message here"`.

### Targeting a Different CWD (for plugin loading)

Plugins are loaded based on the working directory (opencode looks for `opencode.json` / `.opencode/` config in the project root). Use the `--dir` flag to point at any project:

```bash
cd /home/dev/Projects/ts/oc_latest/packages/opencode
bun run dev run --dir /home/dev/Projects/ts/opencode_plugins "list all tools available"
```

Or equivalently, just `cd` there before running:

```bash
cd /home/dev/Projects/ts/opencode_plugins
bun run /home/dev/Projects/ts/oc_latest/packages/opencode/src/index.ts run "list all tools available"
```

The `--dir` flag is the cleaner approach since it keeps the bun invocation anchored to the source tree.

### Testing the Dynamic Tool Behavior

A good test sequence once the feature is wired up:

```bash
# 1. Confirm only 2 tools appear — model should call list_tools first
bun run dev run --dir /home/dev/Projects/ts/opencode_plugins \
  "what tools do you have available? list them all"

# 2. Confirm a builtin works through call_tool
bun run dev run --dir /home/dev/Projects/ts/opencode_plugins \
  "read the file package.json and summarize it"

# 3. Confirm a plugin-contributed tool is discoverable and callable
bun run dev run --dir /home/dev/Projects/ts/opencode_plugins \
  "use the git review tool to review the latest commit"

# 4. Confirm skill discovery works through list_tools instead of system prompt
bun run dev run --dir /home/dev/Projects/ts/opencode_plugins \
  "what skills do you have? pick the most relevant one for reviewing code"
```

### Checking What the LLM Actually Sees

Use `--format json` to stream raw events and inspect the tool definitions block sent to the model:

```bash
bun run dev run --dir /path/to/project --format json "hello" 2>&1 | \
  jq 'select(.type == "session.llm.request") | .tools | map(.name)'
```

This should output `["list_tools", "call_tool"]` and nothing else when dynamic mode is active.
