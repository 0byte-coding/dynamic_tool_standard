import type { Plugin } from "@opencode-ai/plugin"
import { create_call_tool } from "./call_tool"
import { example_tools } from "./example_tools"
import { create_list_tools } from "./list_tools"
import { ToolRegistry } from "./registry"
import type { RegistryConfig } from "./types"

export type { DynamicToolDefinition, RegistryConfig, ToolConfig, ListMode, ToolDisplayMode, MinimalToolInfo, DetailedToolInfo } from "./types"
export { ToolRegistry } from "./registry"
export { example_tools } from "./example_tools"

/**
 * Create the DynamicToolsPlugin with the given registry config.
 *
 * The plugin exposes two meta-tools to the LLM:
 *   - `list-tools`  — discover tools and fetch their detailed info on demand
 *   - `call-tool`   — invoke any registered tool by name
 *
 * The 10 bundled example tools are registered automatically so the plugin
 * works as a standalone proof-of-concept without any extra setup.
 * Pass registerExamples=false to skip them and manage your own tools only.
 *
 * @example
 * ```ts
 * const { plugin, registry } = createDynamicToolsPlugin({ mode: "dynamic" })
 *
 * registry.register({
 *   name: "send-slack",
 *   description: "Send a message to a Slack channel",
 *   instructions: "Use this tool to post Slack messages...",
 *   tags: ["slack", "communication"],
 *   parameters: [{ name: "message", type: "string", description: "Message text", required: true }],
 *   execute: async (args) => { ... }
 * })
 * ```
 */
export function createDynamicToolsPlugin(
  config: RegistryConfig = {},
  { registerExamples = true }: { registerExamples?: boolean } = {}
): {
  plugin: Plugin
  registry: ToolRegistry
} {
  const registry = new ToolRegistry(config)

  if (registerExamples) {
    for (const t of example_tools) {
      registry.register(t)
    }
  }

  const plugin: Plugin = async (_ctx) => {
    return {
      tool: {
        "list-tools": create_list_tools(registry),
        "call-tool": create_call_tool(registry)
      }
    }
  }

  return { plugin, registry }
}
