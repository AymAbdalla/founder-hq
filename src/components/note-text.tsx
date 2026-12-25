import { parseMarks, type Inline } from "@/lib/notes/marks";

// A note's words, drawn with its bold, highlight and bullets (plan slice 64). Built from
// elements, never from HTML text, so whatever was typed can only ever show as words.
function InlineNodes({ nodes }: { nodes: Inline[] }) {
  return nodes.map((node, i) => {
    if (node.t === "text") return node.v;
    const inner = <InlineNodes nodes={node.c} />;
    return node.t === "b" ? <strong key={i}>{inner}</strong> : <mark key={i}>{inner}</mark>;
  });
}

export function NoteText({ body, className = "" }: { body: string; className?: string }) {
  return (
    <div className={`note-text ${className}`.trim()}>
      {parseMarks(body.replace(/\n+$/, "")).map((block, i) =>
        block.t === "ul" ? (
          <ul key={i}>
            {block.items.map((item, j) => (
              <li key={j}>
                <InlineNodes nodes={item} />
              </li>
            ))}
          </ul>
        ) : (
          <p key={i}>
            <InlineNodes nodes={block.c} />
          </p>
        ),
      )}
    </div>
  );
}
