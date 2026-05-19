import { tool } from "@opencode-ai/plugin"
import type { ToolRegistry } from "./registry"

const DESCRIPTION = "Call a dynamic tool by name with its required parameters. Use list_tools first to discover what tools are available and their required parameters."

/**
 * Factory that creates the call_tool meta-tool backed by the given registry.
 */
export function create_call_tool(registry: ToolRegistry) {
  return tool({
    description: DESCRIPTION,
    args: {
      tool: tool.schema.string().describe("The name of the tool to call"),
      args: tool.schema.record(tool.schema.string(), tool.schema.unknown()).optional().describe("Arguments to pass to the tool as a key-value object")
    },
    async execute(input, _context) {
      const tool_name = input.tool
      const tool_args = input.args ?? {}

      if (!registry.has(tool_name)) {
        const available = registry.names.join(", ")
        return `Error: tool "${tool_name}" not found. Available tools: ${available || "(none registered)"}`
      }

      try {
        return await registry.call(tool_name, tool_args)
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        return `Error executing tool "${tool_name}": ${message}`
      }
    }
  })
}
