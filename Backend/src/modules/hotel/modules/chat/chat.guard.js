// Keeps guests and hosts from taking a booking outside the app (the platform earns its commission on the booking).
// A message is checked for phone numbers (digits, words, Hindi words, emoji, leetspeak), e-mails, links, handles and
// "call me / pay direct" phrases. Digits sent in pieces across several messages are added up as well.

export const MAX_DIGITS = 7 // a phone number: 7 digits or more in a row is blocked
export const TRAIL_MINUTES = 10 // digit pieces sent within this time are added together
export const MIN_PIECE = 3 // a run of at least this many digits is remembered as a piece of a number
export const MAX_STRIKES = 3 // blocked messages before the sender is muted
export const MUTE_HOURS = 24

const WORDS = {
  zero: 0, oh: 0, o: 0, shunya: 0, sunya: 0, one: 1, ek: 1, two: 2, teen: 3, three: 3, tin: 3, four: 4, char: 4, chaar: 4, five: 5, paanch: 5, panch: 5, pach: 5,
  six: 6, chhe: 6, chhah: 6, cheh: 6, che: 6, chah: 6, seven: 7, saat: 7, sat: 7, eight: 8, aath: 8, ath: 8, nine: 9, nau: 9, nav: 9,
}
const WEAK = { do: 2 } // "do" is also English: it counts only inside a run that already has digits or number words
const MULTI = { double: 2, dabal: 2, dubble: 2, triple: 3 }
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '!': 'i', $: 's' }

const DEVANAGARI = 0x966
const ARABIC_INDIC = 0x660
const EXT_ARABIC = 0x6f0

function foldDigits(text) {
  return text.replace(/[०-९٠-٩۰-۹]/g, (c) => {
    const cp = c.codePointAt(0)
    return String(cp >= DEVANAGARI && cp <= DEVANAGARI + 9 ? cp - DEVANAGARI : cp >= ARABIC_INDIC && cp <= ARABIC_INDIC + 9 ? cp - ARABIC_INDIC : cp - EXT_ARABIC)
  })
}

const HINDI_WORDS = [
  [/शून्य|सिफर/g, ' zero '], [/\bएक\b/g, ' ek '], [/\bदो\b/g, ' two '], [/तीन/g, ' teen '], [/चार/g, ' char '], [/पाँच|पांच/g, ' paanch '],
  [/\bछह\b|\bछः\b|\bछे\b/g, ' chhe '], [/सात/g, ' saat '], [/आठ/g, ' aath '], [/\bनौ\b/g, ' nau '],
]

/** Lower case, one script for digits, keycap emoji and invisible characters removed. */
export function normalize(input) {
  let t = String(input || '').normalize('NFKC').toLowerCase()
  t = t.replace(/[​-‏⁠︎️⃣]/g, '')
  t = foldDigits(t)
  for (const [re, to] of HINDI_WORDS) t = t.replace(re, to)
  return t
}

// booking codes, dates and times are not phone numbers
function dropSafe(t) {
  return t
    .replace(/\b(?:bk|ht|vl|usr|own)[-\s]?\d+\b/g, ' ')
    .replace(/\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b/g, ' ')
    .replace(/\b\d{1,2}:\d{2}\s*(?:am|pm)?\b/g, ' ')
}

/**
 * Walks the message and collects the runs of digits / number words.
 * Returns the longest run ({digits, words}) and every run as a digit string.
 */
export function numberRuns(input) {
  const text = dropSafe(normalize(input))
  const tokens = text.split(/[^a-z0-9!$]+|\/+/).filter(Boolean)
  const runs = []
  let cur = { d: '', words: 0 }
  let mult = 1
  const flush = () => { if (cur.d) runs.push(cur); cur = { d: '', words: 0 }; mult = 1 }
  const add = (n, isWord) => { cur.d += String(n).repeat(mult); if (isWord) cur.words += 1; mult = 1 }
  const word = (w, inRun) => {
    if (w in MULTI) { mult = MULTI[w]; return true }
    if (w in WORDS) { add(WORDS[w], true); return true }
    if (inRun && w in WEAK) { add(WEAK[w], true); return true }
    return false
  }
  for (const tok of tokens) {
    if (/^\d+$/.test(tok)) { cur.d += tok; continue }
    if (/^[a-z]+$/.test(tok)) {
      if (word(tok, !!cur.d)) continue
      if (tok === 'x' && cur.d) continue // 9-8-x-7: filler inside a number
      flush(); continue
    }
    // leetspeak word: n1ne, z3ro, s!x
    const leet = tok.replace(/[013457!$]/g, (c) => LEET[c])
    if (/[a-z]/.test(tok) && /[013457!$]/.test(tok) && leet !== tok && (leet in WORDS || leet in MULTI) && word(leet, !!cur.d)) continue
    // 9eight7: pieces of digits and letters stuck together
    let hit = false
    for (const piece of tok.match(/\d+|[a-z]+/g) || []) {
      if (/^\d+$/.test(piece)) { cur.d += piece; hit = true } else if (word(piece, !!cur.d)) hit = true
      else { flush(); hit = false }
    }
    if (!hit) flush()
  }
  flush()
  return runs
}

const PHRASES = [
  [/\b(?:call|ring|phone)\s+(?:me|us)\b/, 'call-me'],
  [/\bmy\s+(?:phone|number|num|no\.?|contact|mobile|mob|cell|whats\s*app|insta|id)\b/, 'my-number'],
  [/\b(?:number|num|no\.?|contact|mobile)\s+(?:de\s*do|dedo|de|do|bhej|bhejo|send|share|dena|dijiye|dijie)\b/, 'ask-number'],
  [/\b(?:direct|offline|outside)\s+(?:payment|pay|booking|book|deal)\b/, 'direct-deal'],
  [/\b(?:pay|book|booking)\s+(?:directly|outside|offline|off\s*app)\b/, 'direct-deal'],
  [/\boff\s*app\b|\bwithout\s+(?:the\s+)?app\b|\bapp\s+ke\s+bina\b|\bapp\s+ke\s+bahar\b/, 'off-app'],
  [/\bcommission\b/, 'commission'],
  [/\b(?:ig|insta|snap|snapchat|tg|fb|facebook)\s*(?:id|handle)?\s*[:=-]/, 'handle'],
  [/(?:^|\s)@[a-z0-9_.]{3,}/, 'handle'],
  [/[a-z0-9._-]{2,}@(?:ok[a-z]+|ybl|ibl|axl|paytm|upi|sbi|hdfcbank|icici|apl|fbl)\b/, 'upi-id'],
  [/\b(?:whats\s*app|watsapp|whatsap|wapp|telegram|insta(?:gram)?|gpay|google\s*pay|phone\s*pe|phonepe|paytm|signal|skype)\b/, 'app-name'],
]

const EMAIL = /[\w.+-]+\s*(?:@|\(at\)|\[at\])\s*[\w-]+(?:\s*(?:\.|\(dot\))\s*[\w-]+)+/i
const LINK = /(?:https?:\/\/|www\.|wa\.me\/|t\.me\/)\S+|\b[a-z0-9-]+\.(?:com|io|net|org|app)\b/i

/**
 * `trail` is the list of recent digit pieces this sender already sent ({ at, d }).
 * Returns { blocked, rule, pieces }: `pieces` is the digits of this message to remember when it is let through.
 */
export function inspectMessage(input, trail = [], now = Date.now()) {
  const raw = String(input || '')
  if (EMAIL.test(raw)) return { blocked: true, rule: 'email', pieces: '' }
  if (LINK.test(raw)) return { blocked: true, rule: 'link', pieces: '' }
  const text = normalize(raw)
  for (const [re, rule] of PHRASES) if (re.test(text)) return { blocked: true, rule, pieces: '' }

  const runs = numberRuns(raw)
  if (runs.some((r) => r.d.length >= MAX_DIGITS)) return { blocked: true, rule: 'phone-number', pieces: '' }
  if (runs.some((r) => r.words >= 4)) return { blocked: true, rule: 'number-words', pieces: '' }

  // a piece of a number is remembered only when the message is mostly that number (not "room 301")
  const size = normalize(raw).replace(/\s/g, '').length || 1
  const pieces = runs.filter((r) => r.d.length >= MIN_PIECE && (r.words >= 2 || r.d.length >= size * 0.5)).map((r) => r.d).join('')
  const recent = trail.filter((t) => now - new Date(t.at).getTime() < TRAIL_MINUTES * 60000).map((t) => t.d).join('')
  if (pieces && (recent + pieces).length >= MAX_DIGITS) return { blocked: true, rule: 'split-number', pieces: '' }
  return { blocked: false, rule: '', pieces }
}
