// docs/WRITING-RULES.md §8: every Mermaid diagram in the docs is found, so none escapes the check.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { extractDiagrams } from '../extract.mjs'

describe('finding diagrams in markdown', () => {
  it('Given two mermaid blocks, Then both are found with the line their code starts on, so problems point at the right line', () => {
    const md = ['# Title', '', '```mermaid', 'flowchart LR', '  a --> b', '```', 'text', '```mermaid', 'stateDiagram-v2', '```'].join('\n')
    assert.deepEqual(extractDiagrams(md, 'x.md'), [
      { file: 'x.md', line: 4, code: 'flowchart LR\n  a --> b' },
      { file: 'x.md', line: 9, code: 'stateDiagram-v2' },
    ])
  })

  it('Given other fenced blocks, Then they are not diagrams, so code samples are not checked as diagrams', () => {
    const md = ['```js', 'const a = 1', '```', '```', 'flowchart LR', '```'].join('\n')
    assert.deepEqual(extractDiagrams(md, 'x.md'), [])
  })

  it('Given a block that is never closed, Then it runs to the end of the file, so a missing fence does not hide it', () => {
    assert.deepEqual(extractDiagrams('```mermaid\nflowchart LR\n  a', 'x.md'), [{ file: 'x.md', line: 2, code: 'flowchart LR\n  a' }])
  })
})
