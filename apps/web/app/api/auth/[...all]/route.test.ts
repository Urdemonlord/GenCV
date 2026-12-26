import { describe, expect, it, vi } from 'vitest';

const seen: { request?: Request } = {};

vi.mock('@/lib/sync/auth', () => ({ getAuth: () => ({}) }));
vi.mock('@/lib/turnstile', () => ({
  authPathRequiresTurnstile: () => false,
  verifyTurnstile: async () => true,
}));
vi.mock('better-auth/next-js', () => ({
  toNextJsHandler: () => ({
    GET: async (request: Request) => {
      seen.request = request;
      return Response.json({ ok: true });
    },
    POST: async (request: Request) => {
      seen.request = request;
      return Response.json({ ok: true, body: await request.text() });
    },
  }),
}));

import { GET, POST } from './route';

describe('auth handler', () => {
  it('get-session passes a fresh request with sanitized IP headers', async () => {
    // Regression #120: cloning the Next request lost private state and
    // every auth call, get-session included, answered 500.
    const original = new Request(
      'https://ayokerja.meowlabs.id/api/auth/get-session',
      {
        headers: {
          'x-real-ip': '198.51.100.23',
          'cf-connecting-ip': '203.0.113.7',
        },
      },
    );
    const response = await GET(original);
    expect(response.status).toBe(200);
    expect(seen.request).not.toBe(original);
    // Direct peer, forged cf header ignored.
    expect(seen.request?.headers.get('cf-connecting-ip')).toBe('198.51.100.23');
  });

  it('post body survives and oversized body is rejected', async () => {
    const ok = await POST(
      new Request('https://ayokerja.meowlabs.id/api/auth/sign-in/email', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'a@b.id' }),
      }),
    );
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ body: '{"email":"a@b.id"}' });

    const big = await POST(
      new Request('https://ayokerja.meowlabs.id/api/auth/sign-in/email', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: 'x'.repeat(64 * 1024 + 1),
      }),
    );
    expect(big.status).toBe(413);
    expect(await big.json()).toMatchObject({ code: 'BODY_TOO_LARGE' });

    const broken = new ReadableStream({
      pull(controller) {
        controller.error(new Error('stream putus'));
      },
    });
    const invalid = await POST(
      new Request('https://ayokerja.meowlabs.id/api/auth/sign-in/email', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: broken,
        // Node fetch needs duplex for stream bodies.
        duplex: 'half',
      } as RequestInit),
    );
    expect(invalid.status).toBe(400);
    expect(await invalid.json()).toMatchObject({ code: 'BODY_INVALID' });
  });
});
