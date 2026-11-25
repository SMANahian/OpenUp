// Copies the Stockfish WebAssembly engine (lite, single-threaded) from node_modules into
// public/engine/, named after the package version so browsers never mix an old .wasm with
// a new loader. Runs before `npm run dev` and `npm run build`.
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
const pkgDir = join(root, 'node_modules', 'stockfish')
const pkg = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'))
const out = join(root, 'public', 'engine')

mkdirSync(out, { recursive: true })
for (const f of readdirSync(out)) rmSync(join(out, f))

const build = `stockfish-${pkg.buildVersion}-lite-single`
copyFileSync(join(pkgDir, 'bin', `${build}.js`), join(out, `stockfish-${pkg.version}.js`))
copyFileSync(join(pkgDir, 'bin', `${build}.wasm`), join(out, `stockfish-${pkg.version}.wasm`))
copyFileSync(join(pkgDir, 'Copying.txt'), join(out, 'COPYING.txt'))
console.log(`Stockfish ${pkg.version} (lite, single-threaded) copied to public/engine/`)
