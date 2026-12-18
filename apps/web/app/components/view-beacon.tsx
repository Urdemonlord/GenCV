'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Counts one pageview per route change. Sends only the path, no query string,
 * so a CV id in /editor?id=... never leaves the device. Fire and forget:
 * a failed beacon must never affect the page.
 */
export function ViewBeacon() {
  const pathname = usePathname();

  useEffect(() => {
    if (!pathname) return;
    const body = JSON.stringify({ path: pathname });
    if (navigator.sendBeacon) {
      navigator.sendBeacon(
        '/api/stats/view',
        new Blob([body], { type: 'application/json' }),
      );
    } else {
      void fetch('/api/stats/view', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body,
        keepalive: true,
      }).catch(() => undefined);
    }
  }, [pathname]);

  return null;
}
