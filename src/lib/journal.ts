import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { marked } from "marked";
import { enhanceHtml, parseExtras, type Extras } from "./extras";

// Articles live as Markdown files in /content/journal (one file per post).
const DIR = path.join(process.cwd(), "content", "journal");

export type PostMeta = {
  slug: string;
  title: string;
  description: string;
  date: string; // ISO
  category: string;
  author: string;
  readMinutes: number;
  number: number;
  /** "notes" for a newsletter issue (Hybridman Notes), null for a letter */
  series: "notes" | null;
  cover: string | null;
  level: Extras["level"];
  updated: string | null;
};

export type Post = PostMeta & { html: string; extras: Extras };

function readFile(file: string): Post {
  const slug = file.replace(/\.md$/, "");
  const raw = fs.readFileSync(path.join(DIR, file), "utf8");
  const { data, content } = matter(raw);
  const words = content.split(/\s+/).filter(Boolean).length;
  return {
    slug,
    title: String(data.title ?? slug),
    description: String(data.description ?? ""),
    date: String(data.date ?? ""),
    category: String(data.category ?? "Article"),
    author: String(data.author ?? "Hybridman editorial team"),
    readMinutes: Math.max(1, Math.round(words / 200)),
    number: Number(data.number ?? 0),
    series: data.series === "notes" ? "notes" : null,
    cover: data.cover ? String(data.cover) : null,
    level: parseExtras(data).level,
    updated: data.updated ? String(data.updated) : null,
    extras: parseExtras(data),
    html: enhanceHtml(marked.parse(content, { async: false }) as string),
  };
}

export function getPosts(): PostMeta[] {
  if (!fs.existsSync(DIR)) return [];
  return fs
    .readdirSync(DIR)
    .filter((f) => f.endsWith(".md"))
    .map((f) => {
      const { html: _html, extras: _x, ...meta } = readFile(f);
      void _html;
      void _x;
      return meta;
    })
    .sort((a, b) => b.date.localeCompare(a.date) || (a.series === b.series ? 0 : a.series === "notes" ? -1 : 1));
}

export function getPost(slug: string): Post | null {
  const file = `${slug}.md`;
  if (!/^[a-z0-9-]+$/.test(slug) || !fs.existsSync(path.join(DIR, file))) return null;
  return readFile(file);
}

export { formatDate, postLabel } from "./format";
