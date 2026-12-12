// Runs tests/postgres/studio-throttle.mjs and keeps its evidence: every run gets its own directory
// test-logs/postgres/<UTC time>-pid<pid>/ (git-ignored; outside test-results/, which Playwright clears) with
//   stdout.log   everything the script printed to stdout (START/PASS lines, the final EXIT line)
//   stderr.log   everything it printed to stderr (FAIL with scenario, actual/expected, stacks, cleanup errors)
//   status.json  start/end time, exit code, signal, the last scenario started, the failure line, Node version
// Output is also shown in the terminal as it happens. The wrapper exits with the script's status (1 if it was
// killed by a signal), so `pnpm test:postgres` still fails when the checks fail. Logs contain synthetic test data
// only (the script uses synthetic ids and TEST ONLY text); no keys are passed to it.
//
//   pnpm test:postgres                 (PGHOST/PGPORT/PGUSER as described in studio-throttle.mjs)
//   PG_TEST_LOG_DIR=/some/dir pnpm test:postgres
import { spawn } from 'node:child_process';
import { createWriteStream, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const started = new Date();
const dir = join(process.env.PG_TEST_LOG_DIR ?? join(here, '..', '..', 'test-logs', 'postgres'),
  `${started.toISOString().replace(/[:.]/g, '-')}-pid${process.pid}`);
mkdirSync(dir, { recursive: true });
const out = createWriteStream(join(dir, 'stdout.log'));
const err = createWriteStream(join(dir, 'stderr.log'));
let lastScenario = null;
let failure = null;
let tail = '';

const child = spawn(process.execPath, [join(here, 'studio-throttle.mjs')], { stdio: ['ignore', 'pipe', 'pipe'], env: process.env });
child.stdout.on('data', (chunk) => {
  process.stdout.write(chunk);
  out.write(chunk);
  tail = (tail + chunk.toString()).slice(-4000);
  for (const match of tail.matchAll(/^START (.+?) \(/gm)) lastScenario = match[1];
});
child.stderr.on('data', (chunk) => {
  process.stderr.write(chunk);
  err.write(chunk);
  const match = chunk.toString().match(/^FAIL during .*$/m);
  if (match && !failure) failure = match[0];
});
// Forward an interrupt so the script's cleanup runs; the signal is recorded either way.
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));

child.on('close', (code, signal) => {
  const status = {
    started: started.toISOString(), ended: new Date().toISOString(), exit_code: code, signal,
    last_scenario: lastScenario, failure, node: process.version, pghost_is_socket: (process.env.PGHOST ?? '').startsWith('/'),
  };
  const finish = () => {
    writeFileSync(join(dir, 'status.json'), `${JSON.stringify(status, null, 2)}\n`);
    console.error(`postgres run log: ${dir} (exit ${code ?? 'none'}${signal ? `, signal ${signal}` : ''}, last scenario ${lastScenario ?? 'none'})`);
    process.exit(code ?? 1);
  };
  let open = 2;
  const done = () => { open -= 1; if (!open) finish(); };
  out.end(done);
  err.end(done);
});
