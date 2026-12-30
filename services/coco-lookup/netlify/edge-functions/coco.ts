// The only thing this host runs. Everything else it is asked for is a 404 (netlify.toml).
// An edge function and no serverless function behind it: the request, and with it the caller’s number that the telephone service
// attaches, is answered at the edge and is not sent on to the function region in the United States (docs/MCP.md).
import { lookup } from '../../lookup.ts';

declare const Netlify: { env: { get(name: string): string | undefined } };
export default lookup((name) => Netlify.env.get(name));
// `fail` is the default for onError and has to stay: an error must never let a request past this file.
export const config = { path: '/api/mcp/coco', onError: 'fail', rateLimit: { windowLimit: 180, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
