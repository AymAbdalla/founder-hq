// Formatting in a note (plan slice 64). A note is stored as plain text with three small marks:
// **bold**, ==highlight== and lines that start with "- " for bullets. This turns that text into
// a tree that HQ draws itself, so no HTML is ever made from what someone typed. Pure.
export type Inline = { t: "text"; v: string } | { t: "b" | "hl"; c: Inline[] };
export type Block = { t: "p"; c: Inline[] } | { t: "ul"; items: Inline[][] };

const MARKS = [
  { open: "**", t: "b" },
  { open: "==", t: "hl" },
] as const;

// A mark counts only when it is closed later on the same line and wraps something.
export function parseInline(line: string): Inline[] {
  const out: Inline[] = [];
  let text = "";
  let i = 0;
  while (i < line.length) {
    const mark = MARKS.find((m) => line.startsWith(m.open, i));
    const end = mark ? line.indexOf(mark.open, i + 2) : -1;
    if (!mark || end <= i + 2) {
      text += line[i];
      i += 1;
      continue;
    }
    if (text !== "") out.push({ t: "text", v: text });
    text = "";
    out.push({ t: mark.t, c: parseInline(line.slice(i + 2, end)) });
    i = end + 2;
  }
  if (text !== "") out.push({ t: "text", v: text });
  return out;
}

const BULLET = /^- (.*)$/;

export function parseMarks(body: string): Block[] {
  const blocks: Block[] = [];
  for (const line of body.split("\n")) {
    const bullet = BULLET.exec(line);
    const last = blocks[blocks.length - 1];
    if (bullet && last?.t === "ul") last.items.push(parseInline(bullet[1]));
    else if (bullet) blocks.push({ t: "ul", items: [parseInline(bullet[1])] });
    else blocks.push({ t: "p", c: parseInline(line) });
  }
  return blocks;
}

const words = (nodes: Inline[]): string => nodes.map((n) => (n.t === "text" ? n.v : words(n.c))).join("");

// The words alone on one line, for a short preview in a list.
export function plainText(body: string): string {
  return parseMarks(body)
    .flatMap((block) => (block.t === "p" ? [words(block.c)] : block.items.map(words)))
    .map((line) => line.trim())
    .filter((line) => line !== "")
    .join(" · ");
}

// The same lines without bold and highlight marks; bullets keep their dashes.
export function withoutInlineMarks(body: string): string {
  return body
    .split("\n")
    .map((line) => {
      const bullet = BULLET.exec(line);
      return bullet ? `- ${words(parseInline(bullet[1]))}` : words(parseInline(line));
    })
    .join("\n");
}
