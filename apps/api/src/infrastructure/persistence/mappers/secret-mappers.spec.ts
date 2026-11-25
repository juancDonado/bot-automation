import { randomBytes } from 'node:crypto';
import type { TenantWorkflowTool } from '@prisma/client';
import { encryptCredentials, SecretCipher } from '../../shared/secret-cipher';
import { type PrismaChannelConfigWithPrompt, toDomainTenantChannelContext, toTenantAdminView } from './tenant.mapper';
import { toDomainWorkflowToolConfig, toToolView } from './workflow-tool-config.mapper';

const cipher = new SecretCipher(randomBytes(32));
const NOW = new Date('2026-11-13T00:00:00Z');

describe('secrets read from the database', () => {
  function channelRow(): PrismaChannelConfigWithPrompt {
    return {
      id: 'cfg_1',
      tenantId: 'tenant_1',
      channel: 'WHATSAPP',
      credentials: encryptCredentials({ phoneNumberId: '123', accessToken: 'EAAG-token' }, cipher),
      isActive: true,
      createdAt: NOW,
      updatedAt: NOW,
      tenant: {
        aiSystemPrompt: 'Sos el asistente de Casa Nébula.',
        timeZone: 'America/Bogota',
        businessHours: null,
        outOfHoursMessage: null,
      },
    };
  }

  it('channel credentials reach the adapters decrypted', () => {
    expect(toDomainTenantChannelContext(channelRow(), cipher).credentials).toEqual({
      phoneNumberId: '123',
      accessToken: 'EAAG-token',
    });
  });

  it('the channel context carries the prompt of its tenant', () => {
    expect(toDomainTenantChannelContext(channelRow(), cipher).aiSystemPrompt).toBe('Sos el asistente de Casa Nébula.');
  });

  it('a workflow tool webhook secret reaches the tool decrypted', () => {
    const row: TenantWorkflowTool = {
      id: 'tool_1',
      tenantId: 'tenant_1',
      name: 'registrar_lead',
      description: 'd',
      parametersSchema: { type: 'object' },
      webhookUrl: 'https://n8n/webhook',
      webhookSecret: cipher.encrypt('n8n-secret'),
      timeoutMs: 10000,
      isActive: true,
      countsAsLead: true,
      readOnly: false,
      createdAt: NOW,
      updatedAt: NOW,
    };

    expect(toDomainWorkflowToolConfig(row, cipher).webhookSecret).toBe('n8n-secret');
  });

  it('the company admin view shows the hand-off webhook secret only masked', () => {
    const view = toTenantAdminView(
      {
        id: 'tenant_1',
        name: 'Casa Nébula',
        isActive: true,
        aiSystemPrompt: 'prompt',
        handoffWebhookUrl: 'https://n8n/hook',
        handoffWebhookSecret: cipher.encrypt('handoff-secret-wxyz'),
        timeZone: 'America/Bogota',
        businessHours: null,
        outOfHoursMessage: null,
        autoAssign: false,
        createdAt: NOW,
        updatedAt: NOW,
        channelConfigs: [{ channel: 'WHATSAPP' }],
        subscription: null,
      },
      cipher,
    );

    expect(view.handoffWebhookSecretMasked).toBe('••••wxyz');
    expect(view.channels).toEqual(['WHATSAPP']);
    expect(JSON.stringify(view)).not.toContain('handoff-secret-wxyz');
  });

  it('the portal tool view shows the webhook secret only masked', () => {
    const view = toToolView(
      {
        id: 'tool_1',
        tenantId: 'tenant_1',
        name: 'registrar_lead',
        description: 'd',
        parametersSchema: { type: 'object' },
        webhookUrl: 'https://n8n/webhook',
        webhookSecret: cipher.encrypt('n8n-secret-qrst'),
        timeoutMs: 10000,
        isActive: true,
        countsAsLead: true,
        readOnly: false,
        createdAt: NOW,
        updatedAt: NOW,
      },
      cipher,
    );

    expect(view.webhookSecretMasked).toBe('••••qrst');
    expect(JSON.stringify(view)).not.toContain('n8n-secret-qrst');
    expect(Object.keys(view)).not.toContain('tenantId');
  });
});
