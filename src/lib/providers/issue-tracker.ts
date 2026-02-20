/**
 * Abstraction for issue tracking systems.
 * Implement this interface to add new issue trackers (Jira, Linear, Azure DevOps, etc.)
 */

export interface Issue {
  id: string;
  number: number;
  title: string;
  body: string;
  state: "open" | "closed";
  url: string;
  labels: string[];
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateIssueInput {
  title: string;
  body: string;
  labels?: string[];
  priority?: string;
  assignee?: string;
}

export interface IssueSearchQuery {
  state?: "open" | "closed" | "all";
  labels?: string[];
  search?: string;
  limit?: number;
}

export interface IssueTrackerProvider {
  /** Unique identifier for this provider */
  readonly id: string;

  /** Display name */
  readonly name: string;

  /** List issues matching the query */
  listIssues(repo: string, query?: IssueSearchQuery): Promise<Issue[]>;

  /** Create a new issue */
  createIssue(repo: string, input: CreateIssueInput): Promise<Issue>;

  /** Get a single issue by number */
  getIssue(repo: string, issueNumber: number): Promise<Issue | null>;

  /** Check if the provider is available/configured */
  isAvailable(): Promise<boolean>;
}
