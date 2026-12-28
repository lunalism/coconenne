// Hides credentials in whatever passes through: `command 2>&1 | node scripts/mask-secrets.mjs`. Use it for anything that prints
// headers, cookies, redirects, environment values or a host's command line output. It says what kind was hidden, never the value.
import { pathToFileURL } from 'node:url';
import { createInterface } from 'node:readline';

const kinds = [
  ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)/g],
  ['JWT', /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}(\.[A-Za-z0-9_-]*)?/g],
  ['Supabase key', /\b(sb_(secret|publishable)_|sbp_)[A-Za-z0-9_-]{6,}/g],
  ['access token', /\b(nfp_|nfc_|nfo_|ghp_|gho_|ghs_|ghu_|github_pat_|vercel_|vcp_|sk-|pdl_[a-z]+_|GOCSPX-|ya29\.)[A-Za-z0-9_.-]{8,}/g],
  ['Telegram token', /\b\d{8,10}:[A-Za-z0-9_-]{30,}/g],
];
// A named value: everything after the name goes, whatever it looks like.
const header = /^(\s*[<>*]?\s*(?:authorization|proxy-authorization|cookie|set-cookie|apikey|x-api-key|x-nf-[a-z-]*token)\s*:\s*).+$/gim;
const named = /((?:access_token|refresh_token|id_token|provider_token|client_secret|token_hash|code_verifier|password|passwd|secret(?:_key)?|api_?key|jwt|token|nf_jwt|nf_edge|code)["']?\s*[=:]\s*["']?)(?!\[hidden)[^\s"'&;,)}]{6,}/gi;

export function maskSecrets(text) {
  let out = String(text);
  for (const [name, pattern] of kinds) out = out.replace(pattern, `[hidden: ${name}]`);
  return out.replace(header, '$1[hidden: header]').replace(named, '$1[hidden: value]');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let inKey = false;
  for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
    if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(line)) { inKey = !/-----END/.test(line); console.log('[hidden: private key]'); continue; }
    if (inKey) { inKey = !/-----END/.test(line); continue; }
    console.log(maskSecrets(line));
  }
}
