import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const data=JSON.parse(readFileSync('forge/data/figures.json'))
assert(data.length>0&&data.every(x=>x.title&&x.image))
console.log('Catalog:',data.length)
for(const path of ['custom/ui.mjs','custom/update.mjs','custom/local-server/cli.mjs','custom/providers/transport.mjs','custom/providers/local-search.mjs','custom/providers/personal.mjs','custom/providers/precision.mjs']){
  execFileSync(process.execPath,['--check',path],{stdio:'inherit'})
}
execFileSync(process.execPath,['--test','forge/test-chat-api.mjs','forge/test-image-api.mjs',
 'forge/test-openai-pdf.mjs','forge/test-reconstruction-core.mjs','forge/test-parser-model-catalog.mjs',
 'forge/test-editable-export.mjs','services/server-retrieval/api.test.mjs',
 'forge/test-bitmap-quality-guards.mjs','forge/test-owned-repair-regions.mjs','forge/test-repair-queue.mjs',
 'custom/tests/api.test.mjs','custom/tests/sync.test.mjs'],{stdio:'inherit'})
