export interface TextMessageContent {
  readonly type: 'TEXT';
  readonly text: string;
}

export interface MediaMessageContent {
  readonly type: 'IMAGE' | 'AUDIO' | 'VIDEO' | 'DOCUMENT';
  readonly mediaUrl: string;
  readonly mimeType: string;
  readonly caption?: string;
}

export interface LocationMessageContent {
  readonly type: 'LOCATION';
  readonly latitude: number;
  readonly longitude: number;
  readonly label?: string;
}

export interface InteractiveMessageContent {
  readonly type: 'INTERACTIVE';
  readonly interactiveId: string;
  readonly title: string;
}

/** A WhatsApp template the business sent; `text` is what the customer read, values already in place. */
export interface TemplateMessageContent {
  readonly type: 'TEMPLATE';
  readonly name: string;
  readonly language: string;
  /** Variable → value (`{ '1': 'Ana' }` or `{ nombre: 'Ana' }`). */
  readonly parameters: Readonly<Record<string, string>>;
  readonly text: string;
}

export interface UnsupportedMessageContent {
  readonly type: 'UNSUPPORTED';
  readonly rawType: string;
}

export type MessageContent =
  | TextMessageContent
  | MediaMessageContent
  | LocationMessageContent
  | InteractiveMessageContent
  | TemplateMessageContent
  | UnsupportedMessageContent;
