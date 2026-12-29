import { loadQuartzConfig, loadQuartzLayout } from "./quartz/plugins/loader/config-loader"
import { PageTypeDispatcher } from "./quartz/plugins/pageTypes/dispatcher"
import NotesListConstructor from "./quartz/components/NotesList"
import DisplayConstructor from "./quartz/components/Display"
import { componentRegistry } from "./quartz/components/registry"
import {
  QuartzComponent,
  QuartzComponentConstructor,
  QuartzComponentProps,
} from "./quartz/components/types"

const config = await loadQuartzConfig()
export const layout = await loadQuartzLayout()

// One column on the right: name, search, the list of notes, backlinks, graph.
const instance = (name: string, options?: Record<string, unknown>) =>
  componentRegistry.instantiate(
    componentRegistry.get(name)!.component as QuartzComponentConstructor,
    options,
  )
const graph = instance("graph")
const backlinks = instance("backlinks")
const notesList = NotesListConstructor()
const display = DisplayConstructor()

// The home page has no links of its own to draw, so it shows the graph of the whole site.
const wholeGraph = instance("graph", { localGraph: { depth: -1, scale: 0.8, showTags: false } })
const sideGraph: QuartzComponent = (props: QuartzComponentProps) =>
  props.fileData.slug === "index" ? wholeGraph(props) : graph(props)
sideGraph.css = graph.css
sideGraph.afterDOMLoaded = graph.afterDOMLoaded

for (const page of [layout.defaults, ...Object.values(layout.byPageType)]) {
  page.footer = display
  if (!page.left?.length) continue
  const rest = page.left.filter((c) => c !== graph && c !== backlinks)
  page.left = [
    ...rest,
    notesList,
    ...(page.left.includes(backlinks) ? [backlinks] : []),
    ...(page.left.includes(graph) ? [sideGraph] : []),
  ]
}

// loadQuartzConfig made its page writer from the untouched layout, so swap in one with the column above.
config.plugins.emitters = config.plugins.emitters.map((e) =>
  e.name === "PageTypeDispatcher" ? PageTypeDispatcher(layout) : e,
)
export default config
