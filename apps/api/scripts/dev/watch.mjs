// `pnpm dev` (or `pnpm dev:api` from the root): recompiles on every change and restarts the API,
// but only after a compile with no errors. A change that does not compile leaves the running API
// as it was and shows the errors. Ctrl+C stops both processes.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const apiRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const tscBin = createRequire(import.meta.url).resolve('typescript/bin/tsc');

/** tsc ends every watch compile with "Found N errors. Watching for file changes." */
const COMPILE_DONE = /Found (\d+) errors?\. Watching for file changes\./;

let api = null;
let restarting = false;

function startApi() {
  api = spawn(process.execPath, ['dist/main.js'], { cwd: apiRoot, stdio: 'inherit' });
  api.on('exit', (code, signal) => {
    if (!restarting && signal === null) {
      console.log(`[dev] La API terminó (código ${code}). Se vuelve a levantar con el próximo cambio que compile.`);
    }
    api = null;
  });
}

function restartApi() {
  if (!api) return startApi();
  restarting = true;
  api.once('exit', () => {
    restarting = false;
    startApi();
  });
  api.kill();
}

const tsc = spawn(process.execPath, [tscBin, '-p', 'tsconfig.build.json', '--watch', '--preserveWatchOutput'], {
  cwd: apiRoot,
  stdio: ['ignore', 'pipe', 'inherit'],
});

tsc.stdout.setEncoding('utf8');
tsc.stdout.on('data', (chunk) => {
  process.stdout.write(chunk);
  const done = COMPILE_DONE.exec(chunk);
  if (!done) return;
  if (done[1] === '0') {
    console.log(api ? '[dev] Compiló: reiniciando la API…' : '[dev] Compiló: levantando la API…');
    restartApi();
  } else {
    console.log('[dev] Hay errores de compilación: la API sigue con la versión anterior.');
  }
});

function stop() {
  tsc.kill();
  api?.kill();
  process.exit(0);
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
tsc.on('exit', (code) => {
  api?.kill();
  process.exit(code ?? 0);
});
