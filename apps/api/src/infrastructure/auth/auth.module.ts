import { Module } from '@nestjs/common';
import { CREDENTIAL_GENERATOR_PORT, PASSWORD_HASHER_PORT } from '../../application';
import { Argon2PasswordHasher } from './argon2-password-hasher';
import { CryptoCredentialGenerator } from './crypto-credential-generator';

/** Password hashing and generated secrets for the admin portal. */
@Module({
  providers: [
    { provide: PASSWORD_HASHER_PORT, useClass: Argon2PasswordHasher },
    { provide: CREDENTIAL_GENERATOR_PORT, useClass: CryptoCredentialGenerator },
  ],
  exports: [PASSWORD_HASHER_PORT, CREDENTIAL_GENERATOR_PORT],
})
export class AuthModule {}
