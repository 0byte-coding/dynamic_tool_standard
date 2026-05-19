import { describe, expect, it } from "bun:test"
import { example_tools } from "../../src/example_tools"
import { ToolRegistry } from "../../src/registry"
import { createDynamicToolsPlugin } from "../../src/index"

// ---------------------------------------------------------------------------
// Structural integrity
// ---------------------------------------------------------------------------

describe("example_tools — structural integrity", () => {
  it("exports exactly 10 example tools", () => {
    expect(example_tools).toHaveLength(10)
  })

  it("every tool has a valid slug name", () => {
    for (const t of example_tools) {
      expect(t.name).toMatch(/^[a-z0-9-]+$/)
    }
  })

  it("every tool has a non-empty description", () => {
    for (const t of example_tools) {
      expect(t.description.trim().length).toBeGreaterThan(0)
    }
  })

  it("every tool has non-empty instructions", () => {
    for (const t of example_tools) {
      expect(t.instructions.trim().length).toBeGreaterThan(0)
    }
  })

  it("every tool has at least one tag", () => {
    for (const t of example_tools) {
      expect(t.tags).toBeDefined()
      expect((t.tags ?? []).length).toBeGreaterThan(0)
    }
  })

  it("all tool names are unique", () => {
    const names = example_tools.map((t) => t.name)
    expect(new Set(names).size).toBe(names.length)
  })

  it("every tool can be registered without conflict", () => {
    const registry = new ToolRegistry()
    for (const t of example_tools) {
      expect(() => registry.register(t)).not.toThrow()
    }
    expect(registry.size).toBe(10)
  })
})

// ---------------------------------------------------------------------------
// createDynamicToolsPlugin auto-registration
// ---------------------------------------------------------------------------

describe("createDynamicToolsPlugin — example tool registration", () => {
  it("registers all 10 example tools by default", () => {
    const { registry } = createDynamicToolsPlugin()
    expect(registry.size).toBe(10)
  })

  it("registers no example tools when registerExamples=false", () => {
    const { registry } = createDynamicToolsPlugin({}, { registerExamples: false })
    expect(registry.size).toBe(0)
  })

  it("extra tools can be added on top of examples", () => {
    const { registry } = createDynamicToolsPlugin()
    registry.register({
      name: "custom-tool",
      description: "Custom",
      instructions: "Custom instructions",
      execute: async () => "ok"
    })
    expect(registry.size).toBe(11)
  })
})

// ---------------------------------------------------------------------------
// Tag coverage — dynamic mode filtering
// ---------------------------------------------------------------------------

describe("example_tools — tag filtering", () => {
  it("git-tagged tools are returned when filtering by 'git'", () => {
    const registry = new ToolRegistry({ mode: "dynamic" })
    for (const t of example_tools) registry.register(t)

    const result = registry.list(["git"])
    expect(result.length).toBeGreaterThanOrEqual(1)
    for (const item of result) {
      const tool = example_tools.find((t) => t.name === item.name)
      expect(tool?.tags).toContain("git")
    }
  })

  it("communication-tagged tools are returned when filtering by 'communication'", () => {
    const registry = new ToolRegistry({ mode: "dynamic" })
    for (const t of example_tools) registry.register(t)

    const result = registry.list(["communication"])
    expect(result.length).toBeGreaterThanOrEqual(2)
  })

  it("unrelated tag returns empty list", () => {
    const registry = new ToolRegistry({ mode: "dynamic" })
    for (const t of example_tools) registry.register(t)

    const result = registry.list(["cooking"])
    expect(result).toHaveLength(0)
  })
})

// ---------------------------------------------------------------------------
// Individual tool execute behaviour
// ---------------------------------------------------------------------------

describe("example_tools — execute", () => {
  it("git-create-pr returns a confirmation string", async () => {
    const t = example_tools.find((t) => t.name === "git-create-pr")!
    const result = await t.execute({ title: "My PR", body: "desc", base: "main" })
    expect(result).toContain("My PR")
    expect(result).toContain("main")
  })

  it("git-create-pr marks draft when draft=true", async () => {
    const t = example_tools.find((t) => t.name === "git-create-pr")!
    const result = await t.execute({ title: "Draft PR", body: "desc", base: "main", draft: true })
    expect(result).toContain("draft")
  })

  it("git-review-pr includes event and PR number", async () => {
    const t = example_tools.find((t) => t.name === "git-review-pr")!
    const result = await t.execute({ pr_number: 42, event: "APPROVE", body: "LGTM" })
    expect(result).toContain("42")
    expect(result).toContain("APPROVE")
  })

  it("git-review-pr reports inline comment count", async () => {
    const t = example_tools.find((t) => t.name === "git-review-pr")!
    const result = await t.execute({
      pr_number: 7,
      event: "REQUEST_CHANGES",
      body: "needs work",
      line_comments: [{ path: "src/foo.ts", line: 12, body: "fix this" }]
    })
    expect(result).toContain("1")
  })

  it("send-discord-message includes message content", async () => {
    const t = example_tools.find((t) => t.name === "send-discord-message")!
    const result = await t.execute({ content: "hello world" })
    expect(result).toContain("hello world")
  })

  it("send-discord-message truncates long messages in confirmation", async () => {
    const t = example_tools.find((t) => t.name === "send-discord-message")!
    const long = "a".repeat(100)
    const result = await t.execute({ content: long })
    expect(result).toContain("…")
  })

  it("send-email includes recipient and subject", async () => {
    const t = example_tools.find((t) => t.name === "send-email")!
    const result = await t.execute({ to: "alice@example.com", subject: "Hello", body: "Hi" })
    expect(result).toContain("alice@example.com")
    expect(result).toContain("Hello")
  })

  it("check-emails uses default limit of 10", async () => {
    const t = example_tools.find((t) => t.name === "check-emails")!
    const result = await t.execute({})
    expect(result).toContain("10")
  })

  it("check-emails uses provided limit", async () => {
    const t = example_tools.find((t) => t.name === "check-emails")!
    const result = await t.execute({ limit: 3 })
    expect(result).toContain("3")
  })

  it("web-search returns JSON array of results", async () => {
    const t = example_tools.find((t) => t.name === "web-search")!
    const result = await t.execute({ query: "bun runtime" })
    const parsed = JSON.parse(result)
    expect(Array.isArray(parsed)).toBe(true)
    expect(parsed).toHaveLength(5) // default limit
  })

  it("web-search respects limit param", async () => {
    const t = example_tools.find((t) => t.name === "web-search")!
    const result = await t.execute({ query: "test", limit: 3 })
    expect(JSON.parse(result)).toHaveLength(3)
  })

  it("check-news returns JSON array", async () => {
    const t = example_tools.find((t) => t.name === "check-news")!
    const result = await t.execute({ topic: "AI" })
    const parsed = JSON.parse(result)
    expect(Array.isArray(parsed)).toBe(true)
    expect(parsed[0]).toHaveProperty("title")
    expect(parsed[0]).toHaveProperty("url")
  })

  it("convert-json-to-csv produces correct CSV output", async () => {
    const t = example_tools.find((t) => t.name === "convert-json-to-csv")!
    const result = await t.execute({
      data: [
        { name: "Alice", age: 30 },
        { name: "Bob", age: 25 }
      ]
    })
    const lines = result.split("\n")
    expect(lines[0]).toBe("name,age")
    expect(lines[1]).toBe("Alice,30")
    expect(lines[2]).toBe("Bob,25")
  })

  it("convert-json-to-csv respects custom delimiter", async () => {
    const t = example_tools.find((t) => t.name === "convert-json-to-csv")!
    const result = await t.execute({
      data: [{ a: "1", b: "2" }],
      delimiter: ";"
    })
    expect(result).toContain("a;b")
    expect(result).toContain("1;2")
  })

  it("convert-json-to-csv can omit header", async () => {
    const t = example_tools.find((t) => t.name === "convert-json-to-csv")!
    const result = await t.execute({
      data: [{ x: "foo", y: "bar" }],
      include_header: false
    })
    expect(result).not.toContain("x,y")
    expect(result).toContain("foo,bar")
  })

  it("convert-json-to-csv returns empty string for empty array", async () => {
    const t = example_tools.find((t) => t.name === "convert-json-to-csv")!
    const result = await t.execute({ data: [] })
    expect(result).toBe("")
  })

  it("generate-uuid returns a single UUID string by default", async () => {
    const t = example_tools.find((t) => t.name === "generate-uuid")!
    const result = await t.execute({})
    expect(result).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  })

  it("generate-uuid returns a JSON array for count>1", async () => {
    const t = example_tools.find((t) => t.name === "generate-uuid")!
    const result = await t.execute({ count: 3 })
    const parsed = JSON.parse(result)
    expect(Array.isArray(parsed)).toBe(true)
    expect(parsed).toHaveLength(3)
  })

  it("generate-uuid caps at 100", async () => {
    const t = example_tools.find((t) => t.name === "generate-uuid")!
    const result = await t.execute({ count: 999 })
    const parsed = JSON.parse(result)
    expect(parsed).toHaveLength(100)
  })

  it("format-date returns ISO string by default", async () => {
    const t = example_tools.find((t) => t.name === "format-date")!
    const result = await t.execute({ input: "2024-06-15T00:00:00.000Z" })
    expect(result).toMatch(/^\d{4}-\d{2}-\d{2}T/)
  })

  it("format-date returns date-only for format=date", async () => {
    const t = example_tools.find((t) => t.name === "format-date")!
    const result = await t.execute({ input: "2024-06-15T00:00:00.000Z", format: "date" })
    expect(result).toBe("2024-06-15")
  })

  it("format-date returns unix timestamp for format=unix", async () => {
    const t = example_tools.find((t) => t.name === "format-date")!
    const result = await t.execute({ input: "2024-01-01T00:00:00.000Z", format: "unix" })
    expect(result).toBe("1704067200")
  })

  it("format-date returns relative string for format=relative", async () => {
    const t = example_tools.find((t) => t.name === "format-date")!
    // a date far in the past should return "X days ago"
    const result = await t.execute({ input: "2000-01-01T00:00:00.000Z", format: "relative" })
    expect(result).toContain("ago")
  })

  it("format-date returns error for unparseable input", async () => {
    const t = example_tools.find((t) => t.name === "format-date")!
    const result = await t.execute({ input: "not-a-date" })
    expect(result).toContain("Error")
  })
})
