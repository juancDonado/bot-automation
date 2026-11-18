import { Injectable } from '@nestjs/common';
import type { ChannelConnectionResult, ChannelConnectionTesterPort } from '../../../domain';
import { ChannelType } from '../../../domain';
import { GRAPH_API_BASE_URL } from './graph-api.constant';

const TIMEOUT_MS = 10_000;

/** Reads the channel's own Graph object (`?fields=id`): proves the token works for that id. */
@Injectable()
export class GraphApiConnectionTester implements ChannelConnectionTesterPort {
  async test(channel: ChannelType, credentials: Readonly<Record<string, string>>): Promise<ChannelConnectionResult> {
    const accessToken = credentials.accessToken ?? '';
    const objectId = channel === ChannelType.WHATSAPP ? credentials.phoneNumberId : 'me';
    try {
      const response = await fetch(`${GRAPH_API_BASE_URL}/${objectId}?fields=id`, {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (response.ok) return { ok: true };
      return { ok: false, reason: redact(await graphErrorMessage(response), accessToken) };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return { ok: false, reason: redact(`Could not reach Meta: ${message}`, accessToken) };
    }
  }
}

async function graphErrorMessage(response: Response): Promise<string> {
  const body = await response.text();
  try {
    const message = (JSON.parse(body) as { error?: { message?: unknown } }).error?.message;
    if (typeof message === 'string') return message;
  } catch {
    // Not JSON: fall back to the status.
  }
  return `HTTP ${response.status}`;
}

function redact(text: string, secret: string): string {
  return secret ? text.split(secret).join('••••') : text;
}
