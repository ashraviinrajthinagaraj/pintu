// All of Pintu's scripts in one small file, js/app.min.js: the page loads that,
// not the 180-odd files in js/, which a phone would fetch one after another as
// they import each other. js/config.js (the settings) and js/lang/ (a language
// each, only for whoever uses it) stay files of their own.
//
//   node scripts/bundle.mjs            writes it (needs esbuild, see below)
//   node scripts/bundle.mjs --check    says whether it's up to date (needs nothing)
//
// Its first line has the fingerprint of the files it was made from, which
// tests/bundle.test.js checks, so a change to js/ can't go out without it.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
export const OUT = 'js/app.min.js';

export async function fingerprint() {
  const names = [];
  for (const dir of ['js/', 'js/cast/']) {
    for (const f of await readdir(new URL(dir, root))) if (f.endsWith('.js') && f !== 'app.min.js' && f !== 'config.js') names.push(dir + f);
  }
  const hash = createHash('sha256');
  for (const n of names.sort()) hash.update(n).update('\0').update(await readFile(new URL(n, root))).update('\0');
  return hash.digest('hex').slice(0, 16);
}

export const madeFrom = async () => /^\/\* ([0-9a-f]{16}) \*\//.exec(await readFile(new URL(OUT, root), 'utf8').catch(() => ''))?.[1] || null;

async function build() {
  const require = createRequire(import.meta.url);
  const from = (p) => { try { return require(p); } catch { return null; } };
  const esbuild = from('esbuild') || from('/opt/npm-tools/node_modules/esbuild');
  if (!esbuild) throw new Error('esbuild is needed: npm install esbuild');
  const out = await esbuild.build({
    entryPoints: [fileURLToPath(new URL('js/app.js', root))],
    bundle: true, format: 'esm', minify: true, write: false, target: 'es2022', charset: 'utf8', legalComments: 'none',
    external: ['./config.js', '../config.js', './lang/*'],
  });
  const code = out.outputFiles[0].text;
  if (/from"\.\.\/config\.js"/.test(code)) throw new Error('config.js asked for from the wrong folder');
  await writeFile(new URL(OUT, root), `/* ${await fingerprint()} */\n${code}`);
  console.log(`${OUT}: ${Math.round(code.length / 1024)} KB`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--check')) {
    const ok = (await madeFrom()) === (await fingerprint());
    console.log(ok ? 'up to date' : 'js/ has changed since: node scripts/bundle.mjs');
    process.exitCode = ok ? 0 : 1;
  } else await build();
}
