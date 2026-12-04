// "Is this customer already on the list?" (docs/specs/walk-in, Name_Match). Pure; moved from coco lib/nameMatch.ts.
// The whole name must be the same: case, word order and a leading title are ignored; accents are not.

// Only a leading one is dropped: these are also given names ("Minh Anh" is not "Anh Minh").
const TITLES = new Set(['chị', 'anh', 'em', 'cô', 'chú', 'bác', 'bà', 'ông', 'bạn'])

export function nameKey(name: string): string {
  const words = name.normalize('NFC').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  if (words.length > 1 && TITLES.has(words[0])) words.shift()
  return words.sort().join(' ')
}

/** The Day_Orders not delivered whose customer has this name (deleted orders are never listed). */
export function findMatches<O extends { customer_name: string; delivered: boolean }>(orders: O[], name: string): O[] {
  const key = nameKey(name)
  return key ? orders.filter((o) => !o.delivered && nameKey(o.customer_name) === key) : []
}

/** R1.3: the words heard, as a name: no trailing punctuation from speech recognition, no extra spaces. */
export const cleanName = (heard: string) => heard.normalize('NFC').replace(/\s+/g, ' ').replace(/^[\s.,!?]+|[\s.,!?]+$/g, '')
