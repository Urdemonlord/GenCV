import { describe, expect, it } from 'vitest';
import { GET, POST } from './route';

describe('confirm route', () => {
  it('GET shows a button page and confirms nothing (scanner prefetch safe)', async () => {
    const response = GET(
      new Request(
        'https://ayokerja.meowlabs.id/api/subscribe/confirm?token=abc',
      ),
    );
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain('<form method="post"');
    expect(html).toContain('name="token" value="abc"');
    expect(html).toContain('Ya, konfirmasi langganan');
  });

  it('GET escapes the token in the form', async () => {
    const response = GET(
      new Request(
        'https://ayokerja.meowlabs.id/api/subscribe/confirm?token=' +
          encodeURIComponent('"><script>alert(1)</script>'),
      ),
    );
    const html = await response.text();
    expect(html).not.toContain('<script>');
  });

  it('POST without a database answers the plain invalid page, no redirect', async () => {
    const body = new FormData();
    body.set('token', 'abc');
    const response = await POST(
      new Request('https://ayokerja.meowlabs.id/api/subscribe/confirm', {
        method: 'POST',
        body,
      }),
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toContain('Tautan tidak berlaku');
  });
});
