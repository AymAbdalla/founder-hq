"use server";

import { refresh } from "next/cache";
import { requireSignedIn } from "@/components/signed-in";
import { existingKeys, resolveTarget, saveImport, withKeys } from "@/lib/import/data";
import { parsePlan, safeFileName, type PlanFact } from "@/lib/import/plan";
import { decodePlanBytes, FILE_BYTES_MAX, EMPTY_IMPORT, type ImportState } from "@/lib/import/state";

function field(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
}

// A form sent over the network has its line breaks written as CRLF; the box on the page uses LF.
function lineFeeds(text: string): string {
  return text.replace(/\r\n?/g, "\n");
}

export async function importAction(prev: ImportState, form: FormData): Promise<ImportState> {
  // Before any reading of the text: nobody signed out gets to make the server parse a file.
  await requireSignedIn();
  const base: ImportState = { ...EMPTY_IMPORT, attempt: prev.attempt + 1, text: lineFeeds(field(form, "text")), fileName: safeFileName(field(form, "fileName")) ?? "", project: field(form, "project") };
  const refuse = (problem: string): ImportState => ({ ...base, problem });

  // A file sent with the form (when the browser could not read it first) wins over the typed text.
  const file = form.get("file");
  if (file instanceof File && file.size > 0) {
    if (file.size > FILE_BYTES_MAX) return refuse("That file is too big. A plan file is at most about 200,000 characters. Nothing was imported.");
    const read = decodePlanBytes(await file.arrayBuffer());
    if (!read.ok) return refuse(read.message);
    base.text = lineFeeds(read.text);
    base.fileName = safeFileName(file.name) ?? "";
  }
  if (base.text.includes("\u0000")) return refuse("That text isn't plain text HQ can read.");
  if (base.text.trim() === "") return refuse("Paste a plan, or choose a file.");

  const parsed = parsePlan(base.text);
  if (!parsed.ok) return refuse(parsed.message);
  const target = await resolveTarget(base.project);
  if (!target.ok) return refuse(target.message);

  const keyed = withKeys(target.value, parsed.items);
  const known = await existingKeys(keyed.map((i) => i.key));
  if (!known.ok) return refuse(known.message);
  const fresh = keyed.filter((i) => !known.value.has(i.key));
  const existing = keyed.filter((i) => known.value.has(i.key));

  if (field(form, "intent") === "import") {
    if (fresh.length > 0) {
      const saved = await saveImport(target.value, fresh, base.fileName === "" ? null : base.fileName);
      // Some rows may have been saved before a failure, so the other pages are refreshed either way.
      refresh();
      if (!saved.ok) return refuse(saved.message);
      return { ...base, result: { added: saved.value, already: existing.length + (fresh.length - saved.value), repeated: parsed.repeated.length, targetName: target.value.name, href: target.value.href } };
    }
    return { ...base, result: { added: 0, already: existing.length, repeated: parsed.repeated.length, targetName: target.value.name, href: target.value.href } };
  }

  const facts = (list: typeof keyed): PlanFact[] => list.map((i) => ({ line: i.line, title: i.title }));
  return {
    ...base,
    preview: { fresh: facts(fresh), existing: facts(existing), ticked: parsed.ticked, repeated: parsed.repeated, refused: parsed.refused, targetName: target.value.name },
  };
}
