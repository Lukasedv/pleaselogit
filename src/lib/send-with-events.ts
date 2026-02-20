import type { CopilotSession } from "@github/copilot-sdk";
import { ScanLogger } from "./scan-logger";

export async function sendPromptWithProgress(
  session: CopilotSession,
  prompt: string,
  logger: ScanLogger
): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    let fullContent = "";
    let resolved = false;

    const unsubscribe = session.on((event: { type: string; data?: Record<string, unknown> }) => {
      try {
        if (event.type === "tool.execution_start" && event.data) {
          const toolName = String(event.data.toolName || event.data.name || "unknown");
          logger.info(`🔧 Using tool: ${toolName}`).catch(() => {});
        }

        if (event.type === "tool.execution_complete" && event.data) {
          const toolName = String(event.data.toolName || event.data.name || "unknown");
          logger.info(`✅ Tool completed: ${toolName}`).catch(() => {});
        }

        if (event.type === "assistant.message" && event.data) {
          fullContent = String(event.data.content || "");
        }

        if (event.type === "session.idle" && !resolved) {
          resolved = true;
          unsubscribe();
          resolve(fullContent);
        }

        if (event.type === "session.error" && event.data) {
          if (!resolved) {
            resolved = true;
            unsubscribe();
            reject(new Error(String(event.data.message || event.data.error || "Session error")));
          }
        }
      } catch {
        // Don't let event handler errors crash the scan
      }
    });

    session.send({ prompt }).catch((err) => {
      if (!resolved) {
        resolved = true;
        unsubscribe();
        reject(err);
      }
    });
  });
}
