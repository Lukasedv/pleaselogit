import { createAgentSession } from "./copilot";
import { prisma } from "./prisma";
import type { ScanLogger } from "./scan-logger";
import { sendPromptWithProgress } from "./send-with-events";

interface MatchResult {
  feedbackItemId: string;
  matched: boolean;
  githubIssueNumber?: number;
  githubIssueUrl?: string;
  confidence?: number;
}

export async function matchFeedbackToIssues(
  scanRunId: string,
  githubRepo: string,
  model?: string,
  logger?: ScanLogger
): Promise<MatchResult[]> {
  // Get unmatched feedback items from this scan
  const feedbackItems = await prisma.feedbackItem.findMany({
    where: { scanRunId, status: "new" },
  });

  if (feedbackItems.length === 0) return [];

  await logger?.info(`Matching ${feedbackItems.length} feedback item(s) against existing issues`);

  const session = await createAgentSession({
    model,
    githubRepo,
    systemPrompt: `You are a feedback deduplication agent. Your job is to compare user feedback items against existing GitHub Issues to find matches.

A match means the feedback is about the same underlying problem, bug, feature request, or concern as an existing issue.

You have access to the GitHub MCP server to search and read issues in the repository: ${githubRepo}.

When comparing:
- Focus on semantic similarity, not exact text matching
- Consider the core problem/request, not surface-level wording
- A confidence of 0.8+ means very likely the same issue
- A confidence of 0.5-0.79 means possibly related
- Below 0.5 means likely a new issue

Always respond with JSON in this format:
{
  "matches": [
    {
      "feedbackIndex": 0,
      "matched": true,
      "issueNumber": 42,
      "issueUrl": "https://github.com/owner/repo/issues/42",
      "issueTitle": "Bug: login fails",
      "confidence": 0.85,
      "reason": "Both describe the same login failure scenario"
    }
  ]
}`,
  });

  try {
    const feedbackSummaries = feedbackItems.map((item, index) => ({
      index,
      summary: item.summary || item.content.substring(0, 200),
      source: item.source,
    }));

    const prompt = `First, search for existing open issues in the GitHub repository "${githubRepo}".

Then compare each of the following feedback items against those issues:

${JSON.stringify(feedbackSummaries, null, 2)}

For each feedback item, determine if it matches an existing issue. Return the results as JSON with a "matches" array. Include ALL feedback items in the results, even if they don't match any existing issue (set matched: false for those).`;

    await logger?.info("Searching for existing issues to match against...");
    const noopLogger = { info: async () => {}, warn: async () => {}, error: async () => {}, step: async () => {}, log: async () => {} } as unknown as ScanLogger;
    const content = await sendPromptWithProgress(session, prompt, logger || noopLogger);

    const results: MatchResult[] = [];

    try {
      const jsonMatch = content.match(/\{[\s\S]*"matches"[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        if (Array.isArray(parsed.matches)) {
          for (const match of parsed.matches) {
            const feedbackItem = feedbackItems[match.feedbackIndex];
            if (!feedbackItem) continue;

            if (match.matched && match.confidence >= 0.5) {
              // Update feedback item as linked
              await prisma.feedbackItem.update({
                where: { id: feedbackItem.id },
                data: {
                  status: "linked",
                  githubIssueNumber: match.issueNumber,
                  githubIssueUrl:
                    match.issueUrl ||
                    `https://github.com/${githubRepo}/issues/${match.issueNumber}`,
                  isNewIssue: false,
                },
              });

              results.push({
                feedbackItemId: feedbackItem.id,
                matched: true,
                githubIssueNumber: match.issueNumber,
                githubIssueUrl: match.issueUrl,
                confidence: match.confidence,
              });
            } else {
              results.push({
                feedbackItemId: feedbackItem.id,
                matched: false,
              });
            }
          }
        }
      }
    } catch {
      // If parsing fails, mark all as unmatched
      for (const item of feedbackItems) {
        results.push({ feedbackItemId: item.id, matched: false });
      }
    }

    // Update scan run with match counts
    const matchedCount = results.filter((r) => r.matched).length;
    await logger?.info(`Matching complete. Found ${matchedCount} match(es)`);
    await prisma.scanRun.update({
      where: { id: scanRunId },
      data: { itemsMatched: matchedCount },
    });

    return results;
  } finally {
    await session.destroy();
  }
}
