/** A conversation to summarize in the background (after a hand-off). */
export interface SummaryJob {
  readonly tenantId: string;
  readonly conversationId: string;
}

export interface SummaryQueuePort {
  enqueue(job: SummaryJob): Promise<void>;
}
