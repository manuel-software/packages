import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import GridLayout from "react-grid-layout";
import "react-grid-layout/css/styles.css";
import {
  createRegistry,
  defineWidget,
  localStorageAdapter,
  type BoardStore,
  type Template,
} from "@manuel-software/widget-layouts";
import {
  useBoardLayout,
  useBoardStore,
  useElementWidth,
  useOpenBoard,
  useVisibleWidgets,
  useWidget,
} from "../src/index.js";

const registry = createRegistry([
  defineWidget({
    type: "chart",
    title: "Chart",
    defaultSize: { w: 4, h: 4 },
    minSize: { w: 2, h: 3 },
    defaults: { values: [4, 7, 5, 9, 6, 8, 11] },
  }),
  defineWidget({ type: "notes", title: "Notes", defaultSize: { w: 4, h: 3 }, defaults: { text: "" } }),
]);

const months = ["January", "February", "March", "April", "May", "June"];
const report: Template = {
  id: "report",
  name: "Report",
  widgets: [
    { key: "visits", type: "chart", title: "Visits" },
    { key: "memo", type: "notes", title: "Memo", config: { text: "Drag a title. Pull a corner." } },
    ...months.map((title, n) => ({
      key: title,
      type: "chart",
      title,
      config: { values: [3, 5, 4, 8, 6, 9].map((v) => ((v * (n + 2)) % 11) + 1) },
    })),
  ],
  layouts: {
    lg: [
      { key: "visits", x: 0, y: 0, w: 8, h: 5 },
      { key: "memo", x: 8, y: 0, w: 4, h: 5 },
      ...months.map((key, n) => ({ key, x: (n % 2) * 6, y: 5 + Math.floor(n / 2) * 6, w: 6, h: 6 })),
    ],
  },
};

const rowHeight = 48;
const gap = 12;

function Chart({ values }: { values: number[] }) {
  const top = Math.max(...values);

  return (
    <svg viewBox={`0 0 ${values.length * 10} 100`} preserveAspectRatio="none" role="img" aria-label={`Bars: ${values}`}>
      {values.map((value, n) => (
        <rect key={n} x={n * 10 + 1} width={8} y={100 - (value / top) * 100} height={(value / top) * 100} />
      ))}
    </svg>
  );
}

function Widget({ store, id, onScreen }: { store: BoardStore; id: string; onScreen: boolean }) {
  const widget = useWidget(store, id);
  if (!widget) return null;

  const title = widget.title ?? registry.require(widget.type).title;

  return (
    <article className="widget" data-drawn={onScreen}>
      <header>
        <h2>{title}</h2>
        <button aria-label={`Remove ${title}`} onClick={() => store.removeWidget(id)}>
          ×
        </button>
      </header>

      <div className="body">
        {onScreen && widget.type === "chart" && <Chart values={widget.config.values as number[]} />}
        {onScreen && widget.type === "notes" && (
          <textarea
            aria-label={title}
            value={widget.config.text as string}
            onChange={(event) => store.updateWidget(id, { config: { text: event.target.value } })}
          />
        )}
      </div>
    </article>
  );
}

function Grid({ store, width }: { store: BoardStore; width: number }) {
  const { breakpoint, cols, layout, setLayout } = useBoardLayout(store, width);
  const [ref, visible] = useVisibleWidgets(layout, { rowHeight, gap });

  return (
    <div ref={ref} data-testid="grid" data-breakpoint={breakpoint}>
      <GridLayout
        width={width}
        layout={layout}
        gridConfig={{ cols, rowHeight, margin: [gap, gap], containerPadding: [0, 0] }}
        dragConfig={{ handle: "header", cancel: "button" }}
        onDragStop={setLayout}
        onResizeStop={setLayout}
      >
        {layout.map(({ i }) => (
          <div key={i}>
            <Widget store={store} id={i} onScreen={visible.has(i)} />
          </div>
        ))}
      </GridLayout>
    </div>
  );
}

function App() {
  const store = useBoardStore(() => ({ storage: localStorageAdapter(), registry }));
  const [id, setId] = useState("sales");
  const { ready, status } = useOpenBoard(store, id, { template: report });
  const [ref, width] = useElementWidth();

  return (
    <>
      <div className="bar">
        {["sales", "team"].map((name) => (
          <button key={name} aria-current={name === id} onClick={() => setId(name)}>
            {name}
          </button>
        ))}
        <button disabled={!ready} onClick={() => store.addWidget({ type: "chart", title: "New chart" })}>
          Add chart
        </button>
        <output aria-label="Status">{status}</output>
      </div>

      <div ref={ref}>{ready && width !== undefined && <Grid store={store} width={width} />}</div>
    </>
  );
}

createRoot(document.getElementById("app")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
