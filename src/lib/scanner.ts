import { createAgentSession, DEFAULT_MODEL } from "./copilot";
import { createIssuesForUnmatchedFeedback } from "./issue-creator";
import { matchFeedbackToIssues } from "./issue-matcher";
import { prisma } from "./prisma";
import { ScanLogger } from "./scan-logger";
import { sendPromptWithProgress } from "./send-with-events";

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
      currentStep: "Initializing scan",
    },
  });

  const logger = new ScanLogger(scanRun.id);
  await logger.info(`Starting scan for project: ${project.name}`);
  await logger.info(`Found ${project.triggers.length} enabled scan target(s)`);

  let totalItems = 0;

  try {
    for (let i = 0; i < project.triggers.length; i++) {
      const trigger = project.triggers[i];
      const triggerLabel = `${trigger.channelType} scan target ${i + 1}/${project.triggers.length}`;

      await logger.step(`Querying ${triggerLabel}`);
      await logger.info(`Query: "${trigger.query}"`);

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

        await logger.info("Sending query to AI agent...");
        const content = await sendPromptWithProgress(session, prompt, logger);

        const feedbackItems = parseFeedbackResponse(content);
        await logger.info(`Extracted ${feedbackItems.length} feedback item(s) from ${triggerLabel}`);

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

        await prisma.scanRun.update({
          where: { id: scanRun.id },
          data: { itemsFound: totalItems },
        });
      } finally {
        await session.destroy();
      }
    }

    // Match feedback against existing GitHub Issues
    await logger.step("Matching feedback against existing GitHub Issues");
    await matchFeedbackToIssues(scanRun.id, project.githubRepo, model, logger);

    // Create new GitHub Issues for unmatched feedback
    await logger.step("Creating GitHub Issues for new feedback");
    await createIssuesForUnmatchedFeedback(scanRun.id, project.githubRepo, model, logger);

    await logger.step("Scan complete");
    await logger.info(`Scan finished: ${totalItems} items found`);

    await prisma.scanRun.update({
      where: { id: scanRun.id },
      data: {
        status: "completed",
        completedAt: new Date(),
        itemsFound: totalItems,
        currentStep: null,
      },
    });
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    await logger.error(`Scan failed: ${errorMsg}`);

    await prisma.scanRun.update({
      where: { id: scanRun.id },
      data: {
        status: "failed",
        completedAt: new Date(),
        itemsFound: totalItems,
        error: errorMsg,
        currentStep: null,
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
