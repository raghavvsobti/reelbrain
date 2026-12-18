export class SummarizeError extends Error {}

/** An HTTP failure worth retrying: busy servers, rate limits, bad gateways. */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public retryAfterMs?: number,
  ) {
    super(message);
  }
}

const RETRYABLE = new Set([408, 425, 429, 500, 502, 503, 504]);

export function isRetryable(e: unknown): boolean {
  if (e instanceof ApiError) return true;
  // fetch throws a TypeError when the network drops.
  return e instanceof TypeError;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Runs fn, retrying retryable failures with growing waits (about 2s, 4s, 8s).
 * Anything else, such as a wrong key, fails at once.
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  onRetry: (retry: number, of: number, e: unknown) => void = () => {},
  attempts = 4,
): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (!isRetryable(e) || i >= attempts) throw e;
      const backoff = Math.min(2000 * 2 ** (i - 1), 15000) + Math.random() * 400;
      const wait = e instanceof ApiError && e.retryAfterMs ? Math.min(e.retryAfterMs, 20000) : backoff;
      onRetry(i, attempts - 1, e);
      await sleep(wait);
    }
  }
}

export function describeFailure(e: unknown): string {
  if (e instanceof ApiError) return `error ${e.status}`;
  return "network error";
}

/** Turns a failed HTTP response into the right error type. */
export async function failFromResponse(name: string, res: Response, hints: { model?: string } = {}): Promise<never> {
  const body = await res.text().catch(() => "");
  const detail = extractMessage(body);
  const retryAfter = Number(res.headers.get("retry-after"));
  if (RETRYABLE.has(res.status)) {
    throw new ApiError(res.status, `${name} error ${res.status}: ${detail}`, retryAfter > 0 ? retryAfter * 1000 : undefined);
  }
  if (res.status === 401 || (res.status === 400 && /api key/i.test(body)))
    throw new SummarizeError(`Your ${name} key is wrong. Check Settings.`);
  if (res.status === 403) throw new SummarizeError(`${name} refused your key (403). Check Settings.`);
  if (res.status === 404 && hints.model)
    throw new SummarizeError(`Model "${hints.model}" not found. Pick another in Settings.`);
  throw new SummarizeError(`${name} error ${res.status}: ${detail}`);
}

function extractMessage(body: string): string {
  try {
    const j = JSON.parse(body);
    return String(j?.error?.message ?? j?.error ?? body).slice(0, 180);
  } catch {
    return body.slice(0, 180);
  }
}
