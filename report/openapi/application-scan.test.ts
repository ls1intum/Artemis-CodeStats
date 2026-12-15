import test from 'node:test'
import assert from 'node:assert/strict'
import { applicationScan } from './application-scan'

test('only the literal application scan is used, preserving exclusions and source lines', () => {
  const script = `// "-Dspringdoc.packages-to-scan=ignored.web",
/* "-Dspringdoc.packages-to-scan=old.web", */
jvmArgs=[
 "-Dspringdoc.packages-to-scan=" + (openApiGroup
 ? "a.root" : "a.root.core.web,a.root.quiz.web"),
 "-Dspringdoc.paths-to-exclude=/api/internal/**,/api/quiz/*/start",]`
  assert.deepEqual(applicationScan(script), {
    packages: ['a.root.core.web', 'a.root.quiz.web'],
    line: 4,
    exclusions: ['/api/internal/**', '/api/quiz/*/start'],
  })
  assert.equal(applicationScan(script + script), undefined)
  assert.equal(
    applicationScan(script.replace('openApiGroup', 'other')),
    undefined,
  )
  assert.equal(
    applicationScan('"-Dspringdoc.packages-to-scan=" + custom,'),
    undefined,
  )
})
