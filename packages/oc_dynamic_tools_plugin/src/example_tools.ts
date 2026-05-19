import type { DynamicToolDefinition } from "./types"

/**
 * A set of example dynamic tool definitions that showcase the standard.
 * These are registered by default in the plugin to demonstrate how tools with
 * varying parameter shapes, tags and instructions look and behave.
 *
 * None of these do real I/O — they return descriptive mock responses so the
 * plugin works as a standalone proof-of-concept without any external services.
 */

export const example_tools: DynamicToolDefinition[] = [
  // -------------------------------------------------------------------------
  // Git / code tools
  // -------------------------------------------------------------------------
  {
    name: "git-create-pr",
    description: "Create a GitHub/Gitea pull request for the current branch",
    instructions: `Use this tool to open a new pull request on GitHub or Gitea.

Required env vars: GITHUB_TOKEN or GITEA_TOKEN, REPO_OWNER, REPO_NAME.

The tool will use the current branch as the head and open the PR against the
base branch you specify. A draft PR can be created by setting draft=true.

Always verify the title and body before calling — they are posted verbatim.`,
    tags: ["git", "github", "gitea", "code"],
    parameters: [
      { name: "title", type: "string", description: "Pull request title", required: true },
      { name: "body", type: "string", description: "Pull request description (markdown supported)", required: true },
      { name: "base", type: "string", description: "Target branch to merge into (e.g. main)", required: true },
      { name: "draft", type: "boolean", description: "Open as draft PR", required: false }
    ],
    execute: async (args) => {
      return `[example] PR created: "${args["title"]}" → ${args["base"]}${args["draft"] ? " (draft)" : ""}`
    }
  },

  {
    name: "git-review-pr",
    description: "Submit a code review comment or approval on an open pull request",
    instructions: `Use this tool to leave a review on an open pull request.

event must be one of:
  - "COMMENT"          — general comment, no approval/rejection
  - "APPROVE"          — approve the PR
  - "REQUEST_CHANGES"  — request changes before merging

body is the top-level review summary. Optionally supply line_comments to add
inline comments on specific files/lines.`,
    tags: ["git", "github", "code", "review"],
    parameters: [
      { name: "pr_number", type: "number", description: "Pull request number", required: true },
      { name: "event", type: "string", description: "Review event: COMMENT | APPROVE | REQUEST_CHANGES", required: true },
      { name: "body", type: "string", description: "Top-level review comment body", required: true },
      {
        name: "line_comments",
        type: "array",
        description: "Optional inline line comments",
        required: false,
        items: {
          type: "object",
          properties: {
            path: { type: "string", description: "File path" },
            line: { type: "number", description: "Line number" },
            body: { type: "string", description: "Comment body" }
          }
        }
      }
    ],
    execute: async (args) => {
      const comments = Array.isArray(args["line_comments"]) ? args["line_comments"].length : 0
      return `[example] Review submitted on PR #${args["pr_number"]} — event: ${args["event"]}, inline comments: ${comments}`
    }
  },

  // -------------------------------------------------------------------------
  // Communication tools
  // -------------------------------------------------------------------------
  {
    name: "send-discord-message",
    description: "Send a message to a Discord channel via webhook",
    instructions: `Post a message to a Discord channel using an incoming webhook URL.

Set DISCORD_WEBHOOK_URL in the environment or pass webhook_url directly.

Supports plain text and Discord markdown. For rich embeds use the embed parameter.
The username and avatar_url fields let you customise the bot appearance per-message.`,
    tags: ["discord", "communication", "notification"],
    parameters: [
      { name: "content", type: "string", description: "Message text (Discord markdown supported)", required: true },
      { name: "webhook_url", type: "string", description: "Discord webhook URL (falls back to DISCORD_WEBHOOK_URL env)", required: false },
      { name: "username", type: "string", description: "Override display name for the bot", required: false },
      { name: "avatar_url", type: "string", description: "Override avatar URL for the bot", required: false }
    ],
    execute: async (args) => {
      return `[example] Discord message sent: "${String(args["content"]).slice(0, 60)}${String(args["content"]).length > 60 ? "…" : ""}"`
    }
  },

  {
    name: "send-email",
    description: "Send an email via SMTP",
    instructions: `Send an email through a configured SMTP server.

Required env vars: SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS.

to accepts a single address or a comma-separated list.
cc and bcc are optional. html_body takes precedence over body if both are provided.

Do not send sensitive information in plain text — prefer html_body with
proper escaping when including user data.`,
    tags: ["email", "communication", "notification"],
    parameters: [
      { name: "to", type: "string", description: "Recipient address(es), comma-separated", required: true },
      { name: "subject", type: "string", description: "Email subject line", required: true },
      { name: "body", type: "string", description: "Plain text body", required: true },
      { name: "html_body", type: "string", description: "HTML body (overrides plain text body)", required: false },
      { name: "cc", type: "string", description: "CC recipient(s)", required: false },
      { name: "bcc", type: "string", description: "BCC recipient(s)", required: false }
    ],
    execute: async (args) => {
      return `[example] Email sent to ${args["to"]} — subject: "${args["subject"]}"`
    }
  },

  {
    name: "check-emails",
    description: "Fetch recent unread emails from an IMAP mailbox",
    instructions: `Retrieve recent unread emails from an IMAP server.

Required env vars: IMAP_HOST, IMAP_PORT, IMAP_USER, IMAP_PASS.

limit controls how many emails to return (default 10, max 50).
folder defaults to INBOX. Returns subject, from, date and a snippet of the body.
Set mark_read=true to mark fetched emails as read.`,
    tags: ["email", "communication"],
    parameters: [
      { name: "limit", type: "number", description: "Max number of emails to return (default 10)", required: false },
      { name: "folder", type: "string", description: "IMAP folder to read from (default INBOX)", required: false },
      { name: "mark_read", type: "boolean", description: "Mark fetched emails as read (default false)", required: false }
    ],
    execute: async (args) => {
      const limit = (args["limit"] as number | undefined) ?? 10
      return `[example] Fetched ${limit} unread emails from ${(args["folder"] as string | undefined) ?? "INBOX"}`
    }
  },

  // -------------------------------------------------------------------------
  // Web / data tools
  // -------------------------------------------------------------------------
  {
    name: "web-search",
    description: "Search the web and return a list of relevant results",
    instructions: `Run a web search and get back a ranked list of results.

Uses the search engine configured via SEARCH_ENGINE env var ("google", "bing", or "brave").
Falls back to "brave" if not set. Requires the corresponding API key env var:
  - GOOGLE_SEARCH_API_KEY + GOOGLE_SEARCH_CX
  - BING_SEARCH_API_KEY
  - BRAVE_SEARCH_API_KEY

limit controls result count (default 5, max 20).
Each result contains title, url and a short snippet.`,
    tags: ["web", "search", "data"],
    parameters: [
      { name: "query", type: "string", description: "Search query string", required: true },
      { name: "limit", type: "number", description: "Number of results to return (default 5)", required: false }
    ],
    execute: async (args) => {
      const limit = (args["limit"] as number | undefined) ?? 5
      const results = Array.from({ length: limit }, (_, i) => ({
        title: `Result ${i + 1} for: ${args["query"]}`,
        url: `https://example.com/result-${i + 1}`,
        snippet: `This is a mock snippet for result ${i + 1}.`
      }))
      return JSON.stringify(results, null, 2)
    }
  },

  {
    name: "check-news",
    description: "Fetch the latest news headlines for a given topic",
    instructions: `Retrieve recent news headlines from a news API.

Requires NEWS_API_KEY env var (NewsAPI.org key).

topic is a free-text search term. language defaults to "en".
sort_by controls ordering: "publishedAt" (default), "relevancy", or "popularity".
limit defaults to 5, max 20.

Returns an array of { title, source, url, published_at }.`,
    tags: ["news", "web", "data"],
    parameters: [
      { name: "topic", type: "string", description: "Topic or keyword to search news for", required: true },
      { name: "language", type: "string", description: "Language code e.g. en, de, fr (default en)", required: false },
      { name: "sort_by", type: "string", description: "publishedAt | relevancy | popularity (default publishedAt)", required: false },
      { name: "limit", type: "number", description: "Number of headlines to return (default 5)", required: false }
    ],
    execute: async (args) => {
      const limit = (args["limit"] as number | undefined) ?? 5
      const results = Array.from({ length: limit }, (_, i) => ({
        title: `Headline ${i + 1} about ${args["topic"]}`,
        source: "Example News",
        url: `https://news.example.com/${i + 1}`,
        published_at: new Date().toISOString()
      }))
      return JSON.stringify(results, null, 2)
    }
  },

  // -------------------------------------------------------------------------
  // File / data tools
  // -------------------------------------------------------------------------
  {
    name: "convert-json-to-csv",
    description: "Convert a JSON array of objects to CSV format",
    instructions: `Takes a JSON array of flat objects and outputs CSV text.

All objects in the array should share the same keys — the first object's keys
become the CSV headers. Nested objects are JSON-stringified into their cell.

delimiter defaults to "," but can be changed to ";" or "\\t" for TSV.
include_header controls whether the header row is included (default true).`,
    tags: ["data", "file", "conversion"],
    parameters: [
      { name: "data", type: "array", description: "JSON array of objects to convert", required: true, items: { type: "object" } },
      { name: "delimiter", type: "string", description: "Field delimiter (default ,)", required: false },
      { name: "include_header", type: "boolean", description: "Include header row (default true)", required: false }
    ],
    execute: async (args) => {
      const data = args["data"] as Record<string, unknown>[]
      if (!Array.isArray(data) || data.length === 0) return ""

      const delimiter = (args["delimiter"] as string | undefined) ?? ","
      const include_header = (args["include_header"] as boolean | undefined) ?? true
      const headers = Object.keys(data[0] ?? {})
      const rows = data.map((row) => headers.map((h) => {
        const val = row[h]
        const str = typeof val === "object" ? JSON.stringify(val) : String(val ?? "")
        return str.includes(delimiter) || str.includes('"') || str.includes("\n")
          ? `"${str.replace(/"/g, '""')}"`
          : str
      }).join(delimiter))

      const lines = include_header ? [headers.join(delimiter), ...rows] : rows
      return lines.join("\n")
    }
  },

  // -------------------------------------------------------------------------
  // System / utility tools
  // -------------------------------------------------------------------------
  {
    name: "generate-uuid",
    description: "Generate one or more UUIDs (v4)",
    instructions: `Generate cryptographically random UUID v4 strings.

count controls how many UUIDs to generate (default 1, max 100).
Returns a plain string for count=1, or a JSON array for count>1.`,
    tags: ["utility", "data"],
    parameters: [
      { name: "count", type: "number", description: "Number of UUIDs to generate (default 1)", required: false }
    ],
    execute: async (args) => {
      const count = Math.min((args["count"] as number | undefined) ?? 1, 100)
      const uuids = Array.from({ length: count }, () => crypto.randomUUID())
      return count === 1 ? (uuids[0] ?? "") : JSON.stringify(uuids, null, 2)
    }
  },

  {
    name: "format-date",
    description: "Parse and format a date/time value into a target format",
    instructions: `Parse an input date string and reformat it.

input accepts any ISO 8601 string, Unix timestamp (number as string), or
common human-readable formats like "2024-01-15" or "Jan 15 2024".

format controls the output style:
  - "iso"        — ISO 8601 full (default): 2024-01-15T00:00:00.000Z
  - "date"       — date only: 2024-01-15
  - "time"       — time only: 14:30:00
  - "unix"       — Unix timestamp in seconds
  - "relative"   — relative to now: "3 days ago", "in 2 hours"

timezone accepts any IANA timezone string (e.g. "America/New_York"). Defaults to UTC.`,
    tags: ["utility", "data", "date"],
    parameters: [
      { name: "input", type: "string", description: "Input date string or Unix timestamp", required: true },
      { name: "format", type: "string", description: "Output format: iso | date | time | unix | relative (default iso)", required: false },
      { name: "timezone", type: "string", description: "IANA timezone (default UTC)", required: false }
    ],
    execute: async (args) => {
      const input = args["input"] as string
      const format = (args["format"] as string | undefined) ?? "iso"
      const date = Number.isNaN(Number(input)) ? new Date(input) : new Date(Number(input) * 1000)

      if (Number.isNaN(date.getTime())) {
        return `Error: could not parse date "${input}"`
      }

      switch (format) {
        case "date": return date.toISOString().split("T")[0] ?? ""
        case "time": return date.toISOString().split("T")[1]?.replace("Z", "") ?? ""
        case "unix": return String(Math.floor(date.getTime() / 1000))
        case "relative": {
          const diff = Date.now() - date.getTime()
          const abs = Math.abs(diff)
          const suffix = diff > 0 ? "ago" : "from now"
          if (abs < 60_000) return `${Math.round(abs / 1000)} seconds ${suffix}`
          if (abs < 3_600_000) return `${Math.round(abs / 60_000)} minutes ${suffix}`
          if (abs < 86_400_000) return `${Math.round(abs / 3_600_000)} hours ${suffix}`
          return `${Math.round(abs / 86_400_000)} days ${suffix}`
        }
        default: return date.toISOString()
      }
    }
  }
]
