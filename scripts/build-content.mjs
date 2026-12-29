// Rebuilds content/ from the almirah vault. Only notes with `publish: true` are copied.
import fs from "node:fs"
import path from "node:path"

const repo = path.resolve(import.meta.dirname, "..")
const vault = ["/Users/casegoods01/Documents/almirah", "/Users/PREDATOR/Documents/almirah"].find((p) =>
  fs.existsSync(path.join(p, "Notes")),
)
if (!vault) throw new Error("Could not find the almirah vault.")

const SOURCE_FOLDERS = ["Notes", "References"]
const KEEP_KEYS = new Set(["title", "date", "aliases", "tags"])
const IMAGE = /\.(png|jpe?g|gif|webp|svg)$/i

const splitNote = (text) => {
  const m = text.match(/^---\n([\s\S]*?)\n?---\n?/)
  return m ? [m[1], text.slice(m[0].length)] : ["", text]
}

// Top-level frontmatter blocks, so a key's list items travel with it.
const blocks = (fm) => {
  const out = []
  for (const line of fm.split("\n")) {
    if (/^\S/.test(line)) out.push({ key: line.split(":")[0], lines: [line] })
    else out.at(-1)?.lines.push(line)
  }
  return out
}

const published = []
for (const folder of SOURCE_FOLDERS) {
  for (const file of fs.readdirSync(path.join(vault, folder))) {
    if (!file.endsWith(".md")) continue
    const text = fs.readFileSync(path.join(vault, folder, file), "utf8")
    const [fm, body] = splitNote(text)
    if (/^publish:\s*true\s*$/m.test(fm)) published.push({ file, fm, body })
  }
}
if (published.length === 0) throw new Error("No notes marked publish: true. Leaving content/ untouched.")

const names = new Set(published.map((n) => n.file.slice(0, -3).toLowerCase()))
const images = new Set()
const isPublished = (target) => names.has(target.split("#")[0].trim().toLowerCase())

const convertLinks = (text) =>
  text
    .replace(/(!?)\[\[([^\]]+)\]\]/g, (whole, bang, inner) => {
      const [target, ...rest] = inner.split("|")
      const alias = rest.length ? rest.join("|") : undefined
      if (bang) {
        if (!IMAGE.test(target)) return ""
        images.add(target.trim())
        // Quartz loses the folder of an embedded SVG, so write it as an ordinary picture.
        if (/\.svg$/i.test(target)) return `![${(alias ?? "").replace(/\|\d+$/, "")}](Images/${encodeURI(target.trim())})`
        return whole
      }
      return isPublished(target) ? whole : (alias ?? target.split("#")[0]).trim()
    })
    // Markdown links that point inside the vault become plain text.
    .replace(/(?<!!)\[([^\]]+)\]\((?!https?:|mailto:|#)[^)]*\)/g, "$1")

const cleanBody = (body) => {
  // Everything below this line in a note stays off the site.
  body = body.split("%% private below %%")[0]
  const lines = []
  let quoteDraft = false
  let skipping = false
  for (const line of body.split("\n")) {
    // Skip a "## Related" section up to the next heading of the same level.
    if (/^##\s+related\s*$/i.test(line)) {
      skipping = true
      continue
    }
    if (skipping && /^#{1,2}\s/.test(line)) skipping = false
    if (skipping) continue
    if (/^_\[your note:/.test(line)) continue
    if (/^> \*\*populate suggestion/.test(line)) {
      quoteDraft = true
      continue
    }
    if (quoteDraft && line.startsWith(">")) continue
    quoteDraft = false
    if (/^see also:/i.test(line)) {
      const kept = [...line.matchAll(/\[\[([^\]]+)\]\]/g)].filter((m) => isPublished(m[1].split("|")[0]))
      if (kept.length) lines.push(`see also: ${kept.map((m) => m[0]).join(", ")}`)
      continue
    }
    lines.push(line)
  }
  const text = convertLinks(lines.join("\n"))
    .replace(/%%[\s\S]*?%%/g, "") // Obsidian comments are private prompts
    .replace(/\n{3,}/g, "\n\n")
    // Drop a "## My thinking" heading that has nothing under it yet.
    .replace(/^## My thinking\s*\n+(?=## |$)/m, "")
  return text.trim() + "\n"
}

const contentDir = path.join(repo, "content")
fs.rmSync(contentDir, { recursive: true, force: true })
fs.mkdirSync(contentDir)

for (const { file, fm, body } of published) {
  const kept = blocks(fm)
    .filter((b) => KEEP_KEYS.has(b.key) && !b.lines.join("\n").includes("Keep/"))
    .flatMap((b) => b.lines)
  const head = kept.length ? `---\n${kept.join("\n")}\n---\n` : ""
  fs.writeFileSync(path.join(contentDir, file), head + cleanBody(body))
}

// The home page: site-home.md, then a list of everything published. Own notes first, then reading notes with their authors.
const written = fs.readdirSync(contentDir).filter((f) => f.endsWith(".md"))
const rows = written.map((file) => {
  const [head, body] = splitNote(fs.readFileSync(path.join(contentDir, file), "utf8"))
  const name = file.slice(0, -3)
  // College writing: show the semester next to it, from the tags.
  const term = head.match(/^\s+- (semester-\d+|winter-school-\d+)$/m)?.[1].replace(/-/g, " ")
  if (/^\s+- cept$/m.test(head) && !/^## Highlights\s*$/m.test(body)) return { name, own: true, by: `CEPT, ${term ?? "undergraduate"}` }
  const named = body.match(/^Author:\s*(.+)$/m)
  if (named) return { name, own: false, by: named[1].trim() }
  if (!/^## Highlights\s*$/m.test(body)) return { name, own: true }
  // First line of a reading note: *subtitle* · author · publisher. The subtitle, in italics, is optional.
  const parts = (body.trim().split("\n")[0] ?? "").split(" · ").map((s) => s.trim())
  const author = (/^[*_]/.test(parts[0]) && parts[1] ? parts[1] : parts[0]).replace(/[*_]/g, "").split(", ").filter((s, i, all) => all.indexOf(s) === i).join(", ")
  return { name, own: false, by: author.length < 60 && !author.startsWith("#") ? author : "" }
})
const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" })
// Written as full addresses, so this list doesn't tie every note to the home page in the graph and backlinks.
const site = fs.readFileSync(path.join(repo, "quartz.config.yaml"), "utf8").match(/baseUrl:\s*(\S+)/)[1]
const slug = (name) =>
  encodeURI(name.toLowerCase().replace(/\s/g, "-").replace(/&/g, "-and-").replace(/%/g, "-percent").replace(/[?#]/g, "")).replace(/\(/g, "%28").replace(/\)/g, "%29")
const line = (r) => `- [${r.name}](https://${site}/${slug(r.name)})${r.by ? ` <span class="by">${r.by.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</span>` : ""}`
const list = (heading, own) => {
  const found = rows.filter((r) => r.own === own).sort(byName)
  return found.length ? `\n\n## ${heading}\n\n${found.map(line).join("\n")}` : ""
}
fs.writeFileSync(
  path.join(contentDir, "index.md"),
  fs.readFileSync(path.join(repo, "site-home.md"), "utf8").trimEnd() + list("notes", true) + list("reading", false) + "\n",
)

// The same list for the side column, see quartz/components/NotesList.tsx
fs.writeFileSync(
  path.join(repo, "notes-list.json"),
  JSON.stringify([...rows].sort(byName).map((r) => ({ file: `${r.name}.md`, own: r.own })), null, 2) + "\n",
)

for (const image of images) {
  const source = path.join(vault, "Attachments", image)
  if (!fs.existsSync(source)) {
    console.warn(`Missing image: ${image}`)
    continue
  }
  fs.mkdirSync(path.join(contentDir, "Images"), { recursive: true })
  fs.copyFileSync(source, path.join(contentDir, "Images", image))
}

console.log(`Published ${published.length} notes and ${images.size} images:`)
for (const n of published.map((n) => n.file).sort()) console.log(`  ${n}`)
