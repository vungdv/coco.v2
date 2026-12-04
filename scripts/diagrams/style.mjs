// The diagram style of docs/WRITING-RULES.md §8, as checks. Pure: no files, no browser.
// The palette (the allowed classDef lines) is read from the legends in §8, so the rules stay the one definition.
import { extractDiagrams } from './extract.mjs'

/** @typedef {import('./extract.mjs').Diagram} Diagram */
/** @typedef {{ file: string, line: number, message: string }} Problem */
/** @typedef {{ id: string, kind: 'node' | 'cluster', classes: string[], clickable: boolean }} RenderedBox */

export const RULES_SECTION = '## 8. Diagrams'
const KINDS = ['flowchart', 'stateDiagram-v2']
/** Classes a box built in this repo carries; in a linked file each one must have a `click` link. */
export const BUILT_HERE = ['here', 'key']

const squash = (s) => s.trim().replace(/\s+/g, ' ')

/**
 * The palette: class name → its classDef line, from the Mermaid legends in the rules' §8.
 * @returns {Map<string, string>}
 */
export function readPalette(rulesMarkdown) {
  const start = rulesMarkdown.indexOf(`\n${RULES_SECTION}\n`)
  if (start < 0) throw new Error(`WRITING-RULES has no "${RULES_SECTION}" section`)
  const next = rulesMarkdown.indexOf('\n## ', start + 1)
  const section = rulesMarkdown.slice(start, next < 0 ? undefined : next)
  const palette = new Map()
  for (const { code } of extractDiagrams(section, 'rules')) {
    for (const def of classDefs(code)) for (const name of def.names) palette.set(name, def.text)
  }
  if (palette.size === 0) throw new Error(`"${RULES_SECTION}" has no classDef lines in its legends`)
  return palette
}

function classDefs(code) {
  return code.split('\n').flatMap((text, i) => {
    const m = /^\s*classDef\s+(\S+)\s+\S/.exec(text)
    return m ? [{ names: m[1].split(','), text: squash(text), offset: i }] : []
  })
}

/**
 * Checks that need only the source: the kind of diagram, the classDef lines, no ad hoc colours, and link targets.
 * @param {Diagram} diagram
 * @param {Map<string, string>} palette
 * @param {(target: string) => boolean} linkExists whether a `click` target exists, relative to the markdown file
 * @returns {Problem[]}
 */
export function checkSource(diagram, palette, linkExists) {
  const problems = []
  const at = (offset, message) => problems.push({ file: diagram.file, line: diagram.line + offset, message })
  const lines = diagram.code.split('\n')

  const first = lines.findIndex((l) => l.trim() && !l.trim().startsWith('%%'))
  const kind = first < 0 ? '' : lines[first].trim().split(/\s+/)[0]
  if (!KINDS.includes(kind)) at(Math.max(first, 0), `use a flowchart or a stateDiagram-v2, not "${kind || 'nothing'}" (§8 One question per diagram)`)

  lines.forEach((text, i) => {
    if (/^\s*%%\{/.test(text)) at(i, 'no init directives: the legend colours are the only theme (§8 Colour by role)')
    if (/^\s*(style|linkStyle)\s/.test(text)) at(i, `no "${text.trim().split(/\s+/)[0]}" lines: use a class from the legend (§8 Colour by role)`)
    const click = /^\s*click\s+\S+\s+(?:href\s+)?"([^"]+)"/.exec(text)
    if (click && !/^[a-z]+:/i.test(click[1]) && !linkExists(click[1].split('#')[0])) at(i, `click link "${click[1]}" points to no file (§8 Links)`)
  })

  for (const def of classDefs(diagram.code)) {
    for (const name of def.names) {
      const expected = palette.get(name)
      if (!expected) at(def.offset, `class "${name}" is not in the legend; use one of: ${[...palette.keys()].join(', ')} (§8 Colour by role)`)
      else if (def.names.length > 1 || def.text !== expected) at(def.offset, `classDef ${name} differs from the legend; copy it exactly: ${expected}`)
    }
  }
  return problems
}

/**
 * Checks on the rendered diagram: every box and subgraph has one legend class, and in a linked file (the product
 * map) every box built here has a `click` link.
 * @param {Diagram} diagram
 * @param {RenderedBox[]} boxes
 * @param {Map<string, string>} palette
 * @param {{ requireLinks: boolean }} options
 * @returns {Problem[]}
 */
export function checkRendered(diagram, boxes, palette, { requireLinks }) {
  const problems = []
  const report = (message) => problems.push({ file: diagram.file, line: diagram.line, message })
  for (const box of boxes) {
    const roles = box.classes.filter((c) => palette.has(c))
    const what = box.kind === 'cluster' ? 'subgraph' : 'box'
    if (roles.length === 0) report(`${what} "${box.id}" has no class from the legend (§8 Colour by role)`)
    else if (roles.length > 1) report(`${what} "${box.id}" has more than one legend class: ${roles.join(', ')} (§8 Colour by role)`)
    else if (requireLinks && box.kind === 'node' && BUILT_HERE.includes(roles[0]) && !box.clickable) {
      report(`box "${box.id}" is built here but has no click link to its capability (§2.1 Diagram rule)`)
    }
  }
  return problems
}
