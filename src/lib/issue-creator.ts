import { createAgentSession } from "./copilot";
import { prisma } from "./prisma";
import type { ScanLogger } from "./scan-logger";
import { sendPromptWithProgress } from "./send-with-events";

interface CreatedIssue {
  feedbackItemId: string;
  issueNumber: number;
  issueUrl: string;
  issueTitle: string;
}

export async function createIssuesForUnmatchedFeedback(
  scanRunId: string,
  githubRepo: string,
  model?: string,
  logger?: ScanLogger
): Promise<CreatedIssue[]> {
  // Get feedback items that are still "new" (unmatched)
  const unmatchedItems = await prisma.feedbackItem.findMany({
    where: { scanRunId, status: "new" },
  });

  if (unmatchedItems.length === 0) return [];

  await logger?.info(`Creating issues for ${unmatchedItems.length} unmatched feedback item(s)`);

  const session = await createAgentSession({
    model,
    githubRepo,
    systemPrompt: `You are a GitHub Issue creation agent. Your job is to create well-structured GitHub Issues from user feedback.

You have access to the GitHub MCP server to create issues in the repository: ${githubRepo}.

For each feedback item you receive:
1. Create a clear, descriptive issue title
2. Write a well-structured issue body that includes:
   - Summary of the feedback
   - Original feedback source (email, Teams, etc.)
   - Any relevant details
   - A "Source" section noting this was auto-created from user feedback
3. Add labels: "feedback" and appropriate priority/type labels

After creating each issue, report the issue number and URL.

Respond with JSON:
{
  "createdIssues": [
    {
      "feedbackIndex": 0,
      "issueNumber": 123,
      "issueUrl": "https://github.com/${githubRepo}/issues/123",
      "issueTitle": "The issue title"
    }
  ]
}`,
  });

  try {
    const feedbackSummaries = unmatchedItems.map((item, index) => ({
      index,
      summary: item.summary || item.content.substring(0, 300),
      content: item.content.substring(0, 500),
      source: item.source,
      sourceDetail: item.sourceDetail,
      sentiment: item.sentiment,
      priority: item.priority,
    }));

    const prompt = `Create GitHub Issues in the repository "${githubRepo}" for each of the following feedback items that don't have existing issues:

${JSON.stringify(feedbackSummaries, null, 2)}

For each item:
1. Create the issue using the GitHub MCP tools (use create_issue or similar)
2. Set appropriate labels based on sentiment and priority
3. Report back the created issue details

Create ALL issues and return the results as JSON with a "createdIssues" array.`;

    await logger?.info("Sending issue creation request to AI agent...");
    const noopLogger = { info: async () => {}, warn: async () => {}, error: async () => {}, step: async () => {}, log: async () => {} } as unknown as ScanLogger;
    const content = await sendPromptWithProgress(session, prompt, logger || noopLogger);

    const results: CreatedIssue[] = [];

    try {
      const jsonMatch = content.match(/\{[\s\S]*"createdIssues"[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        if (Array.isArray(parsed.createdIssues)) {
          for (const created of parsed.createdIssues) {
            const feedbackItem = unmatchedItems[created.feedbackIndex];
            if (!feedbackItem) continue;

            await prisma.feedbackItem.update({
              where: { id: feedbackItem.id },
              data: {
                status: "linked",
                githubIssueNumber: created.issueNumber,
                githubIssueUrl:
                  created.issueUrl ||
                  `https://github.com/${githubRepo}/issues/${created.issueNumber}`,
                isNewIssue: true,
              },
            });

            results.push({
              feedbackItemId: feedbackItem.id,
              issueNumber: created.issueNumber,
              issueUrl: created.issueUrl,
              issueTitle: created.issueTitle,
            });
          }
        }
      }
    } catch {
      // JSON parsing failed
    }

    // Update scan run with new issue count
    await logger?.info(`Created ${results.length} new GitHub issue(s)`);
    await prisma.scanRun.update({
      where: { id: scanRunId },
      data: { itemsNew: results.length },
    });

    return results;
  } finally {
    await session.destroy();
  }
}
