import { fetch } from "@forge/api";
import { scanSignals } from "./codeSignals.js";

const OWNER = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const REPO = /^[A-Za-z0-9._-]{1,100}$/;
const REF = /^[A-Za-z0-9._/-]{1,100}$/;
const PATH = /^[A-Za-z0-9._/-]{1,200}$/;
const ALLOWED_EXTENSIONS = /\.(js|mjs|cjs|ts|tsx|jsx|py|go|java|kt|rb|rs|cs|php|json|ya?ml|toml|tf|sql|md|txt)$/i;
export const MAX_FILE_BYTES = 200 * 1024;
const WINDOW_LINES = 300;

function safeSegment(value, pattern, label) {
  if (typeof value !== "string" || !pattern.test(value) || value.includes("..") || value.startsWith("/")) {
    throw new Error(`${label} is not valid.`);
  }
  return value;
}

export function parseRepositoryRequest(payload) {
  const repository = typeof payload?.repository === "string" ? payload.repository.trim() : "";
  const [owner, repo, ...extra] = repository.split("/");
  if (extra.length) throw new Error("Repository must look like owner/name.");
  const path = safeSegment(payload?.path, PATH, "File path");
  if (!ALLOWED_EXTENSIONS.test(path)) throw new Error("Only source, config and text files can be read.");
  const ref = payload?.ref ? safeSegment(String(payload.ref).trim(), REF, "Branch or tag") : "HEAD";
  const start = Number.parseInt(payload?.startLine ?? "1", 10);
  return {
    owner: safeSegment(owner, OWNER, "Repository owner"),
    repo: safeSegment(repo, REPO, "Repository name"),
    path,
    ref,
    startLine: Number.isInteger(start) && start >= 1 ? start : 1,
  };
}

export async function readRepositoryFile(payload) {
  const request = parseRepositoryRequest(payload);
  const url = `https://raw.githubusercontent.com/${request.owner}/${request.repo}/${request.ref}/${request.path}`;
  const response = await fetch(url, { method: "GET", headers: { Accept: "text/plain" } });
  if (response.status === 404) throw new Error("That file was not found in a public GitHub repository.");
  if (!response.ok) throw new Error("GitHub could not return that file.");
  const declared = Number.parseInt(response.headers?.get?.("content-length") ?? "", 10);
  if (Number.isFinite(declared) && declared > MAX_FILE_BYTES) throw new Error("This file is larger than 200 KB. Choose a smaller file.");
  const body = await response.text();
  if (Buffer.byteLength(body, "utf8") > MAX_FILE_BYTES) throw new Error("This file is larger than 200 KB. Choose a smaller file.");

  const allLines = body.split("\n");
  const { counts, hits } = scanSignals(allLines);
  const from = request.startLine - 1;
  const window = allLines.slice(from, from + WINDOW_LINES);
  return {
    repository: `${request.owner}/${request.repo}`,
    ref: request.ref,
    path: request.path,
    url,
    totalLines: allLines.length,
    shownFromLine: request.startLine,
    shownToLine: request.startLine + window.length - 1,
    truncated: from + WINDOW_LINES < allLines.length,
    code: window.map((text, index) => `${request.startLine + index}: ${text}`).join("\n"),
    signalCounts: counts,
    signals: hits,
    note: "Signals are pattern matches over the whole file, not proof that a requirement is met. Cite line numbers from this result only.",
  };
}
