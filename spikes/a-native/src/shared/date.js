// Business days are in Vietnam, never UTC (spec S5). Moved from coco lib/date.ts unchanged.
export const TZ = 'Asia/Ho_Chi_Minh'

/** Today's date (YYYY-MM-DD) in Vietnam. */
export function todayVN(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

/** @param {string | null | undefined} s @returns {s is string} */
export function isValidDate(s) {
  return !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`))
}

/** e.g. "Saturday, November 21, 2026" (en-US) or "Thứ Bảy, 21 tháng 11, 2026" (vi-VN) */
export function formatLong(/** @type {string} */ date, locale = 'en-US') {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'full', timeZone: TZ }).format(new Date(`${date}T12:00:00+07:00`))
}

/** "Monday, 11/23" / "Thứ Hai, 23/11": the date in the talk bubble and the sheets (voice-commands R1.2, walk-in R3.1). */
export function formatShortDay(/** @type {string} */ date, locale = 'en-US') {
  return new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'numeric', timeZone: TZ })
    .format(new Date(`${date}T12:00:00+07:00`))
}

/** Shift a YYYY-MM-DD date by whole days (calendar arithmetic, no DST). */
export function addDays(/** @type {string} */ date, /** @type {number} */ days) {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** { weekday: "Monday", day: "Nov 23, 2026" } / { "Thứ Hai", "23 thg 11, 2026" } */
export function formatParts(/** @type {string} */ date, locale = 'en-US') {
  const d = new Date(`${date}T12:00:00+07:00`)
  return {
    weekday: new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: TZ }).format(d),
    day: new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', year: 'numeric', timeZone: TZ }).format(d),
  }
}

/** ISO timestamp → "HH:mm" (24h) in Vietnam time. */
export function formatTime(/** @type {string} */ iso) {
  return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: TZ }).format(new Date(iso))
}
