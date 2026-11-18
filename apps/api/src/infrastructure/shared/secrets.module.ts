import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SecretCipher } from './secret-cipher';

/** Provides SecretCipher; fails at startup when CREDENTIALS_ENCRYPTION_KEY is missing or not 32 bytes. */
@Module({
  providers: [
    {
      provide: SecretCipher,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        SecretCipher.fromBase64Key(config.getOrThrow<string>('CREDENTIALS_ENCRYPTION_KEY')),
    },
  ],
  exports: [SecretCipher],
})
export class SecretsModule {}
