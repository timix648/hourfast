// node build.mjs <out dir>. Run from wallet/ after npm install in server/.
import { build } from '../server/node_modules/esbuild/lib/main.js'; import { copyFileSync, mkdirSync } from 'node:fs'; import { createRequire } from 'node:module';
const out = process.argv[2], r = new URL('../server/node_modules/', import.meta.url).pathname; mkdirSync(out + '/wasm', { recursive: true });
await build({ entryPoints: [new URL('./index.mjs', import.meta.url).pathname], outfile: out + '/wallet.js', bundle: true, format: 'esm', minify: true, target: 'es2022', nodePaths: [r], platform: 'browser', external: ['node:fs/promises', 'ws'], logLevel: 'warning' });
copyFileSync(r + 'fiber-lsp-sdk/dist/wasm/fiber_lsp_sdk_wasm_bg.wasm', out + '/wasm/fiber_lsp_sdk_wasm_bg.wasm'); copyFileSync(out + '/wasm/fiber_lsp_sdk_wasm_bg.wasm', out + '/fiber_lsp_sdk_wasm_bg.wasm'); console.log('built'); // the SDK's loader looks in both places
