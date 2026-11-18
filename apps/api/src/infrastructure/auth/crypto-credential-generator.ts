import { Injectable } from '@nestjs/common';
import { randomBytes, randomInt } from 'node:crypto';
import type { CredentialGeneratorPort } from '../../domain';

const BASE62 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const TEMPORARY_PASSWORD_LENGTH = 16;

@Injectable()
export class CryptoCredentialGenerator implements CredentialGeneratorPort {
  temporaryPassword(): string {
    // randomInt is uniform (no modulo bias).
    return Array.from({ length: TEMPORARY_PASSWORD_LENGTH }, () => BASE62[randomInt(BASE62.length)]).join('');
  }

  verifyToken(): string {
    return randomBytes(32).toString('hex');
  }
}
