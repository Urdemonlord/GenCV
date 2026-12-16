import { describe, expect, it, vi } from 'vitest';
import { isEmailConfigured, sendResetPasswordEmail } from './email';

const env = {
  IRIS_EMAIL_API_URL: 'http://127.0.0.1:8000/',
  IRIS_EMAIL_API_KEY: 'test-key',
} as Record<string, string | undefined>;

const input = {
  email: 'user@contoh.com',
  url: 'https://ayokerja.meowlabs.id/api/auth/reset-password/TOKEN?callbackURL=%2Fatur-ulang-password',
};

describe('isEmailConfigured', () => {
  it('needs both the URL and the key', () => {
    expect(isEmailConfigured(env)).toBe(true);
    expect(
      isEmailConfigured({ IRIS_EMAIL_API_URL: 'http://x' } as Record<
        string,
        string | undefined
      >),
    ).toBe(false);
    expect(isEmailConfigured({} as Record<string, string | undefined>)).toBe(
      false,
    );
  });
});

describe('sendResetPasswordEmail', () => {
  it('posts the recovery template to IRIS with bearer auth and an idempotency key', async () => {
    const fetchImpl = vi.fn(async () => new Response('{}', { status: 202 }));
    await expect(
      sendResetPasswordEmail(input, fetchImpl as typeof fetch, env),
    ).resolves.toBe(true);

    const [url, init] = fetchImpl.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe('http://127.0.0.1:8000/api/v1/integrations/email');
    const headers = init.headers as Record<string, string>;
    expect(headers.authorization).toBe('Bearer test-key');
    expect(headers['idempotency-key']).toBeTruthy();
    expect(JSON.parse(String(init.body))).toEqual({
      template_id: 'auth.recovery',
      recipient: 'user@contoh.com',
      action_url: input.url,
    });
  });

  it('returns false instead of throwing when IRIS rejects or is unreachable', async () => {
    // A throw here would make registered emails answer differently from unregistered ones.
    const rejected = vi.fn(async () => new Response('{}', { status: 403 }));
    await expect(
      sendResetPasswordEmail(input, rejected as typeof fetch, env),
    ).resolves.toBe(false);

    const down = vi.fn(async () => {
      throw new Error('ECONNREFUSED');
    });
    await expect(
      sendResetPasswordEmail(input, down as typeof fetch, env),
    ).resolves.toBe(false);
  });

  it('skips sending when email is not configured', async () => {
    const fetchImpl = vi.fn(async () => new Response('{}', { status: 202 }));
    await expect(
      sendResetPasswordEmail(
        input,
        fetchImpl as typeof fetch,
        {} as Record<string, string | undefined>,
      ),
    ).resolves.toBe(false);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
