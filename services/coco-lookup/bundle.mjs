// Makes the folder that is deployed: one edge function, a 404 page and robots.txt. Nothing else of this repository is in it.
//   node services/coco-lookup/bundle.mjs <new folder> <folder whose node_modules has esbuild, e.g. the Netlify CLI's>
// Prints every source file that went in and stops if one of them does not belong on this host.
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, '../..'), out = resolve(process.argv[2] ?? ''), tools = resolve(process.argv[3] ?? root);
if (!process.argv[2] || existsSync(out)) throw new Error('Give a folder that does not exist yet.');
const { build } = createRequire(join(tools, 'package.json'))('esbuild');
mkdirSync(join(out, 'netlify/edge-functions'), { recursive: true });
const file = join(out, 'netlify/edge-functions/coco.js');
const { metafile } = await build({ entryPoints: [join(here, 'netlify/edge-functions/coco.ts')], outfile: file, bundle: true, format: 'esm', platform: 'node', target: 'es2022', charset: 'utf8', legalComments: 'none', absWorkingDir: root, metafile: true,
  banner: { js: "import process from 'node:process';" } });
const inputs = Object.keys(metafile.outputs[Object.keys(metafile.outputs)[0]].inputs), own = inputs.filter((name) => !name.includes('node_modules')).sort();
const packages = [...new Set(inputs.filter((name) => name.includes('node_modules')).map((name) => /.*node_modules\/((?:@[^/]+\/)?[^/]+)/.exec(name)[1]))].sort();
const stray = own.filter((name) => !/^(services\/coco-lookup|lib\/(mcp|commerce|i18n|policies|site)|lib\/goods\/(goods|keys)\.ts|lib\/content\/content\.ts|lib\/catalog\.ts)/.test(name) || /studio|admin|server\.ts$|session|paddle|order|delivery/.test(name.replace('lib/mcp/server.ts', '')));
if (stray.length) throw new Error(`Not for this host: ${stray.join(', ')}`);
if (packages.some((name) => !['@modelcontextprotocol/sdk', 'ajv', 'ajv-formats', 'content-type', 'fast-deep-equal', 'fast-uri', 'json-schema-traverse', 'zod', 'zod-to-json-schema'].includes(name))) throw new Error(`Unexpected package: ${packages.join(', ')}`);
cpSync(join(here, 'public'), join(out, 'public'), { recursive: true });
writeFileSync(join(out, 'netlify.toml'), readFileSync(join(here, 'netlify.toml')));
console.log(JSON.stringify({ bytes: readFileSync(file).length, own, packages }, null, 1));
