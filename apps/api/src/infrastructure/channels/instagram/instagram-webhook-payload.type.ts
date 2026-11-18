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
    readonly text?: string;
    readonly attachments?: readonly {
      readonly type: string;
      readonly payload?: { readonly url?: string };
    }[];
  };
}
