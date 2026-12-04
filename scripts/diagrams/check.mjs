// Checks every diagram under a docs folder against the rules' §8: it renders, and it keeps the legend's style.
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { extractDiagrams, markdownFiles } from './extract.mjs'
import { createRenderer } from './render.mjs'
import { checkRendered, checkSource, readPalette } from './style.mjs'

/** @typedef {import('./style.mjs').Problem} Problem */

/**
 * @param {{ docsDir: string, rulesFile: string, linkedFiles: string[] }} options
 *   linkedFiles: the files (relative to docsDir) whose boxes built here must link to their capability
 * @returns {Promise<{ diagrams: number, problems: Problem[] }>}
 */
export async function checkDocs({ docsDir, rulesFile, linkedFiles }) {
  const palette = readPalette(readFileSync(rulesFile, 'utf8'))
  const diagrams = markdownFiles(docsDir).flatMap((f) => extractDiagrams(readFileSync(f, 'utf8'), f))
  const problems = []
  const renderer = await createRenderer()
  try {
    for (const diagram of diagrams) {
      const linkExists = (target) => existsSync(join(dirname(diagram.file), target))
      problems.push(...checkSource(diagram, palette, linkExists))
      const result = await renderer.render(diagram.code)
      if ('error' in result) {
        problems.push({ file: diagram.file, line: diagram.line, message: `does not render: ${result.error}` })
        continue
      }
      const requireLinks = linkedFiles.includes(relative(docsDir, diagram.file))
      problems.push(...checkRendered(diagram, result.boxes, palette, { requireLinks }))
    }
  } finally {
    await renderer.close()
  }
  return { diagrams: diagrams.length, problems }
}
