/**
 * Read a JSON body with a byte cap enforced while streaming, before parse.
 * `request.json()` buffers and parses the whole body first, so a cap checked
 * afterwards does not bound memory or CPU. This stops reading at the cap.
 */
export type CappedJson =
  { ok: true; value: unknown } | { ok: false; reason: 'too-large' | 'invalid' };

export type CappedBody =
  | { ok: true; body: ArrayBuffer }
  | { ok: false; reason: 'too-large' | 'invalid' };

/** Read a raw body with a byte cap enforced while streaming. */
export async function readBodyCapped(
  request: Request,
  maxBytes: number,
): Promise<CappedBody> {
  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) {
    return { ok: false, reason: 'too-large' };
  }
  if (!request.body) return { ok: true, body: new ArrayBuffer(0) };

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
  const merged = Buffer.concat(chunks.map((chunk) => Buffer.from(chunk)));
  return {
    ok: true,
    body: merged.buffer.slice(
      merged.byteOffset,
      merged.byteOffset + merged.byteLength,
    ) as ArrayBuffer,
  };
}

export async function readJsonCapped(
  request: Request,
  maxBytes: number,
): Promise<CappedJson> {
  if (!request.body) return { ok: false, reason: 'invalid' };
  const read = await readBodyCapped(request, maxBytes);
  if (!read.ok) return read;
  try {
    const text = new TextDecoder().decode(read.body);
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, reason: 'invalid' };
  }
}
