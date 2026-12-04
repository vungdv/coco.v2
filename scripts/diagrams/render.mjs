// Renders Mermaid diagrams with the real Mermaid library in headless Chromium, as a markdown viewer would,
// and reads back each box and subgraph with its classes. A diagram that fails here fails on GitHub too.
import { chromium } from '@playwright/test'
import { createRequire } from 'node:module'

const MERMAID = createRequire(import.meta.url).resolve('mermaid/dist/mermaid.min.js')

/** @typedef {import('./style.mjs').RenderedBox} RenderedBox */
/** @typedef {{ error: string } | { boxes: RenderedBox[] }} RenderResult */

/** @returns {Promise<{ render: (code: string) => Promise<RenderResult>, close: () => Promise<void> }>} */
export async function createRenderer() {
  const browser = await chromium.launch()
  const page = await browser.newPage()
  await page.addScriptTag({ path: MERMAID })
  await page.evaluate(() => window.mermaid.initialize({ startOnLoad: false, securityLevel: 'strict' }))
  let count = 0
  return {
    render: (code) => page.evaluate(async ({ code, id }) => {
      try {
        const { svg } = await window.mermaid.render(id, code)
        const host = document.createElement('div')
        host.innerHTML = svg // parsed as HTML: the labels hold HTML that an XML parser rejects
        const name = (g) => g.id.slice(id.length + 1).replace(/^(flowchart|state)-/, '').replace(/-\d+$/, '')
        const isState = /^\s*stateDiagram/.test(code.replace(/^\s*%%.*$/gm, ''))
        const boxes = [...host.querySelectorAll('g.node, g.cluster')]
          // In a state diagram only the states take a class: start, end and notes do not.
          .filter((g) => !isState || g.classList.contains('statediagram-state'))
          .map((g) => ({
            id: name(g),
            kind: g.classList.contains('cluster') ? 'cluster' : 'node',
            classes: [...g.classList],
            clickable: g.classList.contains('clickable'),
          }))
        return { boxes }
      } catch (e) {
        document.getElementById('d' + id)?.remove() // Mermaid leaves its error drawing in the page
        return { error: String(e?.message ?? e).split('\n').filter(Boolean).join(' · ') }
      }
    }, { code, id: `diagram${++count}` }),
    close: () => browser.close(),
  }
}
