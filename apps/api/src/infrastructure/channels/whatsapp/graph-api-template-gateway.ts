import { Injectable } from '@nestjs/common';
import {
  ChannelDeliveryError,
  templateVariables,
  type MessageTemplate,
  type MessageTemplateCategory,
  type WhatsAppTemplatePort,
} from '../../../domain';
import { isRetryableGraphApiStatus } from '../shared/graph-api-error.util';
import { GRAPH_API_BASE_URL } from '../shared/graph-api.constant';

const TIMEOUT_MS = 10_000;
const PAGE_SIZE = 100;
const MAX_PAGES = 5;
const FIELDS = 'name,language,category,components';
/** Buttons the portal can show and send without asking anything: the rest need data per message. */
const FIXED_BUTTONS = new Set(['QUICK_REPLY', 'URL', 'PHONE_NUMBER']);

interface MetaButton {
  readonly type?: string;
  readonly text?: string;
  readonly url?: string;
}

interface MetaComponent {
  readonly type?: string;
  readonly format?: string;
  readonly text?: string;
  readonly buttons?: readonly MetaButton[];
}

interface MetaTemplate {
  readonly name?: string;
  readonly language?: string;
  readonly category?: string;
  readonly components?: readonly MetaComponent[];
}

interface MetaPage {
  readonly data?: readonly MetaTemplate[];
  readonly paging?: { readonly next?: string };
}

/** Reads the approved templates of a WhatsApp business account from the Graph API. */
@Injectable()
export class GraphApiTemplateGateway implements WhatsAppTemplatePort {
  async listApproved(credentials: Readonly<Record<string, string>>): Promise<MessageTemplate[]> {
    const accessToken = credentials.accessToken ?? '';
    const query = new URLSearchParams({ status: 'APPROVED', fields: FIELDS, limit: String(PAGE_SIZE) });
    let url: string | undefined =
      `${GRAPH_API_BASE_URL}/${encodeURIComponent(credentials.businessAccountId ?? '')}/message_templates?${query.toString()}`;
    const templates: MessageTemplate[] = [];
    for (let page = 0; url !== undefined && page < MAX_PAGES; page++) {
      const body = await this.fetchPage(url, accessToken);
      templates.push(...(body.data ?? []).map(toMessageTemplate));
      url = body.paging?.next;
    }
    return templates;
  }

  private async fetchPage(url: string, accessToken: string): Promise<MetaPage> {
    let response: Response;
    try {
      response = await fetch(url, {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new ChannelDeliveryError(redact(`Could not reach Meta: ${message}`, accessToken), true);
    }
    if (!response.ok) {
      const detail = redact(await response.text(), accessToken);
      throw new ChannelDeliveryError(
        `Reading WhatsApp templates failed: HTTP ${response.status} — ${detail}`,
        isRetryableGraphApiStatus(response.status),
      );
    }
    return (await response.json()) as MetaPage;
  }
}

function toMessageTemplate(meta: MetaTemplate): MessageTemplate {
  const components = meta.components ?? [];
  const header = components.find((component) => component.type === 'HEADER');
  const body = components.find((component) => component.type === 'BODY')?.text ?? '';
  const footer = components.find((component) => component.type === 'FOOTER')?.text ?? null;
  const buttons = components.find((component) => component.type === 'BUTTONS')?.buttons ?? [];
  const category = toCategory(meta.category);

  const headerText = header?.format === 'TEXT' ? (header.text ?? '') : null;
  const supported =
    category !== 'AUTHENTICATION' &&
    !components.some((component) => component.type === 'CAROUSEL') &&
    (header === undefined || (headerText !== null && templateVariables(headerText).length === 0)) &&
    buttons.every((button) => FIXED_BUTTONS.has(button.type ?? '') && !(button.url ?? '').includes('{{'));

  return {
    name: meta.name ?? '',
    language: meta.language ?? '',
    category,
    header: headerText,
    body,
    footer,
    buttons: buttons.map((button) => button.text ?? ''),
    variables: templateVariables(body),
    supported,
  };
}

function toCategory(category: string | undefined): MessageTemplateCategory {
  return category === 'MARKETING' || category === 'AUTHENTICATION' ? category : 'UTILITY';
}

function redact(text: string, secret: string): string {
  return secret ? text.split(secret).join('••••') : text;
}
