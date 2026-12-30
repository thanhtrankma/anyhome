import "server-only";

import { mergeContent, type ContentKey, type SiteContent } from "@/lib/content";
import { defaultSettings } from "@/lib/data";
import { db, defined } from "@/lib/db";
import type { Equipment, Lead, Post, Project, SiteSettings } from "@/lib/types";

/**
 * Lớp truy cập dữ liệu (PostgreSQL qua DATABASE_URL — schema ở db/schema.sql).
 * Cột trong DB dùng snake_case; các hàm map bên dưới chuyển sang kiểu camelCase của lib/types.ts.
 */

type Row = Record<string, unknown>;

export const newId = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`;

/* ─────────────────────────── Mappers ─────────────────────────── */

const iso = (v: unknown) => (v ? new Date(v as string | Date).toISOString() : null);

const toProject = (r: Row): Project => ({
  id: r.id as string,
  slug: r.slug as string,
  title: r.title as string,
  category: r.category as Project["category"],
  location: r.location as string,
  scale: r.scale as string,
  area: r.area as number,
  year: r.year as number,
  client: (r.client as string | null) ?? undefined,
  scope: r.scope as string[],
  summary: r.summary as string,
  cover: r.cover as string,
  gallery: r.gallery as string[],
  beforeAfter: (r.before_after as Project["beforeAfter"] | null) ?? undefined,
  featured: r.featured as boolean,
  status: r.status as Project["status"],
  createdAt: iso(r.created_at)!,
});

export const projectToRow = (p: Partial<Project>): Row => ({
  id: p.id,
  slug: p.slug,
  title: p.title,
  category: p.category,
  location: p.location,
  scale: p.scale,
  area: p.area,
  year: p.year,
  client: p.client ?? null,
  scope: p.scope,
  summary: p.summary,
  cover: p.cover,
  gallery: p.gallery,
  before_after: p.beforeAfter ?? null,
  featured: p.featured,
  status: p.status,
  created_at: p.createdAt,
});

const toPost = (r: Row): Post => ({
  id: r.id as string,
  slug: r.slug as string,
  title: r.title as string,
  excerpt: r.excerpt as string,
  content: r.content as string,
  cover: r.cover as string,
  category: r.category as Post["category"],
  tags: r.tags as string[],
  author: r.author as string,
  status: r.status as Post["status"],
  publishedAt: iso(r.published_at),
  updatedAt: iso(r.updated_at)!,
});

export const postToRow = (p: Partial<Post>): Row => ({
  id: p.id,
  slug: p.slug,
  title: p.title,
  excerpt: p.excerpt,
  content: p.content,
  cover: p.cover,
  category: p.category,
  tags: p.tags,
  author: p.author,
  status: p.status,
  published_at: p.publishedAt,
  updated_at: p.updatedAt,
});

const toEquipment = (r: Row): Equipment => ({
  id: r.id as string,
  name: r.name as string,
  group: r.group as Equipment["group"],
  spec: r.spec as string,
  quantity: r.quantity as number,
  unit: r.unit as string,
  origin: r.origin as string,
  image: r.image as string,
});

const toLead = (r: Row): Lead => ({
  id: r.id as string,
  name: r.name as string,
  phone: r.phone as string,
  email: (r.email as string | null) ?? undefined,
  projectType: r.project_type as Lead["projectType"],
  area: (r.area as string | null) ?? undefined,
  budget: (r.budget as string | null) ?? undefined,
  message: (r.message as string | null) ?? undefined,
  status: r.status as Lead["status"],
  createdAt: iso(r.created_at)!,
});

export const leadToRow = (l: Lead): Row => ({
  id: l.id,
  name: l.name,
  phone: l.phone,
  email: l.email ?? null,
  project_type: l.projectType,
  area: l.area ?? null,
  budget: l.budget ?? null,
  message: l.message ?? null,
  status: l.status,
  created_at: l.createdAt,
});

const toSettings = (r: Row): SiteSettings => ({
  hotline: r.hotline as string,
  hotline2: r.hotline2 as string,
  zalo: r.zalo as string,
  email: r.email as string,
  website: r.website as string,
  hqAddress: r.hq_address as string,
  officeAddress: r.office_address as string,
  branchAddress: r.branch_address as string,
  mapQuery: r.map_query as string,
  stats: r.stats as SiteSettings["stats"],
  profilePdfUrl: r.profile_pdf_url as string,
  profilePdfFile: (r.profile_pdf_file as string | null) ?? null,
  profilePdfUpdatedAt: iso(r.profile_pdf_updated_at),
});

export const settingsToRow = (s: Partial<SiteSettings>): Row => {
  const map: Record<keyof SiteSettings, string> = {
    hotline: "hotline",
    hotline2: "hotline2",
    zalo: "zalo",
    email: "email",
    website: "website",
    hqAddress: "hq_address",
    officeAddress: "office_address",
    branchAddress: "branch_address",
    mapQuery: "map_query",
    stats: "stats",
    profilePdfUrl: "profile_pdf_url",
    profilePdfFile: "profile_pdf_file",
    profilePdfUpdatedAt: "profile_pdf_updated_at",
  };
  return Object.fromEntries(
    Object.entries(s).map(([k, v]) => [map[k as keyof SiteSettings], v]),
  );
};

/* ─────────────────────────── Truy vấn ─────────────────────────── */

export async function getProjects(): Promise<Project[]> {
  const sql = await db();
  return (await sql`select * from projects order by created_at desc`).map(toProject);
}

export async function getPublishedProjects(): Promise<Project[]> {
  const sql = await db();
  return (await sql`select * from projects where status = 'published' order by year desc, created_at desc`).map(toProject);
}

export async function getPosts(): Promise<Post[]> {
  const sql = await db();
  return (await sql`select * from posts order by updated_at desc`).map(toPost);
}

export async function getPublishedPosts(): Promise<Post[]> {
  const sql = await db();
  return (await sql`select * from posts where status = 'published' order by published_at desc`).map(toPost);
}

export async function getPublishedPostBySlug(slug: string): Promise<Post | null> {
  const sql = await db();
  const [row] = await sql`select * from posts where status = 'published' and slug = ${slug} limit 1`;
  return row ? toPost(row) : null;
}

export async function getPostById(id: string): Promise<Post | null> {
  const sql = await db();
  const [row] = await sql`select * from posts where id = ${id} limit 1`;
  return row ? toPost(row) : null;
}

export async function getEquipments(): Promise<Equipment[]> {
  const sql = await db();
  return (await sql`select * from equipments order by created_at asc`).map(toEquipment);
}

export async function getLeads(): Promise<Lead[]> {
  const sql = await db();
  return (await sql`select * from leads order by created_at desc`).map(toLead);
}

async function getSettingsRow(): Promise<Row | null> {
  const sql = await db();
  const [row] = await sql`select * from site_settings where id = 1`;
  return row ?? null;
}

/** Chưa chạy seed → dùng giá trị mặc định trong lib/data.ts để site vẫn hiển thị. */
export async function getSettings(): Promise<SiteSettings> {
  const row = await getSettingsRow();
  return row ? { ...defaultSettings, ...toSettings(row) } : defaultSettings;
}

export async function getProfileDownloads(): Promise<number> {
  return ((await getSettingsRow())?.profile_downloads as number | undefined) ?? 0;
}

/** Tăng nguyên tử trong database (hàm increment_profile_downloads ở db/schema.sql) */
export async function incrementProfileDownloads() {
  const sql = await db();
  await sql`select increment_profile_downloads()`;
}

export async function saveSettings(patch: Partial<SiteSettings>) {
  const sql = await db();
  const row = defined(settingsToRow(patch));
  if (!Object.keys(row).length) return;
  await sql`
    insert into site_settings ${sql({ id: 1, ...row })}
    on conflict (id) do update set ${sql(row)}
  `;
}

/** Nội dung "Giao diện & cài đặt". Chưa tạo bảng site_content → dùng mặc định để site vẫn chạy. */
export async function getSiteContent(): Promise<SiteContent> {
  const sql = await db();
  try {
    const rows = await sql`select key, data from site_content`;
    return mergeContent(Object.fromEntries(rows.map((r) => [r.key, r.data])));
  } catch (e) {
    console.error(`Database (site_content): ${(e as Error).message}`);
    return mergeContent({});
  }
}

export async function saveSiteContent(key: ContentKey, data: Record<string, unknown>) {
  const sql = await db();
  await sql`
    insert into site_content ${sql({ key, data, updated_at: new Date() })}
    on conflict (key) do update set data = excluded.data, updated_at = excluded.updated_at
  `;
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export function getLeadStats(leads: Lead[]) {
  const since = Date.now() - WEEK_MS;
  return {
    total: leads.length,
    new: leads.filter((l) => l.status === "new").length,
    thisWeek: leads.filter((l) => new Date(l.createdAt).getTime() > since).length,
    conversion: leads.length ? Math.round((leads.filter((l) => l.status === "closed").length / leads.length) * 100) : 0,
  };
}

