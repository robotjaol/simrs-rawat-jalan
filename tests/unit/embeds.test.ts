// Static check: every PostgREST embed in the source resolves to exactly one
// foreign key path in the real migrated schema (no live Supabase needed)
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createDb } from "../db/harness";

type Fk = { name: string; table: string; column: string; ref: string };
type Embed = { name: string; hint: string | null; children: Embed[] };

function walk(dir: string, out: string[] = []) {
  for (const entry of readdirSync(dir)) {
    if (["node_modules", ".next", "tests", "scripts"].includes(entry)) continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(entry)) out.push(full);
  }
  return out;
}

function splitTop(text: string) {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const ch of text) {
    if (ch === "(") depth += 1;
    if (ch === ")") depth -= 1;
    if (ch === "," && depth === 0) {
      parts.push(current.trim());
      current = "";
    } else current += ch;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function parseSelect(text: string): Embed[] {
  const embeds: Embed[] = [];
  for (const part of splitTop(text)) {
    const open = part.indexOf("(");
    if (open === -1) continue;
    const head = part.slice(0, open);
    const body = part.slice(open + 1, part.lastIndexOf(")"));
    const [first, ...mods] = head.split("!");
    const name = first.includes(":") ? first.split(":")[1] : first;
    const hint = mods.find((m) => m !== "inner" && m !== "left") ?? null;
    embeds.push({ name: name.trim(), hint, children: parseSelect(body) });
  }
  return embeds;
}

describe("PostgREST embeds match the schema", () => {
  it("resolves every embedded relation to a single foreign key", async () => {
    const db = await createDb();
    const { rows } = await db.query<Fk>(`
      select c.conname as name, c.conrelid::regclass::text as "table",
             a.attname as "column", c.confrelid::regclass::text as ref
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
      where c.contype = 'f' and c.connamespace = 'public'::regnamespace
    `);
    const clean = (t: string) => t.replace(/^public\./, "");
    const fks = rows.map((r) => ({ ...r, table: clean(r.table), ref: clean(r.ref) }));

    const problems: string[] = [];
    let checked = 0;
    const resolve = (parent: string, embed: Embed, file: string) => {
      const candidates = fks.filter(
        (fk) => (fk.table === parent && fk.ref === embed.name) || (fk.table === embed.name && fk.ref === parent),
      );
      let matched = candidates;
      if (embed.hint) matched = candidates.filter((fk) => fk.name === embed.hint || fk.column === embed.hint);
      checked += 1;
      if (matched.length === 0) problems.push(`${file}: ${parent} -> ${embed.name} (hint ${embed.hint ?? "none"}) has no foreign key`);
      else if (matched.length > 1 && !embed.hint) problems.push(`${file}: ${parent} -> ${embed.name} is ambiguous, add a !fk hint`);
      for (const child of embed.children) resolve(embed.name, child, file);
    };

    const pattern = /\.from\("(\w+)"\)\s*\.select\(\s*(["`])([\s\S]*?)\2/g;
    for (const file of walk(join(__dirname, "../.."))) {
      const source = readFileSync(file, "utf8");
      for (const match of source.matchAll(pattern)) {
        for (const embed of parseSelect(match[3])) resolve(match[1], embed, file.split("simrs-rawat-jalan/")[1] ?? file);
      }
    }
    expect(checked).toBeGreaterThan(10);
    expect(problems).toEqual([]);
  }, 60000);
});
