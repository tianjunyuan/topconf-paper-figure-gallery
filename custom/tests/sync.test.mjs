import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {repository} from '../sync.mjs'
test('detect commits; reject divergence, conflict and large changes without moving stable',()=>{
 const dir=mkdtempSync(join(tmpdir(),'figureforge-test-'))
 const {git,sha,candidate,fastForward}=repository(dir)
 git('init','-b','upstream-main')
 function commit(name,value){
   writeFileSync(join(dir,name),value)
   git('add',name)
   git('-c','user.name=Test','-c','user.email=test@example.invalid','commit','-m','fixture')
 }
 commit('README.md','one')
 git('switch','-c','custom-api')
 commit('README.md','custom')
 const stable=sha('HEAD')
 assert.equal(candidate(stable,'upstream-main'),null)
 git('switch','-c','source','upstream-main')
 commit('paper.md','two')
 const next=sha('HEAD')
 assert.match(candidate(stable,next).tree,/^[0-9a-f]{40,64}$/)
 fastForward('upstream-main',next)
 assert.equal(sha('upstream-main'),next)
 assert.throws(()=>fastForward('upstream-main',stable),/fast-forward/)
 commit('README.md','conflict')
 assert.throws(()=>candidate(stable,'source'),/conflict/)
 git('switch','-c','major',next)
 commit('AGENTS.md','changed')
 assert.throws(()=>candidate(stable,'major'),/Manual/)
 assert.equal(sha('custom-api'),stable)
})
