import { CopilotClient } from "@github/copilot-sdk";

const DEFAULT_MODEL = "claude-sonnet-4.6";

let clientInstance: CopilotClient | null = null;
let clientStarting: Promise<void> | null = null;

export async function getCopilotClient(): Promise<CopilotClient> {
  if (clientInstance) return clientInstance;

  if (clientStarting) {
    await clientStarting;
    return clientInstance!;
  }

  clientInstance = new CopilotClient({
    autoStart: false,
  });

  clientStarting = clientInstance.start();
  await clientStarting;
  clientStarting = null;

  return clientInstance;
}

export interface CreateSessionOptions {
  model?: string;
  githubRepo?: string;
  systemPrompt?: string;
}

export async function createAgentSession(options: CreateSessionOptions = {}) {
  const client = await getCopilotClient();
  const model = options.model || DEFAULT_MODEL;

  const session = await client.createSession({
    model,
    streaming: true,
    mcpServers: {
      workiq: {
        type: "local",
        command: "npx",
        args: ["-y", "@microsoft/workiq", "mcp"],
        tools: ["*"],
      },
      github: {
        type: "http",
        url: "https://api.githubcopilot.com/mcp/",
        tools: ["*"],
      },
    },
    systemMessage: {
      content: options.systemPrompt || getDefaultSystemPrompt(options.githubRepo),
    },
  });

  return session;
}

function getDefaultSystemPrompt(githubRepo?: string): string {
  return `You are a feedback intelligence agent for the PleaseLogIt platform.

Your job is to:
1. Query Microsoft 365 data (emails, Teams chats, Teams channels, meetings) using WorkIQ to find user feedback about software products.
2. Extract and classify feedback items with sentiment (positive/negative/neutral/mixed) and priority (low/medium/high/critical).
3. Compare discovered feedback against existing GitHub Issues to find duplicates.
4. Create new GitHub Issues for unmatched feedback items.

When extracting feedback:
- Focus on actionable feedback: bug reports, feature requests, complaints, suggestions
- Ignore general conversation that isn't product feedback
- Provide a concise summary for each feedback item
- Classify sentiment and priority accurately

When matching against existing issues:
- Compare by semantic similarity of the feedback content vs issue title and body
- A match means the feedback is about the same underlying problem or request
- Report your confidence level for each match

When creating new issues:
- Use a clear, descriptive title
- Include the original feedback source and content in the body
- Add appropriate labels: "feedback", and sentiment/priority labels
- Reference the source (email, Teams chat, etc.)

${githubRepo ? `Target GitHub repository: ${githubRepo}` : ""}

IMPORTANT: Always respond with structured JSON when asked for feedback extraction results. Use this format:
{
  "feedbackItems": [
    {
      "content": "the raw feedback text",
      "summary": "concise summary",
      "source": "email|teams_chat|teams_channel|meeting",
      "sourceDetail": "specific channel/subject/meeting name",
      "sentiment": "positive|negative|neutral|mixed",
      "priority": "low|medium|high|critical"
    }
  ]
}`;
}

export async function stopCopilotClient(): Promise<void> {
  if (clientInstance) {
    await clientInstance.stop();
    clientInstance = null;
  }
}

export { DEFAULT_MODEL };
