import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  scryptSync,
} from 'node:crypto';
import { ConflictException } from '@nestjs/common';
import { config } from './config.js';

/** Шифрует то, что не должно читаться даже из утёкшей копии базы. */

const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const TAG_BYTES = 16;
const key = config.SECRET_KEY
  ? scryptSync(config.SECRET_KEY, 'habit-tracker', 32)
  : null;

export const hasSecretKey = key !== null;

export function seal(value: unknown): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, requireKey(), iv);
  const body = Buffer.concat([
    cipher.update(JSON.stringify(value), 'utf8'),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64');
}

/** null, если ключ сменился или данные повреждены. */
export function unseal<T>(sealed: string): T | null {
  const secretKey = requireKey();
  const data = Buffer.from(sealed, 'base64');
  try {
    const decipher = createDecipheriv(
      ALGORITHM,
      secretKey,
      data.subarray(0, IV_BYTES),
    );
    decipher.setAuthTag(data.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
    const text = Buffer.concat([
      decipher.update(data.subarray(IV_BYTES + TAG_BYTES)),
      decipher.final(),
    ]);
    return JSON.parse(text.toString('utf8')) as T;
  } catch {
    return null;
  }
}

function requireKey(): Buffer {
  if (key) return key;
  throw new ConflictException('Сначала впиши SECRET_KEY в .env на сервере');
}
