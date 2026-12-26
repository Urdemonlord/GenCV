import { toNextJsHandler } from 'better-auth/next-js';
import { getAuth } from '@/lib/sync/auth';
import { clientIp } from '@/lib/client-ip';
import { readBodyCapped } from '@/lib/http-body';
import { authPathRequiresTurnstile, verifyTurnstile } from '@/lib/turnstile';

/**
 * Better Auth's catch-all endpoint (sign-up, sign-in, session, sign-out, and future
 * password-reset flows).
 *
 * When sync is not configured the route answers 503 instead of throwing, so a deployment
 * without a database still builds and serves every other page normally.
 *
 * All five verbs are forwarded: `toNextJsHandler` returns GET/POST/PATCH/PUT/DELETE and
 * Better Auth uses more than GET and POST, so exporting only those two silently breaks
 * flows such as sign-out.
 */
export const runtime = 'nodejs';

const unavailable = () =>
  Response.json(
    {
      success: false,
      error: 'Sinkronisasi cloud belum dikonfigurasi di server ini.',
    },
    { status: 503 },
  );

type Handler = (request: Request) => Promise<Response>;

/** Resolves the handler per request, or the 503 responder when sync is switched off. */
function handlerFor(
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
): Handler {
  return async (request: Request) => {
    // Captcha gate before Better Auth sees the request: sign-up and reset requests send
    // email and create accounts, so they are the abuse surface. Sign-in passes through.
    if (
      method === 'POST' &&
      authPathRequiresTurnstile(new URL(request.url).pathname) &&
      !(await verifyTurnstile(
        request.headers.get('x-turnstile-token'),
        clientIp(request.headers),
      ))
    ) {
      return Response.json(
        {
          message: 'Verifikasi keamanan gagal. Coba lagi.',
          code: 'TURNSTILE_FAILED',
        },
        { status: 403 },
      );
    }
    const auth = getAuth();
    if (!auth) return unavailable();
    // Better Auth keys its own rate limit on cf-connecting-ip first.
    // Hand it the one trustworthy address clientIp computed, so a
    // direct-to-origin request cannot forge a fresh bucket there.
    const headers = new Headers(request.headers);
    const ip = clientIp(request.headers);
    headers.set('cf-connecting-ip', ip);
    headers.set('x-forwarded-for', ip);
    // A fresh Request, not a clone of the Next request: cloning it loses
    // private state and every auth call 500s.
    // Auth payloads are small. Cap while streaming, before Better Auth.
    let body: ArrayBuffer | undefined;
    if (method !== 'GET') {
      const read = await readBodyCapped(request, 64 * 1024);
      if (!read.ok)
        return read.reason === 'too-large'
          ? Response.json(
              { message: 'Body terlalu besar', code: 'BODY_TOO_LARGE' },
              { status: 413 },
            )
          : Response.json(
              { message: 'Body tidak valid', code: 'BODY_INVALID' },
              { status: 400 },
            );
      body = read.body;
    }
    return toNextJsHandler(auth)[method](
      new Request(request.url, {
        method,
        headers,
        body: body && body.byteLength > 0 ? body : undefined,
      }),
    );
  };
}

export const GET = handlerFor('GET');
export const POST = handlerFor('POST');
export const PATCH = handlerFor('PATCH');
export const PUT = handlerFor('PUT');
export const DELETE = handlerFor('DELETE');
