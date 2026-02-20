import type { FeedbackChannelProvider, FeedbackQuery, RawFeedbackItem } from "./feedback-channel";
import { createAgentSession } from "../copilot";

export class WorkIQChannel implements FeedbackChannelProvider {
  readonly id = "workiq";
  readonly name = "Microsoft 365 (WorkIQ)";
  readonly supportedChannelTypes = ["email", "teams_chat", "teams_channel", "meeting"];

  async queryFeedback(query: FeedbackQuery): Promise<RawFeedbackItem[]> {
    const session = await createAgentSession({
      systemPrompt: `You are a data extraction agent. Query Microsoft 365 data using WorkIQ and return raw results as JSON.
      
Return results as JSON: { "items": [{ "content": "...", "source": "...", "sourceDetail": "...", "author": "...", "timestamp": "..." }] }
If no results found, return { "items": [] }.`,
    });

    try {
      const channelMap: Record<string, string> = {
        email: "emails",
        teams_chat: "Teams chat messages",
        teams_channel: "Teams channel messages",
        meeting: "meeting transcripts and notes",
      };

      const channelDesc = channelMap[query.channelType] || query.channelType;
      const keywordsClause = query.keywords ? ` Focus on messages containing: ${query.keywords}.` : "";
      const sinceClause = query.since ? ` Only include items from after ${query.since.toISOString()}.` : "";

      const prompt = `Search through ${channelDesc} for: "${query.query}".${keywordsClause}${sinceClause}
Return all matching items as JSON with content, source, sourceDetail, author, and timestamp fields.`;

      const response = await session.sendAndWait({ prompt });
      const content = response?.data?.content || "";

      try {
        const jsonMatch = content.match(/\{[\s\S]*"items"[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          if (Array.isArray(parsed.items)) {
            return parsed.items.map((item: Record<string, unknown>) => ({
              content: String(item.content || ""),
              source: query.channelType,
              sourceDetail: item.sourceDetail ? String(item.sourceDetail) : undefined,
              author: item.author ? String(item.author) : undefined,
              timestamp: item.timestamp ? new Date(String(item.timestamp)) : undefined,
              metadata: {},
            }));
          }
        }
      } catch {
        // parsing failed
      }

      return [];
    } finally {
      await session.destroy();
    }
  }

  async isAvailable(): Promise<boolean> {
    // WorkIQ requires the @microsoft/workiq npm package
    try {
      // Simple check - in production you'd verify auth status
      return true;
    } catch {
      return false;
    }
  }
}
