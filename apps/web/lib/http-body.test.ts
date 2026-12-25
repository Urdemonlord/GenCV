import { describe, expect, it } from 'vitest';
import { readJsonCapped } from './http-body';

const post = (body: string) =>
  new Request('http://localhost/api', { method: 'POST', body });

describe('readJsonCapped', () => {
  it('parses a body under the cap', async () => {
    const result = await readJsonCapped(post('{"email":"a@b.id"}'), 4096);
    expect(result).toEqual({ ok: true, value: { email: 'a@b.id' } });
  });

  it('refuses a body over the cap before parse', async () => {
    const big = JSON.stringify({ email: 'x'.repeat(10_000) });
    const result = await readJsonCapped(post(big), 4096);
    expect(result).toEqual({ ok: false, reason: 'too-large' });
  });

  it('refuses invalid JSON', async () => {
    const result = await readJsonCapped(post('bukan json'), 4096);
    expect(result).toEqual({ ok: false, reason: 'invalid' });
  });
});
