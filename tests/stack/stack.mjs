// TEST ONLY. Starts a disposable local Supabase stack from official binaries, without Docker: PostgreSQL, Supabase Auth,
// PostgREST, a small gateway, a fake Google issuer and the built app. Loopback only, synthetic data only. See README.md.
import { execFileSync, spawn } from 'node:child_process';
import { createHmac, generateKeyPairSync, randomBytes, randomUUID } from 'node:crypto';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { startFakeGoogle } from './fake-google.mjs';
import { startGateway } from './gateway.mjs';

const here = dirname(fileURLToPath(import.meta.url));
export const repo = process.env.STACK_REPO ?? join(here, '..', '..');
const port = (name, fallback) => Number(process.env[name] ?? fallback);
export const ports = { pg: port('STACK_PG_PORT', 5611), auth: port('STACK_AUTH_PORT', 9611), rest: port('STACK_REST_PORT', 3611),
  gateway: port('STACK_GATEWAY_PORT', 9612), google: port('STACK_GOOGLE_PORT', 9613), app: port('STACK_APP_PORT', 3612) };
/** The marks of a host (STACK_APP_ENV, JSON): the same suite as if the app ran on Vercel or Netlify. `real`: as the real site; `review`: drafts are shown (a computer, a Vercel preview). */
export const marks = JSON.parse(process.env.STACK_APP_ENV ?? '{}'), real = marks.COCONENNE_SERVICE === 'production', test = Object.keys(marks).length > 0 && !real, review = !real;
export const jwtMode = process.env.STACK_JWT ?? 'es256';
export const gatewayUrl = `http://127.0.0.1:${ports.gateway}`, appUrl = `http://127.0.0.1:${ports.app}`;

const need = (name) => { const value = process.env[name]; if (!value || !existsSync(value)) throw new Error(`Set ${name} (see tests/stack/README.md).`); return value; };
const free = (number) => new Promise((resolve, reject) => { const probe = createServer().once('error', () => reject(new Error(`Port ${number} is in use.`))).listen(number, '127.0.0.1', () => probe.close(resolve)); });
const until = async (what, check, ms = 60_000) => {
  const end = Date.now() + ms;
  for (;;) { if (await check().catch(() => false)) return; if (Date.now() > end) throw new Error(`${what} did not become ready.`); await new Promise((r) => setTimeout(r, 100)); }
};
const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');

/**
 * The Auth server's Google provider has its issuer built in (GOTRUE_EXTERNAL_GOOGLE_URL is ignored). A copy of the
 * official binary gets that one constant replaced by a loopback issuer of exactly the same length; nothing else changes.
 */
const GOOGLE = 'https://accounts.google.com';
export const issuer = `http://127.0.0.1:${ports.google}/`.padEnd(GOOGLE.length, 'g');
function patchedAuth(source, target) {
  if (issuer.length !== GOOGLE.length) throw new Error('STACK_GOOGLE_PORT gives an issuer of the wrong length.');
  const bytes = readFileSync(source);
  let count = 0;
  for (let at = bytes.indexOf(GOOGLE); at !== -1; at = bytes.indexOf(GOOGLE, at + 1)) { bytes.write(issuer, at, 'latin1'); count += 1; }
  if (count !== 1) throw new Error(`Expected the Google issuer once in the Auth binary, found ${count}.`);
  writeFileSync(target, bytes); chmodSync(target, 0o755);
  if (process.platform === 'darwin') execFileSync('codesign', ['--force', '--sign', '-', target], { stdio: 'ignore' });
}

/** `appEnv`: extra settings for the app, e.g. a stand-in payment provider. `seed`: SQL run before the app starts, so nothing it keeps is older. */
export async function startStack({ appEnv = {}, seed = '' } = {}) {
  const bin = { pg: need('STACK_PG_BIN'), auth: need('STACK_AUTH_BIN'), migrations: need('STACK_AUTH_MIGRATIONS'), rest: need('STACK_POSTGREST_BIN') };
  if (!existsSync(join(repo, '.next', 'BUILD_ID'))) throw new Error('Run "pnpm build" first.');
  // next start would load these files, and with them real keys. Use a clean checkout.
  const env = readdirSync(repo).filter((name) => /^\.env/.test(name) && name !== '.env.example');
  if (env.length) throw new Error(`Refusing to run next to ${env.join(', ')}: use a clean checkout.`);
  for (const number of Object.values(ports)) await free(number);
  const work = mkdtempSync(join(process.env.STACK_WORK ?? tmpdir(), 'cn-stack-'));
  const sockets = mkdtempSync('/tmp/cnstk-'); // short: Unix socket paths are limited to about 100 bytes
  const children = new Map(), stops = [];
  const base = { PATH: process.env.PATH, LC_ALL: 'en_US.UTF-8', HOME: work, TZ: 'UTC' };
  const run = (name, command, args, extra, cwd = work) => {
    const out = openSync(join(work, `${name}.log`), 'a');
    const child = spawn(command, args, { cwd, env: { ...base, ...extra }, stdio: ['ignore', out, out] });
    children.set(name, child);
    return child;
  };
  const end = async (name) => {
    const child = children.get(name);
    if (!child || child.exitCode !== null || child.signalCode) return;
    await new Promise((resolve) => { child.once('exit', resolve); child.kill('SIGTERM'); setTimeout(() => child.kill('SIGKILL'), 8000).unref(); });
  };
  let db, pool;
  const stop = async () => {
    await end('app'); for (const item of stops) await item(); await end('rest'); await end('auth');
    await db?.end().catch(() => {}); await pool?.end().catch(() => {});
    if (existsSync(join(work, 'pg', 'postmaster.pid'))) execFileSync(join(bin.pg, 'pg_ctl'), ['-D', join(work, 'pg'), '-m', 'fast', '-w', 'stop'], { env: base, stdio: 'ignore' });
  };
  try {
    // 1. PostgreSQL and the roles of a hosted project.
    execFileSync(join(bin.pg, 'initdb'), ['-D', join(work, 'pg'), '-U', 'supabase_admin', '-A', 'trust', '-E', 'UTF8', '--locale=C'], { env: base, stdio: 'ignore' });
    execFileSync(join(bin.pg, 'pg_ctl'), ['-D', join(work, 'pg'), '-l', join(work, 'pg.log'), '-w', '-o', `-p ${ports.pg} -k ${sockets} -c listen_addresses=127.0.0.1 -c max_connections=200`, 'start'], { env: base, stdio: 'ignore' });
    const connect = (user, database = 'stack') => ({ host: '127.0.0.1', port: ports.pg, user, database, password: 'stack' });
    const root = new pg.Client(connect('supabase_admin', 'postgres'));
    await root.connect();
    await root.query('create role postgres login nosuperuser createdb createrole replication bypassrls');
    await root.query('create database stack owner postgres');
    await root.end();
    pool = new pg.Pool({ ...connect('supabase_admin'), max: 10 }); // the tests' own view of everything
    pool.on('error', () => {});
    await pool.query(readFileSync(join(here, 'hosted-bootstrap.sql'), 'utf8'));

    // 2. Auth: its own migrations, then the server.
    const authBin = join(work, 'auth-fake-google');
    patchedAuth(bin.auth, authBin);
    const secret = randomBytes(32).toString('hex');
    const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const signing = { ...privateKey.export({ format: 'jwk' }), kid: randomUUID(), alg: 'ES256', use: 'sig', key_ops: ['sign', 'verify'] };
    const { d: _d, ...verifying } = signing;
    const shared = { kty: 'oct', k: Buffer.from(secret).toString('base64url'), alg: 'HS256', kid: 'legacy' };
    const now = Math.floor(Date.now() / 1000);
    const apiKey = (role) => { const body = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ iss: 'supabase', role, iat: now, exp: now + 86_400 })}`; return `${body}.${createHmac('sha256', secret).update(body).digest('base64url')}`; };
    const keys = { anon: apiKey('anon'), service: apiKey('service_role') };
    const google = { clientId: 'fake-google-client', clientSecret: 'fake-google-secret' };
    const authEnv = {
      GOTRUE_DB_DRIVER: 'postgres', GOTRUE_DB_DATABASE_URL: `postgres://supabase_auth_admin:stack@127.0.0.1:${ports.pg}/stack?sslmode=disable`, DB_NAMESPACE: 'auth',
      GOTRUE_DB_MIGRATIONS_PATH: bin.migrations, API_EXTERNAL_URL: `${gatewayUrl}/auth/v1`, GOTRUE_API_HOST: '127.0.0.1', PORT: String(ports.auth), GOTRUE_API_PORT: String(ports.auth),
      GOTRUE_SITE_URL: appUrl, GOTRUE_URI_ALLOW_LIST: `${appUrl}/auth/callback`, GOTRUE_DISABLE_SIGNUP: 'false', GOTRUE_LOG_LEVEL: 'info',
      GOTRUE_JWT_SECRET: secret, GOTRUE_JWT_EXP: '3600', GOTRUE_JWT_AUD: 'authenticated', GOTRUE_JWT_DEFAULT_GROUP_NAME: 'authenticated', GOTRUE_JWT_ADMIN_ROLES: 'service_role', GOTRUE_JWT_ISSUER: `${gatewayUrl}/auth/v1`,
      ...(jwtMode === 'es256' ? { GOTRUE_JWT_KEYS: JSON.stringify([signing, { ...shared, key_ops: ['verify'] }]) } : {}),
      GOTRUE_EXTERNAL_EMAIL_ENABLED: 'false', GOTRUE_EXTERNAL_PHONE_ENABLED: 'false', GOTRUE_EXTERNAL_GOOGLE_ENABLED: 'true', GOTRUE_EXTERNAL_GOOGLE_CLIENT_ID: google.clientId,
      GOTRUE_EXTERNAL_GOOGLE_SECRET: google.clientSecret, GOTRUE_EXTERNAL_GOOGLE_REDIRECT_URI: `${gatewayUrl}/auth/v1/callback`,
      GOTRUE_MFA_TOTP_ENROLL_ENABLED: 'true', GOTRUE_MFA_TOTP_VERIFY_ENABLED: 'true', GOTRUE_SECURITY_REFRESH_TOKEN_ROTATION_ENABLED: 'true', GOTRUE_SECURITY_REFRESH_TOKEN_REUSE_INTERVAL: '10',
      ...(process.env.STACK_AUTH_AUDIT === 'off' ? { GOTRUE_AUDIT_LOG_DISABLE_POSTGRES: 'true' } : {}),
    };
    execFileSync(authBin, ['migrate'], { cwd: work, env: { ...base, ...authEnv }, stdio: ['ignore', openSync(join(work, 'auth-migrate.log'), 'a'), openSync(join(work, 'auth-migrate.log'), 'a')] });

    // 3. The application's migrations, one transaction per file, as the hosted project's non-superuser "postgres".
    db = new pg.Client(connect('postgres'));
    db.on('error', () => {});
    await db.connect();
    const migrations = readdirSync(join(repo, 'supabase', 'migrations')).filter((name) => name.endsWith('.sql')).sort();
    for (const file of migrations) {
      try { await db.query('begin'); await db.query(readFileSync(join(repo, 'supabase', 'migrations', file), 'utf8')); await db.query('commit'); }
      catch (error) { throw new Error(`Migration ${file}: ${error.message}`); }
    }

    if (seed) await pool.query(seed);

    const authUp = () => fetch(`http://127.0.0.1:${ports.auth}/health`).then((r) => r.ok);
    const startAuth = async () => { run('auth', authBin, ['serve'], authEnv); await until('Auth', authUp); };
    const accounts = new Map();
    const fake = await startFakeGoogle({ issuer, ...google, accounts });
    stops.push(fake.stop);
    await startAuth();

    // 4. PostgREST and the gateway.
    const jwks = jwtMode === 'es256' ? JSON.stringify({ keys: [{ ...verifying, key_ops: ['verify'] }, shared] }) : secret;
    run('rest', bin.rest, [], { PGRST_DB_URI: `postgres://authenticator:stack@127.0.0.1:${ports.pg}/stack`, PGRST_DB_SCHEMAS: 'public', PGRST_DB_ANON_ROLE: 'anon', PGRST_JWT_SECRET: jwks,
      PGRST_SERVER_HOST: '127.0.0.1', PGRST_SERVER_PORT: String(ports.rest), PGRST_DB_POOL: '40', PGRST_DB_EXTRA_SEARCH_PATH: 'public, extensions',
      ...(process.env.STACK_POSTGREST_LIBS ? { DYLD_FALLBACK_LIBRARY_PATH: process.env.STACK_POSTGREST_LIBS, LD_LIBRARY_PATH: process.env.STACK_POSTGREST_LIBS } : {}) });
    await until('PostgREST', () => fetch(`http://127.0.0.1:${ports.rest}/`).then((r) => r.status < 500));
    const gateway = await startGateway({ port: ports.gateway, authPort: ports.auth, restPort: ports.rest, keys });
    stops.push(gateway.stop);

    // 5. The built app, as in production, with account closure enabled.
    run('app', process.execPath, [join(repo, 'node_modules', 'next', 'dist', 'bin', 'next'), 'start', '--hostname', '127.0.0.1', '--port', String(ports.app)], {
      NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1', SUPABASE_URL: gatewayUrl, SUPABASE_PUBLISHABLE_KEY: keys.anon, SUPABASE_SECRET_KEY: keys.service,
      COCONENNE_SITE_URL: appUrl, COCONENNE_ACCOUNT_CLOSURE: 'enabled', COCONENNE_DEMO: '0', COCONENNE_SALES_MODE: 'commerce', ...appEnv, ...marks }, repo);
    await until('App', () => fetch(`${appUrl}/login?next=%2Fstudio`).then((r) => r.ok));
    return { work, db: pool, asPostgres: db, keys, accounts, authEnv, google: fake, gateway, migrations, stop,
      stopAuth: () => end('auth'), startAuth, authRunning: () => authUp().catch(() => false) };
  } catch (error) { console.error(`Logs: ${work}`); await stop().catch(() => {}); throw error; }
}
