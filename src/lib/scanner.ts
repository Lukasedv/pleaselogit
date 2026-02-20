import { createAgentSession, DEFAULT_MODEL } from "./copilot";
import { createIssuesForUnmatchedFeedback } from "./issue-creator";
import { matchFeedbackToIssues } from "./issue-matcher";
import { prisma } from "./prisma";

interface ScanOptions {
  projectId: string;
  model?: string;
}

interface ExtractedFeedback {
  content: string;
  summary: string;
  source: string;
  sourceDetail?: string;
  sentiment: string;
  priority: string;
}

export async function runScan(options: ScanOptions) {
  const { projectId, model } = options;

  const project = await prisma.project.findUniqueOrThrow({
    where: { id: projectId },
    include: { triggers: { where: { enabled: true } } },
  });

  const scanRun = await prisma.scanRun.create({
    data: {
      projectId,
      status: "running",
      startedAt: new Date(),
    },
  });

  let totalItems = 0;

  try {
    for (const trigger of project.triggers) {
      const session = await createAgentSession({
        model: model || DEFAULT_MODEL,
        githubRepo: project.githubRepo,
      });

      try {
        const channelMap: Record<string, string> = {
          email: "emails",
          teams_chat: "Teams chat messages",
          teams_channel: "Teams channel messages",
          meeting: "meeting transcripts and notes",
        };

        const channelDesc =
          channelMap[trigger.channelType] || trigger.channelType;
        const keywordsClause = trigger.keywords
          ? ` Focus on messages containing these keywords: ${trigger.keywords}.`
          : "";

        const prompt = `Search through ${channelDesc} to find user feedback matching this query: "${trigger.query}".${keywordsClause}

Extract all actionable feedback items (bug reports, feature requests, complaints, suggestions, issues).
For each item, provide: the raw content, a concise summary, the source type ("${trigger.channelType}"), specific source detail (sender, channel name, or meeting title), sentiment, and priority.

Return the results as a JSON object with a "feedbackItems" array. If no feedback is found, return {"feedbackItems": []}.`;

        const response = await session.sendAndWait({ prompt });
        const content = response?.data?.content || "";

        const feedbackItems = parseFeedbackResponse(content);

        for (const item of feedbackItems) {
          await prisma.feedbackItem.create({
            data: {
              projectId,
              scanRunId: scanRun.id,
              source: item.source || trigger.channelType,
              sourceDetail: item.sourceDetail,
              content: item.content,
              summary: item.summary,
              sentiment: item.sentiment,
              priority: item.priority,
              status: "new",
            },
          });
          totalItems++;
        }
      } finally {
        await session.destroy();
      }
    }

    // Match feedback against existing GitHub Issues
    await matchFeedbackToIssues(scanRun.id, project.githubRepo, model);

    // Create new GitHub Issues for unmatched feedback
    await createIssuesForUnmatchedFeedback(scanRun.id, project.githubRepo, model);

    await prisma.scanRun.update({
      where: { id: scanRun.id },
      data: {
        status: "completed",
        completedAt: new Date(),
        itemsFound: totalItems,
      },
    });
  } catch (error) {
    await prisma.scanRun.update({
      where: { id: scanRun.id },
      data: {
        status: "failed",
        completedAt: new Date(),
        itemsFound: totalItems,
        error: error instanceof Error ? error.message : String(error),
      },
    });
    throw error;
  }

  return prisma.scanRun.findUniqueOrThrow({
    where: { id: scanRun.id },
    include: { feedbackItems: true },
  });
}

function parseFeedbackResponse(content: string): ExtractedFeedback[] {
  try {
    const jsonMatch = content.match(/\{[\s\S]*"feedbackItems"[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      if (Array.isArray(parsed.feedbackItems)) {
        return parsed.feedbackItems.map((item: Record<string, unknown>) => ({
          content: String(item.content || ""),
          summary: String(item.summary || ""),
          source: String(item.source || ""),
          sourceDetail: item.sourceDetail
            ? String(item.sourceDetail)
            : undefined,
          sentiment: String(item.sentiment || "neutral"),
          priority: String(item.priority || "medium"),
        }));
      }
    }
  } catch {
    // If JSON parsing fails, return empty
  }
  return [];
}
