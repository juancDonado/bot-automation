import type { HandoffEvent } from '../../domain';
import { ChannelType } from '../../domain';
import { randomBytes } from 'node:crypto';
import type { PrismaService } from '../prisma/prisma.service';
import { SecretCipher } from '../shared/secret-cipher';
import { WebhookHandoffNotifier } from './webhook-handoff-notifier.adapter';

const EVENT: HandoffEvent = {
  type: 'conversation.escalated',
  tenantId: 'tenant_1',
  conversationId: 'conv_1',
  channel: ChannelType.WHATSAPP,
  contact: { externalId: '5215500000000' },
  reason: 'wants a person',
};

const cipher = new SecretCipher(randomBytes(32));

describe('WebhookHandoffNotifier', () => {
  let findUnique: jest.Mock;
  let fetchMock: jest.SpyInstance;
  let notifier: WebhookHandoffNotifier;

  beforeEach(() => {
    findUnique = jest.fn();
    notifier = new WebhookHandoffNotifier({ tenant: { findUnique } } as unknown as PrismaService, cipher);
    fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(new Response('', { status: 200 }));
  });

  afterEach(() => fetchMock.mockRestore());

  it('POSTs the event to the tenant webhook with its decrypted secret', async () => {
    findUnique.mockResolvedValue({
      handoffWebhookUrl: 'http://n8n/webhook/handoff',
      handoffWebhookSecret: cipher.encrypt('s3cret'),
    });

    await notifier.notify(EVENT);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://n8n/webhook/handoff');
    expect(init.headers).toMatchObject({ 'X-Webhook-Secret': 's3cret' });
    expect(JSON.parse(init.body as string)).toMatchObject({ ...EVENT, occurredAt: expect.any(String) });
  });

  it('sends nothing when the tenant has no handoff webhook', async () => {
    findUnique.mockResolvedValue({ handoffWebhookUrl: null, handoffWebhookSecret: null });

    await notifier.notify(EVENT);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ['the webhook is unreachable', () => fetchMock.mockRejectedValue(new TypeError('fetch failed'))],
    ['the webhook answers an error', () => fetchMock.mockResolvedValue(new Response('', { status: 500 }))],
    ['the tenant lookup fails', () => findUnique.mockRejectedValue(new Error('db down'))],
  ])('never throws when %s', async (_label, arrange) => {
    findUnique.mockResolvedValue({ handoffWebhookUrl: 'http://n8n/webhook/handoff', handoffWebhookSecret: 's' });
    arrange();

    await expect(notifier.notify(EVENT)).resolves.toBeUndefined();
  });
});
