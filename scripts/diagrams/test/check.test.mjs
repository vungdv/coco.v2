// docs/WRITING-RULES.md §8, end to end: real markdown files, real Mermaid in headless Chromium.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, describe, it } from 'node:test'
import { checkDocs } from '../check.mjs'
import { readPalette } from '../style.mjs'

const legend = [...readPalette(readFileSync('docs/WRITING-RULES.md', 'utf8')).values()]
const fence = (...lines) => ['```mermaid', ...lines, '```'].join('\n')

describe('checking a docs folder', () => {
  let dir
  const write = (file, text) => {
    mkdirSync(join(dir, file, '..'), { recursive: true })
    writeFileSync(join(dir, file), text)
  }
  const check = () => checkDocs({ docsDir: dir, rulesFile: join(dir, 'RULES.md'), linkedFiles: ['specs/README.md'] })
  const found = (problems) => problems.map((p) => `${p.file.slice(dir.length + 1)}:${p.line}: ${p.message}`)

  before(() => {
    dir = mkdtempSync(join(tmpdir(), 'diagrams-'))
    write('RULES.md', `# Rules\n\n## 8. Diagrams\n\n${fence('flowchart LR', '  a --> b', ...legend.map((l) => `  ${l}`), '  class a,b here')}\n`)
    write('specs/orders/1.requirements.md', '# Orders\n')
  })
  after(() => rmSync(dir, { recursive: true, force: true }))

  it('Given the repo\'s own rules, Then the palette has every role in the legends, so the docs are checked against all of them', () => {
    const names = [...readPalette(readFileSync('docs/WRITING-RULES.md', 'utf8')).keys()]
    assert.deepEqual(names, ['person', 'here', 'key', 'neighbour', 'outside', 'event', 'hereGroup', 'outsideGroup', 'active', 'done', 'stopped'])
  })

  it('Given styled diagrams of both kinds, Then all of them pass, and the rules\' own legend is checked too', async () => {
    write('specs/README.md', `# Map\n\n${fence('flowchart LR', '  p([Chef]) --> o["Orders"]', '  subgraph g ["Here"]', '    o', '  end',
      `  ${legend[0]}`, `  ${legend[2]}`, `  ${legend[6]}`, '  class p person', '  class o key', '  class g hereGroup',
      '  click o "orders/1.requirements.md"')}\n\n${fence('stateDiagram-v2', '  [*] --> Open', '  Open --> [*]',
      '  note right of Open', '    a note', '  end note', `  ${legend[8]}`, '  class Open active')}\n`)
    const { diagrams, problems } = await check()
    assert.deepEqual(found(problems), [])
    assert.equal(diagrams, 3)
  })

  it('Given a diagram that does not parse, Then it is reported with Mermaid\'s error, as GitHub would fail to draw it', async () => {
    write('specs/README.md', `# Map\n\n${fence('flowchart LR', '  a --> b(')}\n`)
    const { problems } = await check()
    assert.equal(problems.length, 1)
    assert.match(found(problems)[0], /^specs\/README\.md:4: does not render: Parse error/)
  })

  it('Given boxes with no class, a state with no class and a product map box with no link, Then each is reported', async () => {
    write('specs/README.md', `# Map\n\n${fence('flowchart LR', '  a["A"] --> b["B"]', `  ${legend[1]}`, '  class b here')}\n\n` +
      `${fence('stateDiagram-v2', '  [*] --> Open')}\n`)
    const { problems } = await check()
    assert.deepEqual(found(problems), [
      'specs/README.md:4: box "a" has no class from the legend (§8 Colour by role)',
      'specs/README.md:4: box "b" is built here but has no click link to its capability (§2.1 Diagram rule)',
      'specs/README.md:11: box "Open" has no class from the legend (§8 Colour by role)',
    ])
  })

  it('Given a design doc in the old style, Then the kind, the colours and the missing classes are all reported', async () => {
    write('specs/README.md', '# Map\n')
    write('specs/orders/2.design.md', `# Design\n\n${fence('graph TD', '  a --> b', '  style a fill:red')}\n`)
    const { problems } = await check()
    assert.deepEqual(found(problems), [
      'specs/orders/2.design.md:4: use a flowchart or a stateDiagram-v2, not "graph" (§8 One question per diagram)',
      'specs/orders/2.design.md:6: no "style" lines: use a class from the legend (§8 Colour by role)',
      'specs/orders/2.design.md:4: box "a" has no class from the legend (§8 Colour by role)',
      'specs/orders/2.design.md:4: box "b" has no class from the legend (§8 Colour by role)',
    ])
  })
})
