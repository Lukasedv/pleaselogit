/**
 * Abstraction for feedback input channels.
 * Implement this interface to add new feedback sources (Slack, Discord, etc.)
 */

export interface FeedbackQuery {
  channelType: string;
  query: string;
  keywords?: string;
  since?: Date;
}

export interface RawFeedbackItem {
  content: string;
  source: string;
  sourceDetail?: string;
  author?: string;
  timestamp?: Date;
  metadata?: Record<string, unknown>;
}

export interface FeedbackChannelProvider {
  /** Unique identifier for this provider */
  readonly id: string;

  /** Display name */
  readonly name: string;

  /** Supported channel types */
  readonly supportedChannelTypes: string[];

  /** Query the channel for feedback */
  queryFeedback(query: FeedbackQuery): Promise<RawFeedbackItem[]>;

  /** Check if the provider is available/configured */
  isAvailable(): Promise<boolean>;
}
