// Checks every Mermaid diagram under docs/ against docs/WRITING-RULES.md §8. Exit code 1 when any fails.
// Usage: npm run check:diagrams   (needs Playwright's Chromium: npx playwright install chromium)
// On GitHub Actions each problem is also written as an error annotation on its line.
import { checkDocs } from './diagrams/check.mjs'

const { diagrams, problems } = await checkDocs({
  docsDir: 'docs',
  rulesFile: 'docs/WRITING-RULES.md',
  linkedFiles: ['specs/README.md'], // the product map: §2.1 Diagram rule
})

for (const { file, line, message } of problems) {
  console.error(`${file}:${line}: ${message}`)
  if (process.env.GITHUB_ACTIONS) console.log(`::error file=${file},line=${line}::${message.replace(/%/g, '%25').replace(/\n/g, '%0A')}`)
}
console.log(problems.length
  ? `${problems.length} problem(s) in ${diagrams} diagram(s). The style is in docs/WRITING-RULES.md §8.`
  : `${diagrams} diagram(s) follow docs/WRITING-RULES.md §8.`)
process.exitCode = problems.length ? 1 : 0
