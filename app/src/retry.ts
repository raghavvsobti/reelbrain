export class SummarizeError extends Error {
  /** True when waiting and trying again could work, such as a busy server. */
  constructor(
    message: string,
    public transient = false,
  ) {
    super(message);
  }
}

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

// 529 is how Anthropic says "overloaded".
const RETRYABLE = new Set([408, 425, 429, 500, 502, 503, 504, 529]);

/** A dropped or missing connection. Expo's fetch throws "fetch failed: java.net…", not a TypeError. */
export function isNetworkError(e: unknown): boolean {
  if (e instanceof TypeError) return true;
  return (
    e instanceof Error &&
    /fetch failed|network request failed|UnknownHost|unable to resolve host|SocketTimeout|timed? ?out|ConnectException|ECONNRESET|connection (reset|abort|refused)|unreachable|SSLException/i.test(
      e.message,
    )
  );
}

export const OFFLINE_MESSAGE = "No internet connection. Reelbrain retries automatically when you are back online.";

export function isRetryable(e: unknown): boolean {
  if (e instanceof ApiError) return true;
  return isNetworkError(e);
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
  return failFromBody(name, res.status, Number(res.headers.get("retry-after")), body, hints);
}

export function failFromBody(
  name: string,
  status: number,
  retryAfterSeconds: number,
  body: string,
  hints: { model?: string } = {},
): never {
  const detail = extractMessage(body);
  // Out of credit looks like a busy server on some APIs (OpenAI sends 429). Retrying never helps.
  if (status === 402 || /insufficient[_ ]quota|credit balance|billing|exceeded your current quota/i.test(body))
    throw new SummarizeError(`${name} says your account has no credit left. Check billing, or switch provider.`);
  if (RETRYABLE.has(status)) {
    throw new ApiError(status, `${name} error ${status}: ${detail}`, retryAfterSeconds > 0 ? retryAfterSeconds * 1000 : undefined);
  }
  if (status === 401 || (status === 400 && /api key/i.test(body)))
    throw new SummarizeError(`Your ${name} key is wrong. Check Settings.`);
  if (status === 403) throw new SummarizeError(`${name} refused your key (403). Check Settings.`);
  if (status === 404 && hints.model)
    throw new SummarizeError(`Model "${hints.model}" not found. Open Settings, tap Refresh list and pick another.`);
  throw new SummarizeError(`${name} error ${status}: ${detail}`);
}

/** Parses a JSON reply. A web page in place of JSON becomes a retryable error, not a crash. */
export async function readJson<T = any>(res: Response, name: string): Promise<T> {
  const text = await res.text();
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new ApiError(502, `${name} sent a web page instead of data.`);
  }
}

function extractMessage(body: string): string {
  try {
    const j = JSON.parse(body);
    return String(j?.error?.message ?? j?.error ?? body).slice(0, 180);
  } catch {
    return body.slice(0, 180);
  }
}
