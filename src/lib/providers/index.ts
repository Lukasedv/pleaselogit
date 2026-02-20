import type { FeedbackChannelProvider } from "./feedback-channel";
import { WorkIQChannel } from "./workiq-channel";
import type { IssueTrackerProvider } from "./issue-tracker";
import { GitHubIssueTracker } from "./github-issue-tracker";

const providers = new Map<string, FeedbackChannelProvider>();

// Register built-in providers
providers.set("workiq", new WorkIQChannel());

export function getChannelProvider(id: string): FeedbackChannelProvider | undefined {
  return providers.get(id);
}

export function getAllChannelProviders(): FeedbackChannelProvider[] {
  return Array.from(providers.values());
}

export function registerChannelProvider(provider: FeedbackChannelProvider): void {
  providers.set(provider.id, provider);
}

export type { FeedbackChannelProvider, FeedbackQuery, RawFeedbackItem } from "./feedback-channel";

const issueTrackers = new Map<string, IssueTrackerProvider>();
issueTrackers.set("github", new GitHubIssueTracker());

export function getIssueTracker(id: string): IssueTrackerProvider | undefined {
  return issueTrackers.get(id);
}

export function getAllIssueTrackers(): IssueTrackerProvider[] {
  return Array.from(issueTrackers.values());
}

export function registerIssueTracker(provider: IssueTrackerProvider): void {
  issueTrackers.set(provider.id, provider);
}

export type { IssueTrackerProvider, Issue, CreateIssueInput, IssueSearchQuery } from "./issue-tracker";
