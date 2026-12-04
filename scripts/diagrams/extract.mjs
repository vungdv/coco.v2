// Finds the Mermaid diagrams in markdown files: every ```mermaid fenced block, with the line it starts on.
import { readdirSync, statSync } from 'node:fs'
import { extname, join } from 'node:path'

/**
 * @typedef {{ file: string, line: number, code: string }} Diagram
 * `line` is the 1-based line of the first line of code, just after the opening fence.
 */

/** All markdown files under `dir`, sorted, so reports come out in a stable order. */
export function markdownFiles(dir) {
  return readdirSync(dir, { recursive: true })
    .map((f) => join(dir, String(f)))
    .filter((f) => extname(f) === '.md' && statSync(f).isFile())
    .sort()
}

/**
 * The Mermaid blocks of one markdown text. An unclosed block runs to the end of the file, as CommonMark reads it.
 * @returns {Diagram[]}
 */
export function extractDiagrams(markdown, file) {
  const lines = markdown.split('\n')
  const diagrams = []
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].trim() !== '```mermaid') continue
    const start = i + 1
    let end = start
    while (end < lines.length && lines[end].trim() !== '```') end++
    diagrams.push({ file, line: start + 1, code: lines.slice(start, end).join('\n') })
    i = end
  }
  return diagrams
}
