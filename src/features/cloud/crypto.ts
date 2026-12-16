/**
 * Backups are compressed and encrypted on the phone before they go to the
 * cloud. The key comes from the user's backup passphrase (scrypt), and the
 * data is sealed with XChaCha20-Poly1305, so a wrong passphrase or any
 * tampering is detected. Nobody with database access can read a backup.
 */
import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { scryptAsync } from '@noble/hashes/scrypt.js';
import { gunzipSync, gzipSync, strFromU8, strToU8 } from 'fflate';

export const CIPHER = 'xchacha20poly1305' as const;
/** Memory-hard enough to slow guessing, quick enough (a second or two) on a mid-range phone. */
export type KdfParams = { N: number; r: number; p: number; dkLen: number };
export const KDF_PARAMS: KdfParams = { N: 2 ** 14, r: 8, p: 1, dkLen: 32 };
export const MIN_PASSPHRASE = 8;

export type SealedHeader = {
  cipher: typeof CIPHER;
  kdf: 'scrypt';
  N: number;
  r: number;
  p: number;
  salt: string; // base64
  nonce: string; // base64
};

export class WrongPassphraseError extends Error {
  constructor() {
    super("That passphrase doesn't open this backup.");
    this.name = 'WrongPassphraseError';
  }
}

// --- base64 (no dependency on atob/btoa) ---
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64_INDEX = new Map([...B64].map((c, i) => [c, i]));

export function toBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const n = (a << 16) | (b << 8) | c;
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
    out += i + 1 < bytes.length ? B64[(n >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? B64[n & 63] : '=';
  }
  return out;
}

export function fromBase64(s: string): Uint8Array {
  const clean = s.replace(/[^A-Za-z0-9+/]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const n =
      (B64_INDEX.get(clean[i])! << 18) |
      (B64_INDEX.get(clean[i + 1])! << 12) |
      ((B64_INDEX.get(clean[i + 2]) ?? 0) << 6) |
      (B64_INDEX.get(clean[i + 3]) ?? 0);
    out[o++] = (n >> 16) & 255;
    if (i + 2 < clean.length) out[o++] = (n >> 8) & 255;
    if (i + 3 < clean.length) out[o++] = n & 255;
  }
  return out.slice(0, o);
}

// Deriving a key is the slow part; reuse it for the same passphrase and salt.
const keyCache = new Map<string, Uint8Array>();

export async function deriveKey(passphrase: string, salt: Uint8Array, params: KdfParams = KDF_PARAMS): Promise<Uint8Array> {
  const id = `${toBase64(salt)}|${params.N}|${params.r}|${params.p}|${passphrase}`;
  const hit = keyCache.get(id);
  if (hit) return hit;
  const key = await scryptAsync(strToU8(passphrase.normalize('NFKC')), salt, { ...params, asyncTick: 20 });
  keyCache.clear(); // keep at most one key in memory
  keyCache.set(id, key);
  return key;
}

export function forgetKeys() {
  keyCache.clear();
}

export type RandomBytes = (n: number) => Uint8Array;

/** Compress and encrypt text. Returns the header (safe to store in clear) and the sealed payload as base64. */
export async function seal(text: string, passphrase: string, random: RandomBytes) {
  const salt = random(16);
  const nonce = random(24);
  const key = await deriveKey(passphrase, salt);
  const sealed = xchacha20poly1305(key, nonce).encrypt(gzipSync(strToU8(text), { level: 9 }));
  const header: SealedHeader = {
    cipher: CIPHER,
    kdf: 'scrypt',
    N: KDF_PARAMS.N,
    r: KDF_PARAMS.r,
    p: KDF_PARAMS.p,
    salt: toBase64(salt),
    nonce: toBase64(nonce),
  };
  return { header, payload: toBase64(sealed) };
}

/** Reverse of seal(). Throws WrongPassphraseError if the passphrase is wrong or the data was altered. */
export async function unseal(header: SealedHeader, payload: string, passphrase: string): Promise<string> {
  if (header.cipher !== CIPHER || header.kdf !== 'scrypt') throw new Error('This backup was made by a newer app version.');
  const key = await deriveKey(passphrase, fromBase64(header.salt), {
    N: header.N,
    r: header.r,
    p: header.p,
    dkLen: 32,
  });
  let plain: Uint8Array;
  try {
    plain = xchacha20poly1305(key, fromBase64(header.nonce)).decrypt(fromBase64(payload));
  } catch {
    throw new WrongPassphraseError();
  }
  return strFromU8(gunzipSync(plain));
}

/** Split a long string into pieces small enough for one database document each. */
export function chunk(s: string, size: number): string[] {
  if (!s.length) return [''];
  const out: string[] = [];
  for (let i = 0; i < s.length; i += size) out.push(s.slice(i, i + size));
  return out;
}

export function passphraseProblem(p: string, confirm?: string): string | null {
  if (p.trim().length < MIN_PASSPHRASE) return `Use at least ${MIN_PASSPHRASE} characters`;
  if (confirm !== undefined && p !== confirm) return "The two passphrases don't match";
  return null;
}
