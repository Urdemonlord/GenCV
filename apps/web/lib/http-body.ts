/**
 * Read a JSON body with a byte cap enforced while streaming, before parse.
 * `request.json()` buffers and parses the whole body first, so a cap checked
 * afterwards does not bound memory or CPU. This stops reading at the cap.
 */
export type CappedJson =
  { ok: true; value: unknown } | { ok: false; reason: 'too-large' | 'invalid' };

export async function readJsonCapped(
  request: Request,
  maxBytes: number,
): Promise<CappedJson> {
  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) {
    return { ok: false, reason: 'too-large' };
  }
  if (!request.body) return { ok: false, reason: 'invalid' };

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return { ok: false, reason: 'too-large' };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, reason: 'invalid' };
  }

  try {
    const text = new TextDecoder().decode(
      Buffer.concat(chunks.map((chunk) => Buffer.from(chunk))),
    );
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, reason: 'invalid' };
  }
}
