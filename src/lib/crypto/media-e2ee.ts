/**
 * Browser & Node compatible AES-256-GCM client-side media encryption (Web Crypto API).
 * Every uploaded file gets its own random 256-bit key and 96-bit IV before leaving the device.
 * Only encrypted ciphertext (.enc) is stored on the laptop server disk.
 */

export const MAX_ENCRYPTED_MEDIA_BYTES = 15 * 1024 * 1024; // 15 MB

export const MEDIA_MESSAGE_PREFIX = '[[E2EE_MEDIA]]';

export interface EncryptedMediaEnvelope {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  iv: string; // base64url
  key: string; // base64url (or omitted when user uses custom passphrase)
  sha256: string; // hex digest of ciphertext
  passphraseProtected?: boolean;
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 =
    typeof btoa === 'function' ? btoa(binary) : Buffer.from(bytes).toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function base64UrlToBytes(input: string): Uint8Array<ArrayBuffer> {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(input.length / 4) * 4, '=');
  const binary =
    typeof atob === 'function' ? atob(padded) : Buffer.from(padded, 'base64').toString('binary');
  const buf = new ArrayBuffer(binary.length);
  const out = new Uint8Array(buf);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export async function sha256Hex(bytes: ArrayBuffer | Uint8Array): Promise<string> {
  const data: ArrayBuffer =
    bytes instanceof ArrayBuffer
      ? bytes
      : bytes.slice().buffer;
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function encryptMediaBytes(
  plainBytes: ArrayBuffer
): Promise<{ ciphertext: ArrayBuffer; iv: string; key: string; sha256: string }> {
  const subtle = globalThis.crypto.subtle;
  const cryptoKey = await subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
  const ivBuf = new ArrayBuffer(12);
  const ivBytes = new Uint8Array(ivBuf);
  globalThis.crypto.getRandomValues(ivBytes);

  const ciphertext = await subtle.encrypt({ name: 'AES-GCM', iv: ivBytes }, cryptoKey, plainBytes);
  const rawKey = new Uint8Array(await subtle.exportKey('raw', cryptoKey));
  const sha256 = await sha256Hex(ciphertext);

  return {
    ciphertext,
    iv: bytesToBase64Url(ivBytes),
    key: bytesToBase64Url(rawKey),
    sha256,
  };
}

export async function decryptMediaBytes(params: {
  ciphertext: ArrayBuffer;
  iv: string;
  key: string;
  expectedSha256?: string;
}): Promise<ArrayBuffer> {
  if (params.expectedSha256) {
    const actual = await sha256Hex(params.ciphertext);
    if (actual !== params.expectedSha256) {
      throw new Error('Encrypted file integrity check failed (SHA-256 mismatch).');
    }
  }

  const subtle = globalThis.crypto.subtle;
  const rawKey = base64UrlToBytes(params.key);
  const ivBytes = base64UrlToBytes(params.iv);

  const cryptoKey = await subtle.importKey(
    'raw',
    rawKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );

  return subtle.decrypt({ name: 'AES-GCM', iv: ivBytes }, cryptoKey, params.ciphertext);
}

export function encodeMediaMessageBody(envelope: EncryptedMediaEnvelope): string {
  return `${MEDIA_MESSAGE_PREFIX}${JSON.stringify(envelope)}`;
}

export function parseMediaMessageBody(body: string): EncryptedMediaEnvelope | null {
  if (!body.startsWith(MEDIA_MESSAGE_PREFIX)) return null;
  try {
    const parsed = JSON.parse(body.slice(MEDIA_MESSAGE_PREFIX.length)) as EncryptedMediaEnvelope;
    if (!parsed || !parsed.id || !parsed.iv || !parsed.key) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
