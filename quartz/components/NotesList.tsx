import fs from "fs"
import path from "path"
import { FullSlug, resolveRelative } from "../util/path"
import { QuartzComponent, QuartzComponentConstructor, QuartzComponentProps } from "./types"

type Row = { file: string; own: boolean }

// Every published note, in the side column. scripts/build-content.mjs writes the list.
const rows: Row[] = JSON.parse(fs.readFileSync(path.resolve("notes-list.json"), "utf8"))

// Keep the page you are on in view inside the list, without moving the page itself.
const script = `
document.addEventListener("nav", () => {
  const list = document.querySelector(".notes-list")
  const here = list && list.querySelector("[aria-current]")
  if (!here || list.scrollHeight <= list.clientHeight) return
  const at = here.getBoundingClientRect().top - list.getBoundingClientRect().top
  if (at < 40 || at > list.clientHeight - 40) list.scrollTop += at - list.clientHeight / 2
})
`

export default (() => {
  const NotesList: QuartzComponent = ({ fileData, allFiles }: QuartzComponentProps) => {
    // The home page is this same list, with authors and semesters.
    if (fileData.slug === "index") return null

    const slugs = new Map(allFiles.map((f) => [f.relativePath as string, f.slug as FullSlug]))
    const group = (heading: string, own: boolean) => (
      <section>
        <h3>{heading}</h3>
        <ul>
          {rows
            .filter((r) => r.own === own && slugs.has(r.file))
            .map((r) => {
              const slug = slugs.get(r.file)!
              const name = r.file.replace(/\.md$/, "")
              return (
                <li>
                  <a
                    href={resolveRelative(fileData.slug!, slug)}
                    class="internal"
                    title={name}
                    data-no-popover="true"
                    aria-current={slug === fileData.slug ? "page" : undefined}
                  >
                    {name}
                  </a>
                </li>
              )
            })}
        </ul>
      </section>
    )

    return (
      <nav class="notes-list" aria-label="All notes">
        {group("notes", true)}
        {group("reading", false)}
      </nav>
    )
  }

  NotesList.afterDOMLoaded = script
  return NotesList
}) satisfies QuartzComponentConstructor
