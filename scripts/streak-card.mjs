// Draws streak.svg: total contributions, current streak and longest streak,
// from GitHub's contribution calendar since the account was made.
// Run by .github/workflows/profile-cards.yml.
import { writeFileSync, mkdirSync } from "node:fs"

const login = process.env.USERNAME
const token = process.env.GITHUB_TOKEN
const out = process.env.OUT ?? "profile-summary-card-output/streak.svg"

async function gql(query, variables) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { authorization: `bearer ${token}`, "content-type": "application/json", "user-agent": "profile-cards" },
    body: JSON.stringify({ query, variables }),
  })
  const body = await res.json()
  if (!res.ok || body.errors) {
    console.error(JSON.stringify(body.errors ?? body))
    process.exit(1)
  }
  return body.data
}

const { user } = await gql(`query($login: String!) { user(login: $login) { createdAt } }`, { login })

// The calendar API returns at most a year per query, so walk year by year.
const days = new Map()
// Ask a day past now: the calendar cuts off at the UTC date of `to`, which
// would drop today for anyone ahead of UTC.
const now = new Date(Date.now() + 86400000)
for (let from = new Date(user.createdAt); from < now; ) {
  const to = new Date(Math.min(now.getTime(), from.getTime() + 365 * 86400000))
  const data = await gql(
    `query($login: String!, $from: DateTime!, $to: DateTime!) {
      user(login: $login) { contributionsCollection(from: $from, to: $to) {
        contributionCalendar { weeks { contributionDays { date contributionCount } } }
      } }
    }`,
    { login, from: from.toISOString(), to: to.toISOString() },
  )
  for (const w of data.user.contributionsCollection.contributionCalendar.weeks)
    for (const d of w.contributionDays) days.set(d.date, d.contributionCount)
  from = to
}

const list = [...days.entries()].sort(([a], [b]) => a.localeCompare(b))
const total = list.reduce((s, [, n]) => s + n, 0)

let longest = { n: 0, start: null, end: null }
let run = { n: 0, start: null, end: null }
for (const [date, n] of list) {
  if (n > 0) {
    run = run.n ? { ...run, n: run.n + 1, end: date } : { n: 1, start: date, end: date }
    if (run.n > longest.n) longest = { ...run }
  } else run = { n: 0, start: null, end: null }
}

// Current streak: ends today, or yesterday if nothing yet today. Empty days
// from today on (in any time zone) don't break it.
const utcToday = new Date().toISOString().slice(0, 10)
let i = list.length - 1
while (i >= 0 && list[i][1] === 0 && list[i][0] >= utcToday) i--
let current = { n: 0, start: null, end: null }
for (let j = i; j >= 0 && list[j][1] > 0; j--)
  current = { n: current.n + 1, start: list[j][0], end: current.end ?? list[j][0] }

const fmt = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })
const short = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })
// "Nov 20 – Dec 5, 2026" when both ends share a year, so it fits the column
const range = (r) => {
  if (!r.n) return "No streak yet"
  if (r.start === r.end) return fmt(r.start)
  if (r.start.slice(0, 4) === r.end.slice(0, 4)) return `${short(r.start)} – ${fmt(r.end)}`
  return `${fmt(r.start)} – ${fmt(r.end)}`
}
const firstDay = list.find(([, n]) => n > 0)?.[0]

const c = { bg: "#0d0d1a", border: "#4c1d95", ring: "#a855f7", fire: "#f97316", main: "#22d3ee", side: "#c7c7d9", dates: "#8888a3", rule: "#2a2a44" }
const font = "'Segoe UI', Ubuntu, sans-serif"

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="495" height="195" viewBox="0 0 495 195" role="img" aria-label="Contribution streak">
  <style>
    .big { font: 700 28px ${font}; fill: ${c.side} }
    .cur { font: 700 28px ${font}; fill: ${c.side} }
    .lbl { font: 400 14px ${font}; fill: ${c.side} }
    .curlbl { font: 700 14px ${font}; fill: ${c.main} }
    .date { font: 400 12px ${font}; fill: ${c.dates} }
  </style>
  <rect x="0.5" y="0.5" width="494" height="194" rx="4.5" fill="${c.bg}" stroke="${c.border}" />
  <line x1="165" y1="28" x2="165" y2="170" stroke="${c.rule}" />
  <line x1="330" y1="28" x2="330" y2="170" stroke="${c.rule}" />

  <text x="82.5" y="79" text-anchor="middle" class="big">${total.toLocaleString("en-US")}</text>
  <text x="82.5" y="114" text-anchor="middle" class="lbl">Total Contributions</text>
  <text x="82.5" y="140" text-anchor="middle" class="date">${firstDay ? `${fmt(firstDay)} – Present` : ""}</text>

  <circle cx="247.5" cy="71" r="40" fill="none" stroke="${c.ring}" stroke-width="5" />
  <rect x="232" y="22" width="31" height="16" fill="${c.bg}" />
  <path transform="translate(237.5 19) scale(0.8)" fill="${c.fire}" d="M12.5 0c.9 3.4-.6 5.6-2.3 7.6C8.4 9.7 6.5 11.9 7 15.5c-1.6-1-2.6-2.7-2.6-4.7C2.3 12.9 1 15.6 1 18.5 1 23.2 5.4 27 12.5 27S24 23.2 24 18.5c0-5.8-4.3-8.6-6-12.5-.8 2-1.7 3.2-3 3.8.6-3.5-.4-7-2.5-9.8z" />
  <text x="247.5" y="81" text-anchor="middle" class="cur">${current.n}</text>
  <text x="247.5" y="140" text-anchor="middle" class="curlbl">Current Streak</text>
  <text x="247.5" y="160" text-anchor="middle" class="date">${range(current)}</text>

  <text x="412.5" y="79" text-anchor="middle" class="big">${longest.n}</text>
  <text x="412.5" y="114" text-anchor="middle" class="lbl">Longest Streak</text>
  <text x="412.5" y="140" text-anchor="middle" class="date">${range(longest)}</text>
</svg>
`

mkdirSync(out.split("/").slice(0, -1).join("/") || ".", { recursive: true })
writeFileSync(out, svg)
console.log(`wrote ${out}: total ${total}, current ${current.n}, longest ${longest.n}`)
