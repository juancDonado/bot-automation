/** Minimal shape of an Instagram (Messenger Platform) webhook payload — only the fields this adapter reads. */
export interface InstagramWebhookPayload {
  readonly entry?: readonly {
    readonly messaging?: readonly InstagramMessagingEvent[];
  }[];
}

export interface InstagramMessagingEvent {
  readonly sender: { readonly id: string };
  readonly recipient: { readonly id: string };
  readonly timestamp: number;
  readonly message?: {
    readonly mid: string;
    /** Set on the copy Meta sends of a message the business itself sent (bot or Instagram app). */
    readonly is_echo?: boolean;
    readonly text?: string;
    readonly attachments?: readonly {
      readonly type: string;
      readonly payload?: { readonly url?: string };
    }[];
  };
}
