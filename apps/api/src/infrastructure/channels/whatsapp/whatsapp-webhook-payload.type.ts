/** Minimal shape of a WhatsApp Cloud API webhook payload — only the fields this adapter reads. */
export interface WhatsAppWebhookPayload {
  readonly entry?: readonly {
    readonly changes?: readonly {
      readonly value?: {
        readonly contacts?: readonly { readonly wa_id: string; readonly profile?: { readonly name?: string } }[];
        readonly messages?: readonly WhatsAppInboundMessage[];
      };
    }[];
  }[];
}

export interface WhatsAppInboundMessage {
  readonly id: string;
  readonly from: string;
  readonly timestamp: string;
  readonly type: string;
  readonly text?: { readonly body: string };
  readonly image?: {
    readonly link?: string;
    readonly id?: string;
    readonly mime_type: string;
    readonly caption?: string;
  };
  readonly audio?: { readonly link?: string; readonly id?: string; readonly mime_type: string };
  readonly video?: {
    readonly link?: string;
    readonly id?: string;
    readonly mime_type: string;
    readonly caption?: string;
  };
  readonly document?: {
    readonly link?: string;
    readonly id?: string;
    readonly mime_type: string;
    readonly caption?: string;
  };
  readonly location?: { readonly latitude: number; readonly longitude: number; readonly name?: string };
  readonly interactive?: {
    readonly button_reply?: { readonly id: string; readonly title: string };
    readonly list_reply?: { readonly id: string; readonly title: string };
  };
}
