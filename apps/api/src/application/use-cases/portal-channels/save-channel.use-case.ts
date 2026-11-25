import { Inject, Injectable } from '@nestjs/common';
import type {
  ChannelConfigRepositoryPort,
  ChannelType,
  ChannelView,
  CredentialGeneratorPort,
  TenantRepositoryPort,
} from '../../../domain';
import { CHANNEL_CREDENTIAL_FIELDS, DomainError, VERIFY_TOKEN_FIELD } from '../../../domain';
import { TenantNotFoundError } from '../../errors/application.error';
import {
  CHANNEL_CONFIG_REPOSITORY_PORT,
  CREDENTIAL_GENERATOR_PORT,
  PUBLIC_API_BASE_URL,
  TENANT_REPOSITORY_PORT,
} from '../../ports/injection-tokens';
import { toChannelView } from './channel-view';

export interface SaveChannelInput {
  readonly publicFields: Readonly<Record<string, string>>;
  readonly secrets: Readonly<Record<string, string>>;
}

/**
 * Creates or updates a channel's credentials. On update a secret left empty
 * (or absent) keeps its stored value, so the portal never needs to show it.
 * The verify token is generated once and never edited.
 */
@Injectable()
export class SaveChannelUseCase {
  constructor(
    @Inject(TENANT_REPOSITORY_PORT) private readonly tenants: TenantRepositoryPort,
    @Inject(CHANNEL_CONFIG_REPOSITORY_PORT) private readonly configs: ChannelConfigRepositoryPort,
    @Inject(CREDENTIAL_GENERATOR_PORT) private readonly generator: CredentialGeneratorPort,
    @Inject(PUBLIC_API_BASE_URL) private readonly publicApiBaseUrl: string,
  ) {}

  async execute(tenantId: string, channel: ChannelType, input: SaveChannelInput): Promise<ChannelView> {
    if (!(await this.tenants.findById(tenantId))) throw new TenantNotFoundError(tenantId);

    const fields = CHANNEL_CREDENTIAL_FIELDS[channel];
    assertOnlyKnownFields(input.publicFields, fields.public, channel);
    assertOnlyKnownFields(input.secrets, fields.secret, channel);

    const current = await this.configs.find(tenantId, channel);
    const credentials: Record<string, string> = { ...current?.credentials };
    for (const field of fields.public) {
      const value = input.publicFields[field];
      if (value === undefined) continue;
      if (value.trim() === '') throw new DomainError('INVALID_INPUT', `${field} cannot be empty.`);
      credentials[field] = value.trim();
    }
    for (const field of fields.secret) {
      const value = input.secrets[field]?.trim();
      if (value) credentials[field] = value;
    }

    const missing = [...fields.public, ...fields.secret].filter((field) => !credentials[field]);
    if (missing.length > 0)
      throw new DomainError('CHANNEL_CREDENTIALS_MISSING', `Missing ${channel} credentials: ${missing.join(', ')}.`, {
        fields: missing.join(', '),
      });
    credentials[VERIFY_TOKEN_FIELD] ??= this.generator.verifyToken();

    await this.configs.upsert(tenantId, channel, credentials);
    return toChannelView(tenantId, channel, await this.configs.find(tenantId, channel), this.publicApiBaseUrl);
  }
}

function assertOnlyKnownFields(values: Readonly<Record<string, string>>, allowed: readonly string[], channel: string) {
  const unknown = Object.keys(values).filter((field) => !allowed.includes(field));
  if (unknown.length > 0) throw new DomainError('INVALID_INPUT', `Unknown ${channel} fields: ${unknown.join(', ')}.`);
}
