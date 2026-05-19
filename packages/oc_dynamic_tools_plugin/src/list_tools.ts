import { tool } from "@opencode-ai/plugin"
import type { ToolRegistry } from "./registry"

const DESCRIPTION = "List tools available to be used, or get detailed info for specific tools. Pass a tool name (or array of names) to get full instructions and parameters for that tool."

/**
 * Factory that creates the list-tools meta-tool backed by the given registry.
 */
export function create_list_tools(registry: ToolRegistry) {
  return tool({
    description: DESCRIPTION,
    args: {
      tool: tool.schema
        .union([tool.schema.string(), tool.schema.array(tool.schema.string())])
        .optional()
        .describe(
          "Tool name or array of tool names to get detailed info for. Omit to list all available tools."
        ),
      tags: tool.schema
        .array(tool.schema.string())
        .optional()
        .describe(
          "Semantic tags to filter tools by relevance (e.g. [\"git\", \"code\"]). Only applies when not requesting a specific tool."
        )
    },
    async execute(args) {
      const result = registry.list(args.tags, args.tool)
      return JSON.stringify(result, null, 2)
    }
  })
}
