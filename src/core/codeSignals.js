// Deterministic, pattern-based hints about non-functional behaviour in source text.
// These are leads for a reviewer to cite with line numbers, not proof that a requirement is met.

const SIGNALS = [
  { category: "timeout", pattern: /\b(timeout|timeoutMs|setTimeout|AbortController|AbortSignal\.timeout|deadline)\b/i },
  { category: "retry", pattern: /\b(retry|retries|backoff|maxAttempts|attempts)\b/i },
  { category: "rate-limit", pattern: /\b(rate[-_ ]?limit\w*|throttl\w*|429)\b/i },
  { category: "pagination", pattern: /\b(pageSize|page_size|maxResults|per_page|paginat\w*|cursor|limit\s*[:=]\s*\d+|LIMIT\s+\d+)/ },
  { category: "cache", pattern: /\b(cache\w*|ttl|memoi[sz]e|etag)\b/i },
  { category: "secret-logging-risk", pattern: /console\.(log|info|debug|warn|error)\(.*(password|token|secret|api[_-]?key)/i },
];

export const SIGNAL_CATEGORIES = SIGNALS.map((item) => item.category);
const MAX_HITS_PER_CATEGORY = 8;
const MAX_LINE_CHARS = 160;

export function scanSignals(lines) {
  const counts = Object.fromEntries(SIGNAL_CATEGORIES.map((category) => [category, 0]));
  const hits = [];
  lines.forEach((text, index) => {
    for (const { category, pattern } of SIGNALS) {
      if (!pattern.test(text)) continue;
      counts[category] += 1;
      if (counts[category] <= MAX_HITS_PER_CATEGORY) {
        hits.push({ category, line: index + 1, text: text.trim().slice(0, MAX_LINE_CHARS) });
      }
    }
  });
  return { counts, hits };
}
