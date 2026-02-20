/*
  Warnings:

  - You are about to drop the column `keywords` on the `Trigger` table. All the data in the column will be lost.
  - You are about to drop the column `query` on the `Trigger` table. All the data in the column will be lost.
  - Added the required column `label` to the `Trigger` table without a default value. This is not possible if the table is not empty.
  - Added the required column `prompt` to the `Trigger` table without a default value. This is not possible if the table is not empty.

*/
-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Trigger" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "projectId" TEXT NOT NULL,
    "channelType" TEXT NOT NULL,
    "label" TEXT NOT NULL DEFAULT '',
    "prompt" TEXT NOT NULL DEFAULT '',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Trigger_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Trigger" ("channelType", "createdAt", "enabled", "id", "projectId", "updatedAt", "label", "prompt")
  SELECT "channelType", "createdAt", "enabled", "id", "projectId", "updatedAt",
    "query",
    'Search through ' ||
      CASE "channelType"
        WHEN 'email' THEN 'emails'
        WHEN 'teams_chat' THEN 'Teams chat messages'
        WHEN 'teams_channel' THEN 'Teams channel messages'
        WHEN 'meeting' THEN 'meeting transcripts and notes'
        ELSE "channelType"
      END ||
    ' to find user feedback matching this query: "' || "query" || '".' ||
    CASE WHEN "keywords" IS NOT NULL AND "keywords" != '' THEN ' Focus on messages containing these keywords: ' || "keywords" || '.' ELSE '' END
  FROM "Trigger";
DROP TABLE "Trigger";
ALTER TABLE "new_Trigger" RENAME TO "Trigger";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
