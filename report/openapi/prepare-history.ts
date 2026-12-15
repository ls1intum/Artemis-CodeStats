import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import {
  chronological,
  historyBuilder,
} from '../../src/features/openapi/history'
import { readManifest, readSnapshot } from './artifacts'

const output = fileURLToPath(new URL('../../public/openapi/', import.meta.url))
const destination = new URL('../../src/generated/', import.meta.url)
const manifest = await readManifest(output)
const { append, archive } = historyBuilder()
for (const entry of chronological(manifest)) {
  const { snapshot } = await readSnapshot(output, entry)
  append(entry, snapshot)
}
await mkdir(destination, { recursive: true })
await writeFile(
  new URL('openapi-history.json', destination),
  JSON.stringify(archive),
)
console.log(`Prepared ${manifest.snapshots.length} verified OpenAPI snapshots`)
