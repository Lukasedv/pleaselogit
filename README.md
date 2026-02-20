# PleaseLogIt

**Feedback intelligence platform** — automatically discovers user feedback from Microsoft 365 channels, de-duplicates against existing GitHub Issues, and creates new issues for untracked feedback.

Built with the [GitHub Copilot SDK](https://github.com/github/copilot-sdk) and [Microsoft WorkIQ MCP](https://github.com/microsoft/work-iq-mcp).

## What It Does

PleaseLogIt connects to your M365 environment (emails, Teams chats, Teams channels, meetings) to find user feedback about your products. An AI agent then:

1. **Extracts** actionable feedback items (bug reports, feature requests, complaints, suggestions)
2. **Classifies** each item with sentiment and priority
3. **Matches** feedback against existing GitHub Issues to find duplicates
4. **Creates** new GitHub Issues for unmatched feedback — automatically

All with real-time progress logging so you can see exactly what the agent is doing.

## Architecture

```
┌──────────────────────────────────────────────────────────┐
│  Next.js Web App (UI + API Routes)                       │
│  ├── Projects & Scan Targets management                  │
│  ├── Scan execution with live progress logs              │
│  └── Feedback dashboard with issue linking               │
├──────────────────────────────────────────────────────────┤
│  AI Agent (GitHub Copilot SDK)                           │
│  ├── MCP Server: WorkIQ — queries M365 data              │
│  ├── MCP Server: GitHub — reads/creates issues           │
│  └── Model: claude-sonnet-4.6 (configurable)             │
├──────────────────────────────────────────────────────────┤
│  SQLite + Prisma ORM                                     │
│  └── Projects, Triggers, ScanRuns, FeedbackItems, Logs   │
└──────────────────────────────────────────────────────────┘
```

## Prerequisites

- **Node.js** 18+
- **GitHub Copilot CLI** installed and authenticated ([Installation guide](https://docs.github.com/en/copilot/how-tos/set-up/install-copilot-cli))
- **GitHub Copilot subscription** (or BYOK configuration)
- **Microsoft 365** access with [WorkIQ admin consent](https://github.com/microsoft/work-iq-mcp/blob/main/ADMIN-INSTRUCTIONS.md) configured for your tenant

## Getting Started

### 1. Clone and install

```bash
git clone https://github.com/Lukasedv/pleaselogit.git
cd pleaselogit
npm install
```

### 2. Set up the database

```bash
npx prisma migrate dev
```

This creates a local SQLite database (`prisma/dev.db`).

### 3. Run the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### 4. Configure a project

1. Go to **Projects** → **New Project**
2. Enter a name and the GitHub repository (`owner/repo`) where issues should be tracked
3. Add **Scan Targets** — configure which M365 channels to search and what queries to run
4. Click **Run Scan** to start the AI agent

## How Scanning Works

When you trigger a scan, the following pipeline executes:

```
For each enabled Scan Target:
  1. Create a Copilot SDK session with WorkIQ + GitHub MCP servers
  2. Send a natural language query to WorkIQ (e.g. "find feedback about login bugs in emails")
  3. AI agent extracts and classifies feedback items from M365 data
  4. Store results in database

After all targets are scanned:
  5. AI agent fetches existing GitHub Issues from the configured repo
  6. Semantic matching: compare each feedback item against existing issues
  7. Link matched feedback to existing issues
  8. Create new GitHub Issues for unmatched feedback items
```

Progress is logged in real-time — you can see tool invocations, step transitions, and results as they happen.

## Scan Target Types

| Channel Type | What It Searches | Example Query |
|---|---|---|
| 📧 **Email** | Outlook emails | "Find feedback about our mobile app from the last week" |
| 💬 **Teams Chat** | Teams 1:1 and group chats | "Bug reports mentioned in engineering team chats" |
| 📢 **Teams Channel** | Teams channel messages | "User complaints in the #support channel" |
| 🎤 **Meeting** | Meeting transcripts and notes | "Feature requests discussed in product review meetings" |

## Project Structure

```
src/
├── app/                          # Next.js App Router
│   ├── api/                      # API routes
│   │   ├── projects/             # Projects CRUD + scan + feedback
│   │   ├── scans/                # Global scan runs listing
│   │   └── settings/             # App settings
│   ├── projects/                 # Project management UI
│   │   └── [id]/
│   │       ├── page.tsx          # Project detail + scan targets + scan runner
│   │       └── feedback/         # Feedback dashboard
│   ├── scans/                    # Global scans view
│   └── settings/                 # Settings page
├── lib/
│   ├── copilot.ts                # CopilotClient singleton + session factory
│   ├── scanner.ts                # Scan orchestration pipeline
│   ├── issue-matcher.ts          # Semantic matching against GitHub Issues
│   ├── issue-creator.ts          # Auto-create GitHub Issues
│   ├── send-with-events.ts       # Event-based prompt sending (no timeout)
│   ├── scan-logger.ts            # Real-time scan progress logging
│   ├── prisma.ts                 # Prisma client singleton
│   └── providers/                # Extensibility interfaces
│       ├── feedback-channel.ts   # FeedbackChannelProvider interface
│       ├── workiq-channel.ts     # WorkIQ implementation
│       ├── issue-tracker.ts      # IssueTrackerProvider interface
│       ├── github-issue-tracker.ts # GitHub Issues implementation
│       └── index.ts              # Provider registry
└── prisma/
    └── schema.prisma             # Database schema
```

## Configuration

### Model Selection

Go to **Settings** to change the default AI model. Supported models:

- `claude-sonnet-4.6` (default)
- `claude-sonnet-4.5`
- `claude-haiku-4.5`
- `claude-opus-4.6`
- `gpt-5`
- `gpt-4.1`

### GitHub Authentication

By default, PleaseLogIt uses the authenticated user from the Copilot CLI (`copilot` must be logged in). You can optionally provide a GitHub personal access token in **Settings** to override this.

### WorkIQ / M365 Authentication

WorkIQ handles M365 authentication via browser-based sign-in. Your tenant admin must grant consent for WorkIQ to access M365 data. See the [WorkIQ Admin Instructions](https://github.com/microsoft/work-iq-mcp/blob/main/ADMIN-INSTRUCTIONS.md).

## Extensibility

PleaseLogIt is designed to support additional input channels and issue trackers through provider interfaces.

### Adding a new input channel (e.g. Slack)

Implement the `FeedbackChannelProvider` interface in `src/lib/providers/feedback-channel.ts`:

```typescript
import type { FeedbackChannelProvider, FeedbackQuery, RawFeedbackItem } from "./feedback-channel";

export class SlackChannel implements FeedbackChannelProvider {
  readonly id = "slack";
  readonly name = "Slack";
  readonly supportedChannelTypes = ["slack_channel", "slack_dm"];

  async queryFeedback(query: FeedbackQuery): Promise<RawFeedbackItem[]> {
    // Your Slack API integration here
  }

  async isAvailable(): Promise<boolean> {
    return true;
  }
}
```

Then register it in `src/lib/providers/index.ts`.

### Adding a new issue tracker (e.g. Jira)

Implement the `IssueTrackerProvider` interface in `src/lib/providers/issue-tracker.ts`:

```typescript
import type { IssueTrackerProvider, Issue, CreateIssueInput } from "./issue-tracker";

export class JiraIssueTracker implements IssueTrackerProvider {
  readonly id = "jira";
  readonly name = "Jira";

  async listIssues(project: string, query?: IssueSearchQuery): Promise<Issue[]> { /* ... */ }
  async createIssue(project: string, input: CreateIssueInput): Promise<Issue> { /* ... */ }
  async getIssue(project: string, issueNumber: number): Promise<Issue | null> { /* ... */ }
  async isAvailable(): Promise<boolean> { return true; }
}
```

## Tech Stack

- **[Next.js](https://nextjs.org)** — Full-stack React framework (App Router)
- **[GitHub Copilot SDK](https://github.com/github/copilot-sdk)** — AI agent runtime with MCP server support
- **[Microsoft WorkIQ](https://github.com/microsoft/work-iq-mcp)** — M365 data access via MCP
- **[Prisma](https://www.prisma.io)** — Type-safe ORM with SQLite
- **[Tailwind CSS](https://tailwindcss.com)** — Utility-first styling
- **[Zod](https://zod.dev)** — Schema validation

## License

MIT
