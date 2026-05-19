import { beforeEach, describe, expect, it } from "bun:test"
import type { ToolResult } from "@opencode-ai/plugin"
import { create_list_tools } from "../../src/list_tools"
import { ToolRegistry } from "../../src/registry"
import type { DynamicToolDefinition } from "../../src/types"

function toStr(result: ToolResult): string {
  return typeof result === "string" ? result : result.output
}

function make_tool(overrides: Partial<DynamicToolDefinition> = {}): DynamicToolDefinition {
  return {
    name: "sample-tool",
    description: "A sample tool",
    instructions: "How to use the sample tool.",
    tags: ["sample"],
    execute: async () => "ok",
    ...overrides
  }
}

// Minimal stub context — list_tools doesn't use the context
const FAKE_CTX: any = {}

describe("list_tools meta-tool", () => {
  let registry: ToolRegistry

  beforeEach(() => {
    registry = new ToolRegistry({ mode: "all" })
    registry.register(make_tool({ name: "tool-alpha", description: "Alpha tool" }))
    registry.register(make_tool({ name: "tool-beta", description: "Beta tool" }))
  })

  it("returns JSON array of minimal tool info with no args", async () => {
    const list_tools = create_list_tools(registry)
    const output = await list_tools.execute({ tool: undefined, tags: undefined }, FAKE_CTX)

    const parsed = JSON.parse(toStr(output))
    expect(Array.isArray(parsed)).toBe(true)
    expect(parsed).toHaveLength(2)
    expect(parsed[0]).toHaveProperty("name")
    expect(parsed[0]).toHaveProperty("description")
    expect(parsed[0]).not.toHaveProperty("instructions")
  })

  it("returns detailed info when a tool name is passed", async () => {
    const list_tools = create_list_tools(registry)
    const output = await list_tools.execute({ tool: "tool-alpha", tags: undefined }, FAKE_CTX)

    const parsed = JSON.parse(toStr(output))
    expect(Array.isArray(parsed)).toBe(true)
    expect(parsed).toHaveLength(1)
    expect(parsed[0]?.name).toBe("tool-alpha")
    expect(parsed[0]).toHaveProperty("instructions")
  })

  it("returns detailed info for multiple tool names", async () => {
    const list_tools = create_list_tools(registry)
    const output = await list_tools.execute({ tool: ["tool-alpha", "tool-beta"], tags: undefined }, FAKE_CTX)

    const parsed = JSON.parse(toStr(output))
    expect(parsed).toHaveLength(2)
    for (const item of parsed) {
      expect(item).toHaveProperty("instructions")
    }
  })

  it("filters by tags in dynamic mode", async () => {
    const dyn_registry = new ToolRegistry({ mode: "dynamic" })
    dyn_registry.register(make_tool({ name: "git-tool", tags: ["git"] }))
    dyn_registry.register(make_tool({ name: "email-tool", tags: ["email"] }))

    const list_tools = create_list_tools(dyn_registry)
    const output = await list_tools.execute({ tool: undefined, tags: ["git"] }, FAKE_CTX)

    const parsed = JSON.parse(toStr(output))
    expect(parsed).toHaveLength(1)
    expect(parsed[0]?.name).toBe("git-tool")
  })

  it("returns an error-shaped JSON when requesting unknown tool", async () => {
    const list_tools = create_list_tools(registry)
    // Should throw / propagate — we expect the execute to throw
    await expect(list_tools.execute({ tool: "ghost", tags: undefined }, FAKE_CTX)).rejects.toThrow("not found")
  })
})
