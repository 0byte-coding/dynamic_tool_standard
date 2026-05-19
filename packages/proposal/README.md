# Dynamic Tool Standard — Proposal

## The Problem

Every tool an AI agent has access to carries its full definition — name, description, instructions, and parameters — in every request. As the number of tools grows, this becomes a significant context bloat problem. Most tools in any given session are never used, yet their definitions consume tokens and pollute the context window every single time.

This scales poorly. AI tooling is growing fast: skills gain logic, MCP servers multiply, and before long you have dozens of tools like `git-pull-request`, `git-review`, `check-emails`, `send-discord-message`, `check-news`, etc. — most of which are irrelevant to the current session but always present.

---

## The Proposal

Make tool calling **dynamic**, similar to how skills are loaded on demand.

Instead of exposing all tools directly to the LLM, the LLM is given a small fixed set of **meta-tools** (just 2) that handle discovery and invocation:

| Meta-tool | Purpose |
|---|---|
| `list-tools` | Discover available tools — returns minimal info by default, full details on request |
| `call-tool` | Invoke any available tool with its required parameters |

> **Important:** The actual `tools` array sent to the LLM is never modified at runtime. Changing it would break caching and is not realistically implementable. The meta-tool approach sidesteps this entirely — the LLM always has the same 2 tools, and everything else is resolved dynamically through them.

---

## Tool Definition Standard

Each dynamic tool defines the following fields:

| Field | Format | Purpose |
|---|---|---|
| `name` | slug (lowercase, hyphens, numbers only) | Unique identifier |
| `description` | Short, one-liner | Enough for the agent to decide if this tool is relevant |
| `instructions` | Detailed prose | Full usage instructions, only loaded when needed |
| `parameters` | Typed schema | Parameter definitions with types and descriptions |

The key insight is that the `description` alone is enough for the agent to determine relevance. If a tool's description is *"used to create git pull requests"* but the session is about cooking rice, the full `instructions` and `parameters` never need to be loaded — saving significant context.

---

## How It Works

### 1. Listing Tools

Call `list-tools` to get a lightweight overview of all available tools:

```json
[
  { "name": "apply_patch", "description": "Apply a patch to edit multiple files at once" },
  { "name": "shell",       "description": "Execute shell commands and scripts" },
  { "name": "webfetch",    "description": "Fetch and convert web content to text, markdown, or HTML" },
  { "name": "glob",        "description": "Find files matching a glob pattern" },
  { "name": "read",        "description": "Read file or directory contents" },
  { "name": "grep",        "description": "Search for patterns in files using regex" },
  { "name": "todowrite",   "description": "Create and maintain a structured task list" },
  { "name": "write",       "description": "Write content to a file" },
  { "name": "skill",       "description": "Load a specialized skill with instructions" },
  { "name": "edit",        "description": "Replace text in a file with exact string matching" }
]
```

`list-tools` accepts an optional `tags` parameter for semantic filtering — only tools relevant to a given topic are returned (see [Dynamic Mode](#dynamic-mode) below).

### 2. Getting Tool Details

Pass a `tool` name (or array of names) to `list-tools` to get full instructions and parameters for specific tools. This is useful when the short description isn't enough to know exactly how to use a tool, or before calling a tool that wasn't pre-configured as detailed.

```json
[
  {
    "name": "todowrite",
    "instructions": "Create and maintain a structured task list...",
    "parameters": [
      {
        "name": "todos",
        "type": "array",
        "description": "The updated todo list",
        "required": true,
        "items": {
          "type": "object",
          "properties": {
            "content":  { "type": "string", "description": "Brief description of the task" },
            "status":   { "type": "string", "description": "pending | in_progress | completed | cancelled" },
            "priority": { "type": "string", "description": "high | medium | low" }
          }
        }
      }
    ]
  }
]
```

Tools configured with `show: "detailed"` already include this information in the regular `list-tools` response, so no extra call is needed for those.

### 3. Calling a Tool

Call `call-tool` with the target `tool` name and its required parameters. The system internally validates parameters against the tool's schema (e.g. via Zod) before execution.

---

## Dynamic Mode

When operating with a large number of tools (e.g. 1000+), loading all definitions is impractical. Two listing modes address this:

| Mode | Behaviour |
|---|---|
| `all` | Always returns all available tools |
| `dynamic` | Uses a lightweight semantic embedding model to return only tools relevant to the current context, filtered by the provided `tags` |

Additionally, some tools can be configured to always return their full details (name, description, instructions, parameters) directly in the `list-tools` response, which is useful for frequently-used or always-relevant tools — no extra call needed.

---

## Comparison with Dynamic Skill Loading

This proposal is philosophically similar to how skills are loaded dynamically, but applied to tools with additional flexibility. Key differences:

| Aspect | `skill` tool (current) | Dynamic tools (proposed) |
|---|---|---|
| Discovery | All available skills are listed directly in the tool description — visible from the start of the session | Agent must call `list-tools` first to discover what is available |
| Mid-session changes | Not feasible — adding/removing skills requires resending the tools array, which is inefficient | Fully supported — tools can be added or removed mid-session with no impact on the LLM's tools array |
| Granularity | All skill definitions are always shown; no fine-grained control | Full control — load only the tools and detail levels you need |
| Parameter passing | Native tool call with structured parameters | Passed through `call-tool`; model should fetch tool details via `list-tools` first if the tool isn't already shown as detailed |

---

## Opencode Integration

To integrate this into Opencode, the following changes are needed:

### Environment Variable

Enable the feature via:

```
OPENCODE_EXPERIMENTAL_DYNAMIC_TOOLS=1
```

### Configuration (`opencode.jsonc`)

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "tools": {
    "list-tools": {
      // "all" always returns every tool; "dynamic" uses semantic filtering
      "mode": "dynamic",
      "tools": {
        "bash": {
          // Override per-tool detail level in list-tools responses.
          // "detailed" returns name + description + instructions + parameters.
          // Default is "minimal" (name + description only).
          "show": "detailed"
        }
      }
    }
  }
}
```

### Plugin & Custom Tool Support

Custom tools defined in Opencode config and in plugins will need a way to declare that they participate in the dynamic tools system, so they are registered and discoverable via `list-tools`.
