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

export interface UnsupportedMessageContent {
  readonly type: 'UNSUPPORTED';
  readonly rawType: string;
}

export type MessageContent =
  | TextMessageContent
  | MediaMessageContent
  | LocationMessageContent
  | InteractiveMessageContent
  | UnsupportedMessageContent;
