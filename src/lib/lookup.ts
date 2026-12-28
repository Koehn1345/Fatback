import "server-only";

const TIMEOUT_MS = 8000;
const CACHE_MS = 60 * 60 * 1000;
const CACHE_SIZE = 300;

/** An online food database didn't give an answer. Carries a message that is fine to show. */
export class LookupError extends Error {}

const cache = new Map<string, { at: number; answer: Answer }>();
type Answer = { status: number; body: unknown };

/**
 * Asks an online database, remembering answers for an hour. Any status is an
 * answer; not getting one is a LookupError. Only `keep` statuses are remembered.
 */
export async function fetchJson(service: string, url: string, init: { method?: string; headers: Record<string, string>; body?: string }, keep = [200]): Promise<Answer> {
  const key = url + (init.body ?? "");
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.answer;

  let answer: Answer;
  try {
    const response = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
    answer = { status: response.status, body: keep.includes(response.status) ? await response.json() : null };
  } catch (error) {
    console.error(`${service} request failed:`, error instanceof Error ? error.name : "unknown error");
    throw new LookupError(`${service} isn't responding right now.`);
  }
  if (!keep.includes(answer.status)) {
    console.error(`${service} answered ${answer.status}`);
    return answer;
  }
  if (cache.size >= CACHE_SIZE) cache.delete(cache.keys().next().value!);
  cache.set(key, { at: Date.now(), answer });
  return answer;
}
