import { handle, HttpError, readJson } from '../http';
import { requireAdmin } from '../require-admin';
import { NotConfiguredError } from '../firebase-admin';

describe('handle', () => {
  it('passes responses through', async () => {
    const res = await handle(async () => new Response('ok'));
    expect(await res.text()).toBe('ok');
  });

  it('maps errors to JSON statuses', async () => {
    const r1 = await handle(async () => {
      throw new HttpError(418, 'teapot');
    });
    expect(r1.status).toBe(418);
    expect(await r1.json()).toEqual({ error: 'teapot' });

    const r2 = await handle(async () => {
      throw new NotConfiguredError();
    });
    expect(r2.status).toBe(503);

    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const r3 = await handle(async () => {
      throw new Error('secret detail');
    });
    expect(r3.status).toBe(500);
    expect(await r3.json()).toEqual({ error: 'Something went wrong' });
    spy.mockRestore();
  });
});

it('readJson rejects bad bodies', async () => {
  await expect(readJson(new Request('http://x', { method: 'POST', body: 'nope' }))).rejects.toMatchObject({ status: 400 });
  expect(await readJson(new Request('http://x', { method: 'POST', body: '{"a":1}' }))).toEqual({ a: 1 });
});

describe('requireAdmin', () => {
  const req = (auth?: string) => new Request('http://x', { headers: auth ? { authorization: auth } : {} });
  const ok = async () => ({ uid: '1', email: 'TakudzwanasheSamuel@gmail.com', email_verified: true });

  it('needs a bearer token', async () => {
    await expect(requireAdmin(req(), ok)).rejects.toMatchObject({ status: 401 });
    await expect(requireAdmin(req('Basic abc'), ok)).rejects.toMatchObject({ status: 401 });
  });

  it('rejects tokens that fail verification', async () => {
    await expect(requireAdmin(req('Bearer t'), () => Promise.reject(new Error('expired')))).rejects.toMatchObject({ status: 401 });
  });

  it('only lets the owner in, case-insensitively, with a verified email', async () => {
    expect((await requireAdmin(req('Bearer t'), ok)).uid).toBe('1');
    await expect(
      requireAdmin(req('Bearer t'), async () => ({ uid: '2', email: 'someone@gmail.com', email_verified: true })),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      requireAdmin(req('Bearer t'), async () => ({ uid: '1', email: 'takudzwanashesamuel@gmail.com', email_verified: false })),
    ).rejects.toMatchObject({ status: 403 });
    await expect(requireAdmin(req('Bearer t'), async () => ({ uid: '3' }))).rejects.toMatchObject({ status: 403 });
  });

  it('passes the token to the verifier', async () => {
    const verify = vi.fn(ok);
    await requireAdmin(req('Bearer   abc.def  '), verify);
    expect(verify).toHaveBeenCalledWith('abc.def');
  });
});
