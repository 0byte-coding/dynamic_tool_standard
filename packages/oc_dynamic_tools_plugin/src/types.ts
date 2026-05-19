import { z } from "zod"

// ---------------------------------------------------------------------------
// Tool parameter schema (used inside dynamic tool definitions)
// ---------------------------------------------------------------------------

export const ToolParameterSchema = z.object({
  name: z.string(),
  type: z.string(),
  description: z.string(),
  required: z.boolean().optional(),
  items: z.any().optional(),
  properties: z.record(z.any()).optional()
})

export type ToolParameter = z.infer<typeof ToolParameterSchema>

// ---------------------------------------------------------------------------
// A single dynamic tool definition
// ---------------------------------------------------------------------------

export const DynamicToolDefinitionSchema = z.object({
  /** Slug format: lowercase, hyphens, numbers only */
  name: z
    .string()
    .regex(/^[a-z0-9-]+$/, "Tool name must be lowercase, hyphens and numbers only"),
  /** Short one-liner — used in minimal list output so the agent can decide relevance */
  description: z.string(),
  /** Full usage instructions — only loaded on demand */
  instructions: z.string(),
  /** Tags for semantic filtering in dynamic mode */
  tags: z.array(z.string()).optional(),
  /** Parameters this tool accepts */
  parameters: z.array(ToolParameterSchema).optional(),
  /** The actual function to execute when this tool is called */
  execute: z
    .function()
    .args(z.record(z.unknown()))
    .returns(z.promise(z.string()))
})

export type DynamicToolDefinition = z.infer<typeof DynamicToolDefinitionSchema>

// ---------------------------------------------------------------------------
// Per-tool display config (controls whether this tool always shows detailed info)
// ---------------------------------------------------------------------------

export type ToolDisplayMode = "minimal" | "detailed"

export interface ToolConfig {
  show?: ToolDisplayMode
}

// ---------------------------------------------------------------------------
// Registry config — controls global listing behaviour
// ---------------------------------------------------------------------------

export type ListMode = "all" | "dynamic"

export interface RegistryConfig {
  /** "all" = always list every tool, "dynamic" = filter by tags. Default: "all" */
  mode?: ListMode
  /** Per-tool overrides */
  tools?: Record<string, ToolConfig>
}

// ---------------------------------------------------------------------------
// Output shapes returned by list-tools
// ---------------------------------------------------------------------------

export interface MinimalToolInfo {
  name: string
  description: string
}

export interface DetailedToolInfo {
  name: string
  description: string
  instructions: string
  parameters?: ToolParameter[]
}
