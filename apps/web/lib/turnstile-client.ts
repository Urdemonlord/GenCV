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
 */
export const TURNSTILE_SITE_KEY_FALLBACK = '0x4AaKPxtp3CxdWqCsLrB1s';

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

interface TurnstileApi {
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

export async function getTurnstileToken(): Promise<string | null> {
  if (!SITE_KEY) return null;
  const turnstile = await loadScript();
  const container = document.createElement('div');
  container.hidden = true;
  document.body.appendChild(container);
  try {
    return await new Promise<string>((resolve, reject) => {
      const widgetId = turnstile.render(container, {
        sitekey: SITE_KEY,
        execution: 'execute',
        appearance: 'interaction-only',
        callback: resolve,
        'error-callback': () => reject(new TurnstileError('Turnstile failed')),
        'timeout-callback': () =>
          reject(new TurnstileError('Turnstile timed out')),
      });
      turnstile.execute(widgetId);
    });
  } finally {
    container.remove();
  }
}
