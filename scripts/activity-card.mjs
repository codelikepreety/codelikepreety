// Draws activity-overview.svg: a plus-shaped chart of how your
// contributions over the last year split between commits, pull requests,
// issues and code reviews. Run by .github/workflows/profile-cards.yml.
import { writeFileSync, mkdirSync } from "node:fs"

const login = process.env.USERNAME
const token = process.env.GITHUB_TOKEN
const out = process.env.OUT ?? "profile-summary-card-output/activity-overview.svg"

const query = `query($login: String!) {
  user(login: $login) {
    contributionsCollection {
      totalCommitContributions
      totalPullRequestContributions
      totalIssueContributions
      totalPullRequestReviewContributions
      restrictedContributionsCount
    }
  }
}`

const res = await fetch("https://api.github.com/graphql", {
  method: "POST",
  headers: { authorization: `bearer ${token}`, "content-type": "application/json", "user-agent": "profile-cards" },
  body: JSON.stringify({ query, variables: { login } }),
})
const body = await res.json()
if (!res.ok || body.errors) {
  console.error(JSON.stringify(body.errors ?? body))
  process.exit(1)
}
const c = body.data.user.contributionsCollection

const axes = [
  { key: "Commits", n: c.totalCommitContributions, dx: -1, dy: 0 },
  { key: "Pull requests", n: c.totalPullRequestContributions, dx: 0, dy: 1 },
  { key: "Issues", n: c.totalIssueContributions, dx: 1, dy: 0 },
  { key: "Code review", n: c.totalPullRequestReviewContributions, dx: 0, dy: -1 },
]
const total = axes.reduce((s, a) => s + a.n, 0) || 1

const color = { bg: "#0d0d1a", border: "#4c1d95", title: "#a855f7", text: "#c7c7d9", dim: "#8888a3", axis: "#2a2a44", line: "#22d3ee", fill: "#a855f7" }
const cx = 365
const cy = 108
const arm = 62

const pts = axes.map((a) => {
  const pct = a.n / total
  // keep a small stub so an empty axis still shows a dot at the centre
  const r = 4 + pct * (arm - 4)
  return { ...a, pct, x: cx + a.dx * r, y: cy + a.dy * r }
})

const label = (a) => {
  const pct = `${Math.round(a.pct * 100)}%`
  const lx = cx + a.dx * (arm + 14)
  const ly = cy + a.dy * (arm + 14)
  const anchor = a.dx < 0 ? "end" : a.dx > 0 ? "start" : "middle"
  const y1 = a.dy < 0 ? ly - 12 : a.dy > 0 ? ly + 4 : ly - 4
  return `<text x="${lx}" y="${y1}" text-anchor="${anchor}" class="pct">${pct}</text>
    <text x="${lx}" y="${y1 + 13}" text-anchor="${anchor}" class="lbl">${a.key}</text>`
}

const rows = axes
  .map((a, i) => `<text x="25" y="${78 + i * 24}" class="row">${a.key}</text>
    <text x="205" y="${78 + i * 24}" text-anchor="end" class="num">${a.n.toLocaleString("en-US")}</text>`)
  .join("\n    ")

const priv = c.restrictedContributionsCount
  ? `<text x="25" y="${78 + 4 * 24}" class="note">+${c.restrictedContributionsCount.toLocaleString("en-US")} in private repos</text>`
  : ""

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="495" height="215" viewBox="0 0 495 215" role="img" aria-label="Activity overview">
  <style>
    .title { font: 600 17px 'Segoe UI', Ubuntu, sans-serif; fill: ${color.title} }
    .row { font: 400 13px 'Segoe UI', Ubuntu, sans-serif; fill: ${color.text} }
    .num { font: 600 13px 'Segoe UI', Ubuntu, sans-serif; fill: ${color.line} }
    .note { font: 400 11px 'Segoe UI', Ubuntu, sans-serif; fill: ${color.dim} }
    .pct { font: 600 12px 'Segoe UI', Ubuntu, sans-serif; fill: ${color.line} }
    .lbl { font: 400 11px 'Segoe UI', Ubuntu, sans-serif; fill: ${color.dim} }
  </style>
  <rect x="0.5" y="0.5" width="494" height="214" rx="6" fill="${color.bg}" stroke="${color.border}" />
  <text x="25" y="38" class="title">Activity overview</text>
  <text x="25" y="56" class="note">last 12 months</text>
    ${rows}
    ${priv}
  <line x1="${cx - arm}" y1="${cy}" x2="${cx + arm}" y2="${cy}" stroke="${color.axis}" stroke-width="2" />
  <line x1="${cx}" y1="${cy - arm}" x2="${cx}" y2="${cy + arm}" stroke="${color.axis}" stroke-width="2" />
  <polygon points="${pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")}" fill="${color.fill}" fill-opacity="0.25" stroke="${color.fill}" stroke-width="1.5" />
  ${pts.map((p) => `<line x1="${cx}" y1="${cy}" x2="${p.x.toFixed(1)}" y2="${p.y.toFixed(1)}" stroke="${color.line}" stroke-width="3" stroke-linecap="round" />`).join("\n  ")}
  ${pts.map((p) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4" fill="${color.bg}" stroke="${color.line}" stroke-width="2" />`).join("\n  ")}
  ${pts.map(label).join("\n  ")}
</svg>
`

mkdirSync(out.split("/").slice(0, -1).join("/") || ".", { recursive: true })
writeFileSync(out, svg)
console.log(`wrote ${out}: ${axes.map((a) => `${a.key} ${a.n}`).join(", ")}`)
