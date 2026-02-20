import type { IssueTrackerProvider, Issue, CreateIssueInput, IssueSearchQuery } from "./issue-tracker";
import { createAgentSession } from "../copilot";

export class GitHubIssueTracker implements IssueTrackerProvider {
  readonly id = "github";
  readonly name = "GitHub Issues";

  async listIssues(repo: string, query?: IssueSearchQuery): Promise<Issue[]> {
    const session = await createAgentSession({
      githubRepo: repo,
      systemPrompt: `You are a GitHub API agent. Use the GitHub MCP server to interact with GitHub.
Return results as JSON: { "issues": [{ "id": "...", "number": N, "title": "...", "body": "...", "state": "open|closed", "url": "...", "labels": [...], "createdAt": "...", "updatedAt": "..." }] }`,
    });

    try {
      const stateFilter = query?.state || "open";
      const labelFilter = query?.labels?.length ? ` with labels: ${query.labels.join(", ")}` : "";
      const searchFilter = query?.search ? ` matching: "${query.search}"` : "";
      const limitClause = query?.limit ? ` (limit ${query.limit})` : " (limit 30)";

      const prompt = `List ${stateFilter} issues in ${repo}${labelFilter}${searchFilter}${limitClause}. Return as JSON.`;
      const response = await session.sendAndWait({ prompt });
      const content = response?.data?.content || "";

      const jsonMatch = content.match(/\{[\s\S]*"issues"[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        if (Array.isArray(parsed.issues)) {
          return parsed.issues.map((i: Record<string, unknown>) => ({
            id: String(i.id || i.number),
            number: Number(i.number),
            title: String(i.title || ""),
            body: String(i.body || ""),
            state: i.state === "closed" ? "closed" : "open",
            url: String(i.url || `https://github.com/${repo}/issues/${i.number}`),
            labels: Array.isArray(i.labels) ? i.labels.map(String) : [],
            createdAt: new Date(String(i.createdAt || new Date())),
            updatedAt: new Date(String(i.updatedAt || new Date())),
          }));
        }
      }
      return [];
    } finally {
      await session.destroy();
    }
  }

  async createIssue(repo: string, input: CreateIssueInput): Promise<Issue> {
    const session = await createAgentSession({
      githubRepo: repo,
      systemPrompt: `You are a GitHub API agent. Use the GitHub MCP server to create issues.
After creating, return JSON: { "issue": { "id": "...", "number": N, "title": "...", "body": "...", "state": "open", "url": "...", "labels": [...], "createdAt": "...", "updatedAt": "..." } }`,
    });

    try {
      const labels = input.labels?.length ? `Labels: ${input.labels.join(", ")}` : "";
      const prompt = `Create a new issue in ${repo}:
Title: ${input.title}
Body: ${input.body}
${labels}
Return the created issue as JSON.`;

      const response = await session.sendAndWait({ prompt });
      const content = response?.data?.content || "";

      const jsonMatch = content.match(/\{[\s\S]*"issue"[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        const i = parsed.issue;
        return {
          id: String(i.id || i.number),
          number: Number(i.number),
          title: String(i.title || input.title),
          body: String(i.body || input.body),
          state: "open",
          url: String(i.url || `https://github.com/${repo}/issues/${i.number}`),
          labels: Array.isArray(i.labels) ? i.labels.map(String) : [],
          createdAt: new Date(),
          updatedAt: new Date(),
        };
      }
      throw new Error("Failed to parse created issue response");
    } finally {
      await session.destroy();
    }
  }

  async getIssue(repo: string, issueNumber: number): Promise<Issue | null> {
    const session = await createAgentSession({
      githubRepo: repo,
      systemPrompt: `You are a GitHub API agent. Use the GitHub MCP server to fetch issue details.
Return JSON: { "issue": { "id": "...", "number": N, "title": "...", "body": "...", "state": "open|closed", "url": "...", "labels": [...], "createdAt": "...", "updatedAt": "..." } }`,
    });

    try {
      const prompt = `Get issue #${issueNumber} from ${repo}. Return as JSON.`;
      const response = await session.sendAndWait({ prompt });
      const content = response?.data?.content || "";

      const jsonMatch = content.match(/\{[\s\S]*"issue"[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        const i = parsed.issue;
        return {
          id: String(i.id || i.number),
          number: Number(i.number),
          title: String(i.title || ""),
          body: String(i.body || ""),
          state: i.state === "closed" ? "closed" : "open",
          url: String(i.url || `https://github.com/${repo}/issues/${issueNumber}`),
          labels: Array.isArray(i.labels) ? i.labels.map(String) : [],
          createdAt: new Date(String(i.createdAt || new Date())),
          updatedAt: new Date(String(i.updatedAt || new Date())),
        };
      }
      return null;
    } finally {
      await session.destroy();
    }
  }

  async isAvailable(): Promise<boolean> {
    return true;
  }
}
