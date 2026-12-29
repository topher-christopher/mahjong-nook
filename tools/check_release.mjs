// Fails the release build if any tester shortcut made it into the bundle.
import { readFileSync, readdirSync } from 'node:fs'
const dir = 'dist/bundle/'
const hits = readdirSync(dir).filter((f) => f.endsWith('.js')).filter((f) => /Tester tools|Skip the paywall|Add sample progress|For testers/.test(readFileSync(dir + f, 'utf8')))
if (hits.length) { console.error(`Tester tools found in release build: ${hits.join(', ')}`); process.exit(1) }
console.log('Release check passed: no tester tools in the bundle.')
