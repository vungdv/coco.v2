// docs/WRITING-RULES.md §8: the style rules, checked on the source and on the rendered boxes.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { checkRendered, checkSource, readPalette } from '../style.mjs'

const HERE = 'classDef here fill:#e3f0ff,stroke:#2f6fcf,color:#0b2a5c'
const KEY = 'classDef key fill:#2f6fcf,stroke:#163d7a,stroke-width:3px,color:#ffffff'
const RULES = ['# Rules', '', '```mermaid', 'flowchart LR', '  classDef stray fill:red', '```', '',
  '## 8. Diagrams', '', '```mermaid', 'flowchart LR', '  a --> b', `  ${HERE}`, `  ${KEY}`, '```', '',
  '## References'].join('\n')
const palette = readPalette(RULES)
const diagram = (...lines) => ({ file: 'docs/x.md', line: 10, code: lines.join('\n') })
const anyFile = () => true
const messages = (problems) => problems.map((p) => `${p.line}: ${p.message}`)

describe('reading the palette from the rules', () => {
  it('Given the rules, Then the palette holds the classDef lines of §8 only, so the rules are the one definition', () => {
    assert.deepEqual([...palette], [['here', HERE], ['key', KEY]])
  })

  it('Given rules without §8, Then reading fails, so a renamed section cannot switch the check off', () => {
    assert.throws(() => readPalette('# Rules\n## 7. Self-check\n'), /no "## 8. Diagrams" section/)
  })

  it('Given a §8 without classDef lines, Then reading fails, so an empty palette cannot pass every diagram', () => {
    assert.throws(() => readPalette('# Rules\n\n## 8. Diagrams\n\nNo legend.\n'), /no classDef lines/)
  })
})

describe('checking the source', () => {
  it('Given a flowchart with legend classes and a link to a file that exists, Then there is no problem', () => {
    const d = diagram('flowchart LR', '  a --> b', `  ${HERE}`, '  class a here', '  click a "orders/1.requirements.md"')
    assert.deepEqual(checkSource(d, palette, anyFile), [])
  })

  it('Given a state diagram, Then it is allowed, as a lifecycle', () => {
    assert.deepEqual(checkSource(diagram('stateDiagram-v2', '  [*] --> A'), palette, anyFile), [])
  })

  it('Given the old graph keyword or another kind of diagram, Then it is reported on its line', () => {
    assert.deepEqual(messages(checkSource(diagram('%% note', 'graph TD', '  a --> b'), palette, anyFile)),
      ['11: use a flowchart or a stateDiagram-v2, not "graph" (§8 One question per diagram)'])
    assert.match(checkSource(diagram('sequenceDiagram'), palette, anyFile)[0].message, /not "sequenceDiagram"/)
  })

  it('Given a classDef whose colours differ from the legend, Then it is reported with the line to copy, so colours do not drift', () => {
    const d = diagram('flowchart LR', '  classDef here fill:#ffffff,stroke:#2f6fcf,color:#0b2a5c')
    assert.deepEqual(messages(checkSource(d, palette, anyFile)), [`11: classDef here differs from the legend; copy it exactly: ${HERE}`])
  })

  it('Given extra spaces in a legend classDef, Then it still matches, so only the colours matter', () => {
    assert.deepEqual(checkSource(diagram('flowchart LR', `  classDef  here   ${HERE.slice(14)}`), palette, anyFile), [])
  })

  it('Given a class that is not in the legend, Then it is reported with the allowed names', () => {
    assert.deepEqual(messages(checkSource(diagram('flowchart LR', '  classDef hot fill:red'), palette, anyFile)),
      ['11: class "hot" is not in the legend; use one of: here, key (§8 Colour by role)'])
  })

  it('Given one classDef for two names, Then it is reported, so each role keeps its own line', () => {
    assert.match(checkSource(diagram('flowchart LR', `  classDef here,key ${HERE.slice(14)}`), palette, anyFile)[0].message, /differs from the legend/)
  })

  it('Given style lines or an init directive, Then each is reported, so no diagram brings its own colours', () => {
    const d = diagram('%%{init: {"theme": "forest"}}%%', 'flowchart LR', '  style a fill:red', '  linkStyle 0 stroke:red')
    assert.deepEqual(messages(checkSource(d, palette, anyFile)), [
      '10: no init directives: the legend colours are the only theme (§8 Colour by role)',
      '12: no "style" lines: use a class from the legend (§8 Colour by role)',
      '13: no "linkStyle" lines: use a class from the legend (§8 Colour by role)',
    ])
  })

  it('Given a click link to a missing file, Then it is reported; a web link and an anchor are not, so links stay live', () => {
    const asked = []
    const exists = (target) => { asked.push(target); return target === 'orders/1.requirements.md' }
    const d = diagram('flowchart LR', '  click a "orders/1.requirements.md#2"', '  click b "gone.md"', '  click c href "https://mermaid.js.org"')
    assert.deepEqual(messages(checkSource(d, palette, exists)), ['12: click link "gone.md" points to no file (§8 Links)'])
    assert.deepEqual(asked, ['orders/1.requirements.md', 'gone.md'])
  })
})

describe('checking the rendered boxes', () => {
  const d = diagram('flowchart LR')
  const box = (id, classes, more = {}) => ({ id, kind: 'node', classes: ['node', 'default', ...classes], clickable: false, ...more })

  it('Given every box and subgraph with one legend class, Then there is no problem', () => {
    const boxes = [box('a', ['here']), box('g', ['hereGroup'], { kind: 'cluster' })]
    assert.deepEqual(checkRendered(d, boxes, new Map([...palette, ['hereGroup', '']]), { requireLinks: false }), [])
  })

  it('Given a box or a subgraph with no legend class, Then each is reported, so no box is left in default colours', () => {
    const boxes = [box('a', []), box('g', [], { kind: 'cluster' })]
    assert.deepEqual(messages(checkRendered(d, boxes, palette, { requireLinks: false })), [
      '10: box "a" has no class from the legend (§8 Colour by role)',
      '10: subgraph "g" has no class from the legend (§8 Colour by role)',
    ])
  })

  it('Given a box with two legend classes, Then it is reported, since a box has one role', () => {
    assert.match(checkRendered(d, [box('a', ['here', 'key'])], palette, { requireLinks: false })[0].message, /more than one legend class: here, key/)
  })

  it('Given the product map, When a box built here has no click link, Then it is reported; with a link it passes', () => {
    const boxes = [box('a', ['here']), box('b', ['key'], { clickable: true })]
    assert.deepEqual(messages(checkRendered(d, boxes, palette, { requireLinks: true })),
      ['10: box "a" is built here but has no click link to its capability (§2.1 Diagram rule)'])
  })

  it('Given a design doc, When a box built here has no click link, Then it passes, since links are a product map rule', () => {
    assert.deepEqual(checkRendered(d, [box('a', ['here'])], palette, { requireLinks: false }), [])
  })
})
