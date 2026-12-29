import { FullSlug, joinSegments, pathToRoot } from "../util/path"
import { QuartzComponent, QuartzComponentConstructor, QuartzComponentProps } from "./types"

// The "display" drawer from the bottom of abishai.in, for the parts that exist here.
// Each choice is a class on <html>; the styles are at the end of custom.scss.
// The first choice in each row is the default.
const rows: { name: string; label: string; choices: [set: string, text: string][] }[] = [
  {
    name: "type",
    label: "Typeface",
    choices: [
      ["text-sans face-garamond", "sans"],
      ["text-serif face-garamond", "garamond"],
      ["text-serif face-newsreader", "newsreader"],
    ],
  },
  {
    name: "grain",
    label: "Grain",
    choices: [
      ["grain-off", "off"],
      ["grain-everywhere", "on"],
    ],
  },
  {
    name: "filter",
    label: "Purple filter",
    choices: [
      ["filter-none", "off"],
      ["filter-overlay", "overlay"],
      ["filter-soft", "soft light"],
      ["filter-lighten", "lighten"],
    ],
  },
]
// The ring is the icon of these notes, the others are from abishai.in.
const icons = ["ring", "white", "light", "initials"]
const hues: [set: string, text: string, colour: string][] = [
  ["hue-obsidian", "Obsidian purple", "#8555f4"],
  ["hue-violet", "Violet, the one from before", "#8a00eb"],
  ["hue-aubergine", "Aubergine", "#5a2a82"],
  ["hue-periwinkle", "Periwinkle", "#5b5bd6"],
  [
    "hue-shift",
    "Blue to pink, across the page",
    "linear-gradient(100deg,#4b2bff 25%,#c0009a 75%)",
  ],
  ["hue-ink", "No purple at all", "#262626"],
]

const defaults = [
  ...rows.map((r) => r.choices[0][0]),
  `icon-${icons[0]}`,
  hues[0][0],
].join(" ")
const known = [
  ...rows.flatMap((r) => r.choices.flatMap(([set]) => set.split(" "))),
  ...icons.map((i) => `icon-${i}`),
  ...hues.map(([set]) => set),
]

// Runs before the page is drawn, so a kept look never flashes the default first.
const before = `
const root = document.documentElement
root.classList.add(...${JSON.stringify(defaults.split(" "))})
try {
  const kept = JSON.parse(localStorage.look || "{}"), known = ${JSON.stringify(known)}
  for (const kind in kept) {
    if (!known.includes(kept[kind])) continue
    for (const c of [...root.classList]) if (c.startsWith(kind + "-")) root.classList.remove(c)
    root.classList.add(kept[kind])
  }
} catch {}
`

const after = `
const root = document.documentElement
const still = matchMedia("(prefers-reduced-motion: reduce)")
const buttons = () => [...document.querySelectorAll(".switches button")]
const icon = () => {
  const kind = [...root.classList].find((c) => c.startsWith("icon-"))
  const link = document.querySelector("link[rel=icon]"), choice = document.querySelector('[data-set="' + kind + '"]')
  if (link && choice) link.href = choice.dataset.icon
}
const mark = () => buttons().forEach((b) =>
  b.setAttribute("aria-pressed", b.dataset.set.split(" ").every((c) => root.classList.contains(c))))

// One gradient stretched across the window: each link needs to know how far from the left it sits.
const shift = () => {
  if (!root.classList.contains("hue-shift")) return
  const links = [...document.querySelectorAll("article a, .article-title, .backlinks a, .toc a, .notes-list [aria-current], footer .next a")]
  links.map((a) => [a, a.getBoundingClientRect().left]).forEach(([a, x]) => a.style.setProperty("--gx", -x + "px"))
}

document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest(".switches button")
  if (!b) return
  const sets = b.dataset.set.split(" ")
  const change = () => {
    const at = b.getBoundingClientRect().top
    for (const set of sets) {
      for (const c of [...root.classList]) if (c.startsWith(set.split("-")[0] + "-")) root.classList.remove(c)
      root.classList.add(set)
    }
    mark(); icon(); shift()
    // the switch stays under your finger
    const hold = () => scrollBy({ top: b.getBoundingClientRect().top - at, behavior: "instant" })
    hold(); document.fonts.ready.then(() => { hold(); shift() })
    // the graph is a drawing, so it has to be drawn again in the new colour
    if (/^(hue|text|filter)-/.test(sets[0])) document.dispatchEvent(new CustomEvent("themechange", { detail: { theme: "light" } }))
  }
  try {
    const kept = JSON.parse(localStorage.look || "{}")
    for (const set of sets) kept[set.split("-")[0]] = set
    localStorage.look = JSON.stringify(kept)
  } catch {}
  if (!document.startViewTransition || still.matches) change()
  else document.startViewTransition(change).ready.catch(() => {}) // a second quick click skips the fade
})
addEventListener("resize", shift)

document.addEventListener("nav", () => {
  mark(); icon(); shift(); document.fonts.ready.then(shift)
  // stays open from page to page, so that looks can be compared
  const drawer = document.querySelector(".switches")
  if (!drawer) return
  try { drawer.open = sessionStorage.drawer === "1" } catch {}
  drawer.ontoggle = () => { try { sessionStorage.drawer = drawer.open ? "1" : "" } catch {} }
})
`

export default (() => {
  const Display: QuartzComponent = ({ fileData }: QuartzComponentProps) => {
    const root = fileData.slug === "404" ? "/" : pathToRoot(fileData.slug as FullSlug)
    const look = (file: string) => joinSegments(root, "static/look", file)
    return (
      <footer>
        <p class="next">
          the rest is at <a href="https://www.abishai.in">abishai.in</a>
        </p>
        <details class="switches">
          <summary>display</summary>
          <div class="sets">
            {rows.map((r) => (
              <div role="group" aria-label={r.label}>
                <span>{r.name}</span>
                {r.choices.map(([set, text]) => (
                  <button type="button" data-set={set}>
                    {text}
                  </button>
                ))}
              </div>
            ))}
            <div class="icons" role="group" aria-label="Icon in the browser tab">
              <span>icon</span>
              {icons.map((i) => (
                <button
                  type="button"
                  data-set={`icon-${i}`}
                  data-icon={i === "ring" ? joinSegments(root, "static/icon.png") : look(`${i}.png`)}
                  aria-label={i}
                  title={i}
                >
                  <img
                    src={i === "ring" ? joinSegments(root, "static/icon.png") : look(`${i}.svg`)} width="20"
                    height="20"
                    alt=""
                  />
                </button>
              ))}
            </div>
            <div class="dots" role="group" aria-label="Which purple">
              <span>purple</span>
              {hues.map(([set, text, colour]) => (
                <button
                  type="button"
                  data-set={set}
                  aria-label={text}
                  title={text}
                  style={`--c:${colour}`}
                ></button>
              ))}
            </div>
          </div>
        </details>
      </footer>
    )
  }

  Display.beforeDOMLoaded = before
  Display.afterDOMLoaded = after
  return Display
}) satisfies QuartzComponentConstructor
