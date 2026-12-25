"use client";

import { useEffect, useImperativeHandle, useRef, useState } from "react";
import { parseMarks, type Inline } from "@/lib/notes/marks";
import { Icon } from "./icons";

// The box a note's words are typed into (plan slice 64). It shows bold, highlight and bullets
// as you type, but what is kept is plain text with small marks (see lib/notes/marks.ts). The
// box is filled with elements built one by one, never with HTML text, and anything pasted
// comes in as its words only.

function inlineNodes(nodes: Inline[]): Node[] {
  return nodes.map((node) => {
    if (node.t === "text") return document.createTextNode(node.v);
    const el = document.createElement(node.t === "b" ? "b" : "mark");
    el.append(...inlineNodes(node.c));
    return el;
  });
}

function build(body: string): Node[] {
  if (body === "") return [];
  return parseMarks(body).map((block) => {
    if (block.t === "p") {
      const line = document.createElement("div");
      line.append(...(block.c.length > 0 ? inlineNodes(block.c) : [document.createElement("br")]));
      return line;
    }
    const list = document.createElement("ul");
    for (const item of block.items) {
      const li = document.createElement("li");
      li.append(...(item.length > 0 ? inlineNodes(item) : [document.createElement("br")]));
      list.append(li);
    }
    return list;
  });
}

// Marks go around the words, not around the spaces beside them.
const wrap = (part: string, mark: string) => {
  const core = part.trim();
  if (core === "") return part;
  const start = part.indexOf(core);
  return `${part.slice(0, start)}${mark}${core}${mark}${part.slice(start + core.length)}`;
};

function inline(node: Node, inBold: boolean, inHighlight: boolean): string {
  if (node.nodeType === Node.TEXT_NODE) return (node.textContent ?? "").replace(/\u00a0/g, " ").replace(/\n/g, " ");
  if (!(node instanceof HTMLElement)) return "";
  if (node.tagName === "BR") return "\n";
  const bold = node.tagName === "B" || node.tagName === "STRONG";
  const highlight = node.tagName === "MARK";
  const inner = [...node.childNodes].map((child) => inline(child, inBold || bold, inHighlight || highlight)).join("");
  const mark = bold && !inBold ? "**" : highlight && !inHighlight ? "==" : "";
  return mark === "" ? inner : inner.split("\n").map((part) => wrap(part, mark)).join("\n");
}

const LINE_TAGS = new Set(["DIV", "P", "LI"]);
const LIST_TAGS = new Set(["UL", "OL"]);
const isBlock = (node: Node) => node instanceof HTMLElement && (LINE_TAGS.has(node.tagName) || LIST_TAGS.has(node.tagName));
// A browser ends a line with a <br> that is not a line break of its own.
const linesOf = (text: string) => (text.endsWith("\n") ? text.slice(0, -1) : text).split("\n");

// What is in the box, as the plain text with marks that gets saved.
function read(root: Node): string {
  const out: string[] = [];
  let run: string | null = null;
  const endRun = () => {
    if (run !== null) out.push(...linesOf(run));
    run = null;
  };
  const walk = (node: Node, bullet: boolean) => {
    for (const child of node.childNodes) {
      if (!isBlock(child)) {
        run = (run ?? "") + inline(child, false, false);
        continue;
      }
      endRun();
      const el = child as HTMLElement;
      const inList = bullet || LIST_TAGS.has(el.tagName);
      if ([...el.childNodes].some(isBlock)) walk(el, inList);
      else out.push(...linesOf(inline(el, false, false)).map((line) => (inList ? `- ${line}` : line)));
    }
    endRun();
  };
  walk(root, false);
  return out.join("\n").replace(/\n+$/, "");
}

const lineOf = (node: Node, root: HTMLElement): Node => {
  let at: Node = node;
  while (at.parentNode && at.parentNode !== root && !(at instanceof HTMLElement && LINE_TAGS.has(at.tagName))) at = at.parentNode;
  return at;
};
const unwrap = (el: Element) => el.replaceWith(...el.childNodes);

// Highlight what is selected, or take the highlight off when the selection is inside one.
function toggleHighlight(root: HTMLElement): boolean {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return false;
  const range = selection.getRangeAt(0);
  if (!root.contains(range.commonAncestorContainer)) return false;
  const around = range.commonAncestorContainer instanceof Element ? range.commonAncestorContainer : range.commonAncestorContainer.parentElement;
  const existing = around?.closest("mark");
  if (existing && root.contains(existing)) {
    unwrap(existing);
    return true;
  }
  // One line at a time: a highlight never spans two lines.
  if (range.collapsed || lineOf(range.startContainer, root) !== lineOf(range.endContainer, root)) return false;
  const mark = document.createElement("mark");
  mark.append(range.extractContents());
  mark.querySelectorAll("mark").forEach(unwrap);
  range.insertNode(mark);
  selection.selectAllChildren(mark);
  return true;
}

export type WordsHandle = { focus: () => void };

export function Words({ first, onChange, ref }: { first: string; onChange: (body: string) => void; ref: React.Ref<WordsHandle> }) {
  const box = useRef<HTMLDivElement>(null);
  // The words the note had when it was opened. After that the box itself holds what is typed.
  const [start] = useState(first);
  const [empty, setEmpty] = useState(first === "");
  useEffect(() => {
    box.current?.replaceChildren(...build(start));
  }, [start]);
  useImperativeHandle(ref, () => ({
    focus: () => {
      const el = box.current;
      if (!el) return;
      el.focus();
      window.getSelection()?.selectAllChildren(el);
      window.getSelection()?.collapseToEnd();
    },
  }));

  const changed = () => {
    if (!box.current) return;
    const body = read(box.current);
    setEmpty(body === "");
    onChange(body);
  };
  const command = (name: "bold" | "insertUnorderedList") => {
    box.current?.focus();
    // Bold as a <b> element, not as a style.
    document.execCommand("styleWithCSS", false, "false");
    document.execCommand(name);
    changed();
  };
  // A toolbar button keeps the selection where it is.
  const keep = (e: React.MouseEvent) => e.preventDefault();
  return (
    <>
      <div className="pad-tools" role="toolbar" aria-label="Formatting">
        <button type="button" className="pad-icon pad-tool-bold" aria-label="Bold" onMouseDown={keep} onClick={() => command("bold")}>
          B
        </button>
        <button
          type="button"
          className="pad-icon"
          aria-label="Highlight"
          onMouseDown={keep}
          onClick={() => {
            if (box.current && toggleHighlight(box.current)) changed();
          }}
        >
          <span className="pad-tool-mark">H</span>
        </button>
        <button type="button" className="pad-icon" aria-label="Bullet list" onMouseDown={keep} onClick={() => command("insertUnorderedList")}>
          <Icon name="bullets" />
        </button>
      </div>
      <div
        ref={box}
        className="pad-words"
        role="textbox"
        aria-multiline="true"
        aria-label="Note"
        data-placeholder="Write anything. It saves as you type."
        data-empty={empty || undefined}
        contentEditable
        suppressContentEditableWarning
        spellCheck
        onInput={changed}
        onPaste={(e) => {
          // Only the words come in, whatever was copied.
          e.preventDefault();
          document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
        }}
        onDrop={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          const shortcut = /Mac|iPhone|iPad/.test(navigator.platform) ? e.metaKey : e.ctrlKey;
          if (!shortcut || e.altKey) return;
          const key = e.key.toLowerCase();
          // Bold is done here and not left to the browser, so the shortcut works in every browser.
          if (key === "b") {
            e.preventDefault();
            command("bold");
          }
          // Italic and underline are not kept, so their shortcuts do nothing.
          if (key === "i" || key === "u") e.preventDefault();
        }}
      />
    </>
  );
}
