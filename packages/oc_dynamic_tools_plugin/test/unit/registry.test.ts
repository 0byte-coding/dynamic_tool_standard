import { beforeEach, describe, expect, it } from "bun:test"
import { ToolRegistry } from "../../src/registry"
import type { DynamicToolDefinition } from "../../src/types"

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function make_tool(overrides: Partial<DynamicToolDefinition> = {}): DynamicToolDefinition {
  return {
    name: "test-tool",
    description: "A simple test tool",
    instructions: "Use this tool to test things.",
    tags: ["testing"],
    parameters: [{ name: "input", type: "string", description: "Input value", required: true }],
    execute: async (args: Record<string, unknown>) => `result: ${args.input}`,
    ...overrides
  }
}

// ---------------------------------------------------------------------------
// Registration
// ---------------------------------------------------------------------------

describe("ToolRegistry — registration", () => {
  it("registers a tool and reports it via has()", () => {
    const registry = new ToolRegistry()
    registry.register(make_tool())
    expect(registry.has("test-tool")).toBe(true)
  })

  it("size tracks registered tools", () => {
    const registry = new ToolRegistry()
    expect(registry.size).toBe(0)
    registry.register(make_tool({ name: "tool-a" }))
    registry.register(make_tool({ name: "tool-b" }))
    expect(registry.size).toBe(2)
  })

  it("names returns all registered tool names", () => {
    const registry = new ToolRegistry()
    registry.register(make_tool({ name: "alpha" }))
    registry.register(make_tool({ name: "beta" }))
    expect(registry.names.sort()).toEqual(["alpha", "beta"])
  })

  it("throws when registering a duplicate name", () => {
    const registry = new ToolRegistry()
    registry.register(make_tool())
    expect(() => registry.register(make_tool())).toThrow("already registered")
  })

  it("unregister removes a tool", () => {
    const registry = new ToolRegistry()
    registry.register(make_tool())
    expect(registry.unregister("test-tool")).toBe(true)
    expect(registry.has("test-tool")).toBe(false)
    expect(registry.size).toBe(0)
  })

  it("unregister returns false for unknown tool", () => {
    const registry = new ToolRegistry()
    expect(registry.unregister("nope")).toBe(false)
  })
})

// ---------------------------------------------------------------------------
// list — all mode (default)
// ---------------------------------------------------------------------------

describe("ToolRegistry — list (all mode)", () => {
  let registry: ToolRegistry

  beforeEach(() => {
    registry = new ToolRegistry({ mode: "all" })
    registry.register(make_tool({ name: "tool-one", description: "First tool" }))
    registry.register(make_tool({ name: "tool-two", description: "Second tool" }))
  })

  it("returns all tools in minimal format by default", () => {
    const result = registry.list()
    expect(result).toHaveLength(2)
    for (const item of result) {
      expect(item).toHaveProperty("name")
      expect(item).toHaveProperty("description")
      // minimal — no instructions
      expect(item).not.toHaveProperty("instructions")
    }
  })

  it("tool configured as detailed always returns full info", () => {
    const cfg_registry = new ToolRegistry({
      mode: "all",
      tools: { "tool-one": { show: "detailed" } }
    })
    cfg_registry.register(make_tool({ name: "tool-one" }))
    cfg_registry.register(make_tool({ name: "tool-two" }))

    const result = cfg_registry.list()
    const tool_one = result.find((t) => t.name === "tool-one")
    const tool_two = result.find((t) => t.name === "tool-two")

    expect(tool_one).toHaveProperty("instructions")
    expect(tool_two).not.toHaveProperty("instructions")
  })

  it("tags param is ignored in all mode (all tools still returned)", () => {
    const result = registry.list(["irrelevant-tag"])
    expect(result).toHaveLength(2)
  })
})

// ---------------------------------------------------------------------------
// list — dynamic mode
// ---------------------------------------------------------------------------

describe("ToolRegistry — list (dynamic mode)", () => {
  it("returns tools matching the requested tags", () => {
    const registry = new ToolRegistry({ mode: "dynamic" })
    registry.register(make_tool({ name: "git-pr", description: "Create PR", tags: ["git", "github"] }))
    registry.register(make_tool({ name: "send-email", description: "Send email", tags: ["email"] }))
    registry.register(make_tool({ name: "search-web", description: "Search web", tags: ["web", "search"] }))

    const result = registry.list(["git"])
    expect(result).toHaveLength(1)
    expect(result[0]?.name).toBe("git-pr")
  })

  it("returns empty array when no tools match", () => {
    const registry = new ToolRegistry({ mode: "dynamic" })
    registry.register(make_tool({ name: "git-pr", tags: ["git"] }))

    const result = registry.list(["cooking"])
    expect(result).toHaveLength(0)
  })

  it("tag matching is case-insensitive", () => {
    const registry = new ToolRegistry({ mode: "dynamic" })
    registry.register(make_tool({ name: "git-pr", tags: ["GitHub"] }))

    const result = registry.list(["github"])
    expect(result).toHaveLength(1)
  })

  it("returns all tools when no tags provided even in dynamic mode", () => {
    const registry = new ToolRegistry({ mode: "dynamic" })
    registry.register(make_tool({ name: "tool-a", tags: ["a"] }))
    registry.register(make_tool({ name: "tool-b", tags: ["b"] }))

    const result = registry.list()
    expect(result).toHaveLength(2)
  })

  it("tools without tags are excluded when filtering", () => {
    const registry = new ToolRegistry({ mode: "dynamic" })
    registry.register(make_tool({ name: "tagged", tags: ["git"] }))
    registry.register(make_tool({ name: "no-tags", tags: [] }))

    const result = registry.list(["git"])
    expect(result.map((t) => t.name)).toEqual(["tagged"])
  })
})

// ---------------------------------------------------------------------------
// list — specific tool lookup
// ---------------------------------------------------------------------------

describe("ToolRegistry — list (specific tool)", () => {
  it("returns detailed info for a single named tool", () => {
    const registry = new ToolRegistry()
    registry.register(make_tool({ name: "my-tool" }))

    const result = registry.list(undefined, "my-tool")
    expect(result).toHaveLength(1)
    expect(result[0]).toHaveProperty("instructions")
    expect(result[0]?.name).toBe("my-tool")
  })

  it("returns detailed info for multiple named tools at once", () => {
    const registry = new ToolRegistry()
    registry.register(make_tool({ name: "tool-a" }))
    registry.register(make_tool({ name: "tool-b" }))
    registry.register(make_tool({ name: "tool-c" }))

    const result = registry.list(undefined, ["tool-a", "tool-c"])
    expect(result).toHaveLength(2)
    expect(result.map((t) => t.name).sort()).toEqual(["tool-a", "tool-c"])
    for (const item of result) {
      expect(item).toHaveProperty("instructions")
    }
  })

  it("throws when requesting details for an unknown tool", () => {
    const registry = new ToolRegistry()
    expect(() => registry.list(undefined, "ghost")).toThrow("not found")
  })
})

// ---------------------------------------------------------------------------
// getDetails
// ---------------------------------------------------------------------------

describe("ToolRegistry — getDetails", () => {
  it("returns full tool info including parameters", () => {
    const registry = new ToolRegistry()
    registry.register(
      make_tool({
        name: "detailed-tool",
        instructions: "These are the instructions",
        parameters: [{ name: "q", type: "string", description: "Query", required: true }]
      })
    )

    const info = registry.getDetails("detailed-tool")
    expect(info.name).toBe("detailed-tool")
    expect(info.instructions).toBe("These are the instructions")
    expect(info.parameters).toHaveLength(1)
    expect(info.parameters?.[0]?.name).toBe("q")
  })

  it("omits parameters key when tool has none", () => {
    const registry = new ToolRegistry()
    registry.register(make_tool({ name: "no-params", parameters: [] }))

    const info = registry.getDetails("no-params")
    expect(info).not.toHaveProperty("parameters")
  })

  it("throws for unknown tool name", () => {
    const registry = new ToolRegistry()
    expect(() => registry.getDetails("unknown")).toThrow("not found")
  })
})

// ---------------------------------------------------------------------------
// call
// ---------------------------------------------------------------------------

describe("ToolRegistry — call", () => {
  it("calls the tool execute function and returns its result", async () => {
    const registry = new ToolRegistry()
    registry.register(
      make_tool({
        name: "echo",
        execute: async (args: Record<string, unknown>) => `echo: ${args.input}`
      })
    )

    const result = await registry.call("echo", { input: "hello" })
    expect(result).toBe("echo: hello")
  })

  it("throws for unknown tool", async () => {
    const registry = new ToolRegistry()
    await expect(registry.call("ghost", {})).rejects.toThrow("not found")
  })

  it("propagates errors from the tool execute function", async () => {
    const registry = new ToolRegistry()
    registry.register(
      make_tool({
        name: "broken",
        execute: async () => {
          throw new Error("tool exploded")
        }
      })
    )

    await expect(registry.call("broken", {})).rejects.toThrow("tool exploded")
  })
})
