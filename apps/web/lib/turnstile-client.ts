'use client';

/**
 * Invisible Cloudflare Turnstile challenge. Each token is single-use, so one is
 * fetched per request.
 *
 * The site key is public by design, it ships in every visitor's bundle, so the
 * production key is the built-in fallback. A build that forgets
 * NEXT_PUBLIC_TURNSTILE_SITE_KEY must not silently send no token while the
 * server secret stays set: that mismatch locked password reset and sign-up
 * behind a generic error on 29 Dec 2026. The env var still wins when set, so
 * rotating the widget needs no code change.
 *
 * The fallback value is the NEXT_PUBLIC_TURNSTILE_SITE_KEY from the production
 * service env, read 29 Dec 2026. The first fallback shipped that day was a
 * substring grepped out of a wasm chunk, not a site key at all: the widget
 * errored on render, no token was born, and every protected form failed
 * verification. A real Turnstile site key starts with 0x4AAAA; the unit test
 * pins that shape so a grepped substring cannot pass again.
 */
export const TURNSTILE_SITE_KEY_FALLBACK = '0x4AAAAAAHBrVSF2WqRH_bOE';

export function resolveTurnstileSiteKey(envKey: string | undefined): string {
  return envKey?.trim() ? envKey.trim() : TURNSTILE_SITE_KEY_FALLBACK;
}

/**
 * Kegagalan verifikasi keamanan di sisi klien: script tidak termuat, widget
 * error, atau timeout. Dibedakan dari kegagalan jaringan supaya form bisa
 * menyebut sebab yang benar, bukan "tidak bisa menghubungi server".
 */
export class TurnstileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TurnstileError';
  }
}

export interface TurnstileApi {
  render(container: HTMLElement, options: Record<string, unknown>): string;
  execute(widgetId: string): void;
  reset(widgetId: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SITE_KEY = resolveTurnstileSiteKey(
  process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
);
const SCRIPT_URL =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

let scriptPromise: Promise<TurnstileApi> | null = null;

function loadScript(): Promise<TurnstileApi> {
  scriptPromise ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () =>
      window.turnstile
        ? resolve(window.turnstile)
        : reject(new TurnstileError('Turnstile unavailable'));
    script.onerror = () => {
      scriptPromise = null;
      reject(new TurnstileError('Turnstile unavailable'));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

/**
 * Render and execute one widget, resolving with its token. Every failure
 * path rejects with TurnstileError, including render/execute throwing
 * synchronously (bad site key, blocked iframe) and a challenge that never
 * answers: without the cap the form sat on "Mengirim…" forever, proven in
 * headless Chrome on 29 Dec 2026. Two minutes leaves a human time to solve
 * the visible checkbox.
 */
export function executeTurnstile(
  turnstile: TurnstileApi,
  container: HTMLElement,
  siteKey: string,
  timeoutMs = 120_000,
): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new TurnstileError('Turnstile timed out')),
      timeoutMs,
    );
    const settle =
      <T>(fn: (value: T) => void) =>
      (value: T) => {
        clearTimeout(timer);
        fn(value);
      };
    try {
      const widgetId = turnstile.render(container, {
        sitekey: siteKey,
        execution: 'execute',
        appearance: 'interaction-only',
        callback: settle(resolve),
        'error-callback': (code?: string) =>
          settle(reject)(
            new TurnstileError(`Turnstile failed: ${code ?? 'unknown'}`),
          ),
        'timeout-callback': () =>
          settle(reject)(new TurnstileError('Turnstile timed out')),
      });
      turnstile.execute(widgetId);
    } catch (error) {
      clearTimeout(timer);
      reject(
        error instanceof TurnstileError
          ? error
          : new TurnstileError(
              `Turnstile failed: ${error instanceof Error ? error.message : 'unknown'}`,
            ),
      );
    }
  });
}

export async function getTurnstileToken(): Promise<string | null> {
  if (!SITE_KEY) return null;
  const turnstile = await loadScript();
  const container = document.createElement('div');
  // Never hidden: with appearance interaction-only the widget stays invisible
  // until Cloudflare wants a human check, and then the user must be able to
  // see and solve it. A hidden container made that check unsolvable and the
  // form just reported a verification failure.
  container.style.cssText =
    'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:9999;';
  document.body.appendChild(container);
  try {
    return await executeTurnstile(turnstile, container, SITE_KEY);
  } finally {
    container.remove();
  }
}
