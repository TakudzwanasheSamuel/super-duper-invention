import { chunk, forgetKeys, fromBase64, passphraseProblem, seal, toBase64, unseal, WrongPassphraseError } from '../crypto';
import { counterRandom } from '../../../../test/fakeCloud';

describe('base64', () => {
  it.each([0, 1, 2, 3, 4, 5, 300])('round-trips %i bytes like Buffer does', n => {
    const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 97 + 13) & 255);
    const enc = toBase64(bytes);
    expect(enc).toBe(Buffer.from(bytes).toString('base64'));
    expect(Array.from(fromBase64(enc))).toEqual(Array.from(bytes));
  });
});

describe('seal / unseal', () => {
  beforeEach(() => forgetKeys());

  it('encrypts, compresses and decrypts', async () => {
    const text = JSON.stringify({ hello: 'mhoro', rows: Array.from({ length: 200 }, (_, i) => ({ i, note: 'Kombi to town' })) });
    const { header, payload } = await seal(text, 'my secret phrase', counterRandom());
    expect(header).toMatchObject({ cipher: 'xchacha20poly1305', kdf: 'scrypt', N: 16384, r: 8, p: 1 });
    expect(payload).not.toContain('Kombi');
    expect(payload.length).toBeLessThan(text.length / 3); // gzip pays off
    expect(await unseal(header, payload, 'my secret phrase')).toBe(text);
  });

  it('refuses a wrong passphrase or altered data', async () => {
    const { header, payload } = await seal('secret', 'right passphrase', counterRandom());
    await expect(unseal(header, payload, 'wrong passphrase')).rejects.toBeInstanceOf(WrongPassphraseError);
    const flipped = payload[10] === 'A' ? 'B' : 'A';
    const tampered = payload.slice(0, 10) + flipped + payload.slice(11);
    await expect(unseal(header, tampered, 'right passphrase')).rejects.toBeInstanceOf(WrongPassphraseError);
    await expect(unseal({ ...header, cipher: 'aes' as never }, payload, 'right passphrase')).rejects.toThrow('newer app version');
  });

  it('uses a fresh salt and nonce each time', async () => {
    const random = counterRandom();
    const a = await seal('same', 'passphrase!', random);
    const b = await seal('same', 'passphrase!', random);
    expect(a.header.salt).not.toBe(b.header.salt);
    expect(a.payload).not.toBe(b.payload);
  });
});

describe('helpers', () => {
  it('chunks strings', () => {
    expect(chunk('abcdefg', 3)).toEqual(['abc', 'def', 'g']);
    expect(chunk('', 3)).toEqual(['']);
  });
  it('checks passphrases', () => {
    expect(passphraseProblem('short')).toBe('Use at least 8 characters');
    expect(passphraseProblem('long enough', 'different')).toBe("The two passphrases don't match");
    expect(passphraseProblem('long enough', 'long enough')).toBeNull();
  });
});
