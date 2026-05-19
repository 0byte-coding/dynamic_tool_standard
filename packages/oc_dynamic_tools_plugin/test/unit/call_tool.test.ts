import { beforeEach, describe, expect, it } from "bun:test"
import { create_call_tool } from "../../src/call_tool"
import { ToolRegistry } from "../../src/registry"
import type { DynamicToolDefinition } from "../../src/types"

function make_tool(overrides: Partial<DynamicToolDefinition> = {}): DynamicToolDefinition {
  return {
    name: "echo",
    description: "Echoes input back",
    instructions: "Pass input, get input back.",
    execute: async (args: Record<string, unknown>) => `echo: ${args.input}`,
    ...overrides
  }
}

const FAKE_CTX: any = {}

describe("call-tool meta-tool", () => {
  let registry: ToolRegistry

  beforeEach(() => {
    registry = new ToolRegistry()
    registry.register(make_tool({ name: "echo" }))
    registry.register(
      make_tool({
        name: "add",
        execute: async (args: Record<string, unknown>) => String((args.a as number) + (args.b as number))
      })
    )
  })

  it("calls a registered tool and returns its output", async () => {
    const call_tool = create_call_tool(registry)
    const result = await call_tool.execute({ tool: "echo", args: { input: "hello" } }, FAKE_CTX)
    expect(result).toBe("echo: hello")
  })

  it("passes args correctly to the tool", async () => {
    const call_tool = create_call_tool(registry)
    const result = await call_tool.execute({ tool: "add", args: { a: 3, b: 4 } }, FAKE_CTX)
    expect(result).toBe("7")
  })

  it("returns an error string for unknown tool (does not throw)", async () => {
    const call_tool = create_call_tool(registry)
    const result = await call_tool.execute({ tool: "ghost", args: {} }, FAKE_CTX)
    expect(result).toContain("ghost")
    expect(result).toContain("not found")
  })

  it("error string for unknown tool lists available tools", async () => {
    const call_tool = create_call_tool(registry)
    const result = await call_tool.execute({ tool: "ghost", args: {} }, FAKE_CTX)
    expect(result).toContain("echo")
    expect(result).toContain("add")
  })

  it("handles omitted args (defaults to empty object)", async () => {
    const registry2 = new ToolRegistry()
    registry2.register(make_tool({ name: "no-args", execute: async () => "no args result" }))
    const call_tool = create_call_tool(registry2)
    const result = await call_tool.execute({ tool: "no-args", args: undefined }, FAKE_CTX)
    expect(result).toBe("no args result")
  })

  it("returns error string when tool execute throws (does not propagate)", async () => {
    registry.register(
      make_tool({
        name: "broken",
        execute: async () => {
          throw new Error("something went wrong internally")
        }
      })
    )
    const call_tool = create_call_tool(registry)
    const result = await call_tool.execute({ tool: "broken", args: {} }, FAKE_CTX)
    expect(result).toContain("Error executing tool")
    expect(result).toContain("something went wrong internally")
  })
})
