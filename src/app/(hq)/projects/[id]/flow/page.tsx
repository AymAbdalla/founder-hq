import Link from "next/link";
import { connection } from "next/server";
import { AppFrame } from "@/components/app-frame";
import { AppLink } from "@/components/app-link";
import { ProjectNotFound, loadProject } from "@/components/projects";
import { requireSignedIn } from "@/components/signed-in";
import { listItems } from "@/lib/items/data";
import { flowChart, type FlowNode } from "@/lib/items/flow";
import { FLOW_LABEL } from "@/lib/items/links";

export const metadata = { title: "Flow chart · Founder HQ" };

// Sizes of the drawing, in SVG units (one unit is one CSS pixel at full size).
const BOX_W = 176;
const BOX_H = 52;
const GAP_X = 56;
const GAP_Y = 14;
const PAD = 8;
const TITLE_MAX = 24;

const short = (title: string) => (title.length > TITLE_MAX ? `${title.slice(0, TITLE_MAX - 1).trimEnd()}…` : title);
const under = (node: FlowNode) => (node.from ? `${FLOW_LABEL[node.status]} · ${node.from}` : FLOW_LABEL[node.status]);

// Spec P73: one project's linked tasks, left to right in the order they can be done, with
// the same content as a list underneath. Drawn as plain SVG on the server: no script, no package.
export default async function FlowPage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  await requireSignedIn();
  const { id } = await params;
  const { project, failed } = await loadProject(id);
  if (!project) return <ProjectNotFound failed={failed} />;

  const all = await listItems();
  const chart = flowChart(all.ok ? all.value : [], project.id);
  const at = new Map<string, { x: number; y: number }>();
  chart.columns.forEach((col, c) => col.forEach((node, r) => at.set(node.id, { x: PAD + c * (BOX_W + GAP_X), y: PAD + r * (BOX_H + GAP_Y) })));
  const rows = Math.max(0, ...chart.columns.map((c) => c.length));
  const width = PAD * 2 + chart.columns.length * BOX_W + Math.max(0, chart.columns.length - 1) * GAP_X;
  const height = PAD * 2 + rows * BOX_H + Math.max(0, rows - 1) * GAP_Y;
  const nodes = chart.columns.flat();

  return (
    <AppFrame current="/projects" project={project.id}>
      <nav className="crumbs" aria-label="Breadcrumb">
        <AppLink href="/projects">Projects</AppLink> / <AppLink href={`/projects/${project.id}`}>{project.name}</AppLink> / <span>Flow chart</span>
      </nav>
      <div className="page-head">
        <h1>Flow chart</h1>
      </div>
      <p className="muted small">Tasks that are linked, left to right in the order they can be done. A task is always to the right of everything it waits on.</p>
      {!all.ok && (
        <p role="alert" className="alert">
          Couldn&apos;t load this project&apos;s tasks. Try again in a moment.
        </p>
      )}

      {chart.count === 0 ? (
        <p className="empty-row">No linked tasks yet. Open a task and add one under Waiting on or Holding up.</p>
      ) : (
        <>
          {chart.listOnly ? (
            <p className="muted small">This project has {chart.count} linked tasks, too many to draw clearly. They are listed below.</p>
          ) : (
            <div className="flowbox">
              <svg className="flow" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Flow chart of ${chart.count} linked tasks. The same tasks are listed below.`}>
                {chart.edges.map((e) => {
                  const a = at.get(e.from);
                  const b = at.get(e.to);
                  if (!a || !b) return null;
                  const x1 = a.x + BOX_W;
                  const y1 = a.y + BOX_H / 2;
                  const y2 = b.y + BOX_H / 2;
                  const mid = (x1 + b.x) / 2;
                  return <path key={`${e.from}-${e.to}`} className={e.done ? "flow-edge done" : "flow-edge"} d={`M${x1} ${y1} C${mid} ${y1} ${mid} ${y2} ${b.x} ${y2}`} />;
                })}
                {nodes.map((node) => {
                  const p = at.get(node.id) as { x: number; y: number };
                  return (
                    <Link key={node.id} href={`/items/${node.id}`} prefetch={false} className="flow-node" data-s={node.status} data-other={node.from ? "" : undefined}>
                      <title>{`${node.title}: ${under(node)}`}</title>
                      <rect x={p.x} y={p.y} width={BOX_W} height={BOX_H} rx={6} />
                      <text className="flow-title" x={p.x + 9} y={p.y + 21}>
                        {short(node.title)}
                      </text>
                      <text className="flow-state" x={p.x + 9} y={p.y + 39}>
                        {short(under(node))}
                      </text>
                    </Link>
                  );
                })}
              </svg>
            </div>
          )}
          <section className="flow-list" aria-labelledby="flow-list-head">
            <h2 id="flow-list-head">
              The same as a list <span className="n">{chart.count}</span>
            </h2>
            <ol className="rows">
              {nodes.map((node) => (
                <li key={node.id} className="row">
                  <span className="row-main">
                    <AppLink className="title" href={`/items/${node.id}`}>
                      {node.title}
                    </AppLink>
                    {node.waitsOn.length > 0 && <span className="flow-after">after {node.waitsOn.join(", ")}</span>}
                  </span>
                  {node.from && <span className="proj">{node.from}</span>}
                  <span className="due">{FLOW_LABEL[node.status]}</span>
                </li>
              ))}
            </ol>
          </section>
        </>
      )}
      {chart.unlinked > 0 && (
        <p className="muted small">
          {chart.unlinked} open {chart.unlinked === 1 ? "task has" : "tasks have"} no links and {chart.unlinked === 1 ? "is" : "are"} not shown here. <AppLink href={`/projects/${project.id}`}>See all tasks</AppLink>
        </p>
      )}
    </AppFrame>
  );
}
