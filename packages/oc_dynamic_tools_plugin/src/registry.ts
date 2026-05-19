import type { DetailedToolInfo, DynamicToolDefinition, ListMode, MinimalToolInfo, RegistryConfig, ToolDisplayMode } from "./types"

/**
 * Central registry that holds all dynamic tool definitions and exposes
 * the three core operations: list, get-details, and call.
 */
export class ToolRegistry {
  private tools: Map<string, DynamicToolDefinition> = new Map()
  private config: RegistryConfig

  constructor(config: RegistryConfig = {}) {
    this.config = config
  }

  // ---------------------------------------------------------------------------
  // Registration
  // ---------------------------------------------------------------------------

  register(tool: DynamicToolDefinition): void {
    if (this.tools.has(tool.name)) {
      throw new Error(`Tool "${tool.name}" is already registered`)
    }
    this.tools.set(tool.name, tool)
  }

  unregister(name: string): boolean {
    return this.tools.delete(name)
  }

  has(name: string): boolean {
    return this.tools.has(name)
  }

  // ---------------------------------------------------------------------------
  // list-tools: return minimal or detailed info depending on config
  // ---------------------------------------------------------------------------

  /**
   * List tools, optionally filtered by tags (used in "dynamic" mode).
   * Tools configured with show:"detailed" always include full info.
   *
   * @param tags - optional semantic tags to filter by (only used in dynamic mode)
   * @param specificTool - if provided, return detailed info for that tool (or multiple)
   */
  list(
    tags?: string[],
    specificTool?: string | string[]
  ): Array<MinimalToolInfo | DetailedToolInfo> {
    // If specific tools requested, return detailed info for each of them
    if (specificTool !== undefined) {
      const names = Array.isArray(specificTool) ? specificTool : [specificTool]
      return names.map((name) => this.getDetails(name))
    }

    const mode: ListMode = this.config.mode ?? "all"
    let candidates = [...this.tools.values()]

    // In dynamic mode, filter by tags if provided
    if (mode === "dynamic" && tags && tags.length > 0) {
      candidates = candidates.filter((tool) => {
        if (!tool.tags || tool.tags.length === 0) return false
        return tags.some((tag) => tool.tags?.some((t) => t.toLowerCase().includes(tag.toLowerCase()) || tag.toLowerCase().includes(t.toLowerCase())))
      })
    }

    return candidates.map((tool) => {
      const displayMode: ToolDisplayMode = this.config.tools?.[tool.name]?.show ?? "minimal"

      if (displayMode === "detailed") {
        return this.toolToDetailed(tool)
      }

      return {
        name: tool.name,
        description: tool.description
      } satisfies MinimalToolInfo
    })
  }

  // ---------------------------------------------------------------------------
  // get-details: return full info for one or more tools by name
  // ---------------------------------------------------------------------------

  getDetails(name: string): DetailedToolInfo {
    const tool = this.tools.get(name)
    if (!tool) {
      throw new Error(`Tool "${name}" not found in registry`)
    }
    return this.toolToDetailed(tool)
  }

  getDetailsMany(names: string[]): DetailedToolInfo[] {
    return names.map((name) => this.getDetails(name))
  }

  // ---------------------------------------------------------------------------
  // call-tool: execute a registered tool with validated params
  // ---------------------------------------------------------------------------

  async call(name: string, args: Record<string, unknown>): Promise<string> {
    const tool = this.tools.get(name)
    if (!tool) {
      throw new Error(`Tool "${name}" not found in registry`)
    }
    return tool.execute(args)
  }

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  private toolToDetailed(tool: DynamicToolDefinition): DetailedToolInfo {
    const result: DetailedToolInfo = {
      name: tool.name,
      description: tool.description,
      instructions: tool.instructions
    }
    if (tool.parameters && tool.parameters.length > 0) {
      result.parameters = tool.parameters
    }
    return result
  }

  /** Total number of registered tools */
  get size(): number {
    return this.tools.size
  }

  /** All registered tool names */
  get names(): string[] {
    return [...this.tools.keys()]
  }
}
