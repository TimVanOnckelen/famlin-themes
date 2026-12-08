import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { validateAll } from './lib/run.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const { errors, themes, famlinDir } = await validateAll(root)
if (errors.length) {
  console.error(errors.map((e) => `error: ${e}`).join('\n'))
  console.error(`\n${errors.length} problem(s) found`)
  process.exit(1)
}
console.log(`ok: ${themes.length} theme(s) valid (Famlin checkout: ${famlinDir})`)
