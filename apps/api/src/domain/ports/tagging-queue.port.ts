/** A conversation to classify with the company's tags (auto-tagging). */
export interface TaggingJob {
  readonly tenantId: string;
  readonly conversationId: string;
}

export interface TaggingQueuePort {
  /** Classifies once the conversation has been quiet for AUTO_TAG_SILENCE_MS; each call pushes it back. */
  afterSilence(job: TaggingJob): Promise<void>;
  /** Classifies as soon as a worker is free (existing conversations, on demand). */
  now(job: TaggingJob): Promise<void>;
}
