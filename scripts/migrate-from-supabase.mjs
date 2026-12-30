#!/usr/bin/env node
/**
 * Chuyển dữ liệu một lần từ Supabase sang PostgreSQL + thư mục tệp trên máy chủ.
 *
 *   SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SECRET_KEY=sb_secret_... \
 *   DATABASE_URL=postgres://app:pw@host:5432/app MEDIA_DIR=/data/media \
 *   node scripts/migrate-from-supabase.mjs [--dry-run]
 *
 * - Chỉ ĐỌC từ Supabase (GET PostgREST/Storage + POST /storage/v1/object/list). Không ghi gì lên Supabase.
 * - Chạy lại được: bảng dùng `on conflict do nothing`, tệp đã có cùng kích thước thì bỏ qua.
 * - --dry-run: chỉ đọc nguồn và in số liệu, không ghi database hay đĩa.
 */
import { createWriteStream } from "node:fs";
import { mkdir, readFile, rename, stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

import postgres from "postgres";

const DRY = process.argv.slice(2).includes("--dry-run");
const unknown = process.argv.slice(2).filter((a) => a !== "--dry-run");
if (unknown.length) {
  console.error(`Tham số không hợp lệ: ${unknown.join(" ")}\nCách dùng: node scripts/migrate-from-supabase.mjs [--dry-run]`);
  process.exit(2);
}

/** Bảng theo thứ tự phụ thuộc khoá ngoại (hiện không có FK) và khoá chính để phân trang */
const TABLES = [
  { name: "projects", pk: "id" },
  { name: "posts", pk: "id" },
  { name: "equipments", pk: "id" },
  { name: "leads", pk: "id" },
  { name: "site_settings", pk: "id" },
  { name: "site_content", pk: "key" },
];
/** Bucket app dùng: "uploads" (ảnh công khai), "documents" (Profile PDF, private) */
const BUCKETS = ["uploads", "documents"];
const PAGE = 1000;

const env = (name, required = true) => {
  const v = process.env[name];
  if (!v && required) {
    console.error(`Thiếu biến môi trường ${name}`);
    process.exit(2);
  }
  return v;
};

const SUPABASE_URL = env("SUPABASE_URL").replace(/\/+$/, "");
const KEY = env("SUPABASE_SECRET_KEY");
const DATABASE_URL = env("DATABASE_URL", !DRY);
const MEDIA_DIR = env("MEDIA_DIR", !DRY) && path.resolve(process.env.MEDIA_DIR);

// Khoá mới sb_secret_... chỉ gửi qua `apikey`; khoá JWT cũ (eyJ...) gửi thêm Authorization
const AUTH = { apikey: KEY, ...(KEY.startsWith("eyJ") ? { Authorization: `Bearer ${KEY}` } : {}) };

async function get(url, headers = {}) {
  const res = await fetch(url, { headers: { ...AUTH, ...headers } });
  if (!res.ok) throw new Error(`GET ${url} → ${res.status} ${await res.text().catch(() => "")}`);
  return res;
}

/* ─────────────────────────── Database ─────────────────────────── */

/** Đọc toàn bộ bảng từ PostgREST theo từng trang; trả về { rows, total } */
async function fetchTable({ name, pk }) {
  const rows = [];
  let total = null;
  for (;;) {
    const url = `${SUPABASE_URL}/rest/v1/${name}?select=*&order=${pk}.asc&limit=${PAGE}&offset=${rows.length}`;
    const res = await get(url, { Accept: "application/json", Prefer: "count=exact" });
    const range = res.headers.get("content-range"); // "0-999/1234" hoặc "*/0"
    if (range?.includes("/")) total = Number(range.split("/")[1]) || 0;
    const page = await res.json();
    rows.push(...page);
    // Supabase có thể giới hạn số dòng mỗi lần (max rows) thấp hơn PAGE → dựa vào tổng từ Content-Range
    if (!page.length || (total !== null ? rows.length >= total : page.length < PAGE)) break;
  }
  return { rows, total: total ?? rows.length };
}

/** Cột của bảng đích: tên → kiểu (data_type / udt_name) */
async function columnsOf(sql, table) {
  const cols = await sql`
    select column_name, data_type, udt_name from information_schema.columns
    where table_schema = 'public' and table_name = ${table} order by ordinal_position`;
  return new Map(cols.map((c) => [c.column_name, c]));
}

async function insertRows(sql, table, rows) {
  if (!rows.length) return 0;
  const cols = await columnsOf(sql, table);
  const names = Object.keys(rows[0]).filter((c) => cols.has(c));
  const skipped = Object.keys(rows[0]).filter((c) => !cols.has(c));
  if (skipped.length) console.warn(`  ! ${table}: bỏ qua cột không có ở đích: ${skipped.join(", ")}`);

  let inserted = 0;
  for (let i = 0; i < rows.length; i += 200) {
    // Giá trị jsonb truyền nguyên (postgres tự JSON.stringify theo kiểu cột)
    const batch = rows.slice(i, i + 200).map((r) => Object.fromEntries(names.map((c) => [c, r[c] ?? null])));
    const res = await sql`insert into ${sql(table)} ${sql(batch, names)} on conflict do nothing`;
    inserted += res.count;
  }
  return inserted;
}

/** Đặt lại sequence (serial/identity) = max(cột) */
async function resetSequences(sql, table) {
  const seqs = await sql`
    select a.attname as col, pg_get_serial_sequence(quote_ident(${table}), a.attname) as seq
    from pg_attribute a
    where a.attrelid = ${"public." + table}::regclass and a.attnum > 0 and not a.attisdropped`;
  for (const { col, seq } of seqs) {
    if (!seq) continue;
    await sql.unsafe(
      `select setval($1, coalesce((select max(${quoteIdent(col)}) from ${quoteIdent(table)}), 1),
        (select max(${quoteIdent(col)}) from ${quoteIdent(table)}) is not null)`,
      [seq],
    );
  }
}

const quoteIdent = (s) => `"${s.replace(/"/g, '""')}"`;
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Đổi URL Supabase Storage trong mọi cột văn bản/jsonb/mảng text sang /media/...:
 *   {SUPABASE_URL}/storage/v1/object/public/<bucket>/<key>            → /media/<bucket>/<key>
 *   {SUPABASE_URL}/storage/v1/render/image/public/<bucket>/<key>?...  → /media/<bucket>/<key>
 */
async function rewriteUrls(sql, table) {
  const objectPrefix = `${SUPABASE_URL}/storage/v1/object/public/`;
  const renderPrefix = `${SUPABASE_URL}/storage/v1/render/image/public/`;
  const renderRe = `${escapeRegex(renderPrefix)}([^?"'\\s<>),}]*)(\\?[^"'\\s<>),}]*)?`;
  const changed = {};

  for (const [col, { data_type, udt_name }] of await columnsOf(sql, table)) {
    const cast =
      data_type === "text" || data_type === "character varying"
        ? null
        : udt_name === "jsonb" || udt_name === "json"
          ? udt_name
          : data_type === "ARRAY" && ["_text", "_varchar"].includes(udt_name)
            ? `${udt_name.slice(1)}[]`
            : undefined;
    if (cast === undefined) continue;

    const c = quoteIdent(col);
    const asText = cast ? `${c}::text` : c;
    const expr = `regexp_replace(replace(${asText}, $1, '/media/'), $2, '/media/\\1', 'g')`;
    const res = await sql.unsafe(
      `update ${quoteIdent(table)} set ${c} = ${cast ? `(${expr})::${cast}` : expr}
       where ${asText} like $3 or ${asText} like $4`,
      [objectPrefix, renderRe, `%${likeEscape(objectPrefix)}%`, `%${likeEscape(renderPrefix)}%`],
    );
    if (res.count) changed[col] = res.count;
  }
  return changed;
}

const likeEscape = (s) => s.replace(/[\\%_]/g, "\\$&");

/* ─────────────────────────── Storage ─────────────────────────── */

/** Liệt kê đệ quy mọi tệp trong bucket: [{ key, size }] (mục có id === null là thư mục) */
async function listBucket(bucket, prefix = "") {
  const files = [];
  for (let offset = 0; ; offset += PAGE) {
    const res = await fetch(`${SUPABASE_URL}/storage/v1/object/list/${bucket}`, {
      method: "POST",
      headers: { ...AUTH, "Content-Type": "application/json" },
      body: JSON.stringify({ prefix, limit: PAGE, offset, sortBy: { column: "name", order: "asc" } }),
    });
    if (!res.ok) throw new Error(`LIST ${bucket}/${prefix} → ${res.status} ${await res.text().catch(() => "")}`);
    const items = await res.json();
    for (const item of items) {
      const key = prefix ? `${prefix}/${item.name}` : item.name;
      if (item.id === null) files.push(...(await listBucket(bucket, key)));
      else if (item.name !== ".emptyFolderPlaceholder") files.push({ key, size: item.metadata?.size ?? null });
    }
    if (items.length < PAGE) break;
  }
  return files;
}

function localPath(bucket, key) {
  const base = path.join(MEDIA_DIR, bucket);
  const full = path.join(base, ...key.split("/"));
  if (!full.startsWith(base + path.sep)) throw new Error(`Tên tệp không hợp lệ: ${bucket}/${key}`);
  return full;
}

async function downloadFile(bucket, { key, size }) {
  const file = localPath(bucket, key);
  const existing = await stat(file).catch(() => null);
  if (existing?.isFile() && size !== null && existing.size === size) return "skipped";

  const encoded = key.split("/").map(encodeURIComponent).join("/");
  const res = await get(`${SUPABASE_URL}/storage/v1/object/${bucket}/${encoded}`);
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.part`;
  await pipeline(Readable.fromWeb(res.body), createWriteStream(tmp));
  await rename(tmp, file);
  return "downloaded";
}

/* ─────────────────────────── Chạy ─────────────────────────── */

async function main() {
  console.log(`Nguồn: ${SUPABASE_URL}${DRY ? "  (--dry-run: không ghi gì)" : ""}`);
  const sql = DRY ? null : postgres(DATABASE_URL, { max: 4, onnotice: () => {} });

  try {
    if (sql) {
      const schema = await readFile(new URL("../db/schema.sql", import.meta.url), "utf8");
      await sql.unsafe(schema).simple();
      console.log("✓ Đã áp dụng db/schema.sql");
    }

    console.log("\nBảng:");
    const report = [];
    for (const table of TABLES) {
      const { rows, total } = await fetchTable(table);
      if (!sql) {
        report.push({ table: table.name, source: total });
        continue;
      }
      const inserted = await insertRows(sql, table.name, rows);
      await resetSequences(sql, table.name);
      const rewritten = await rewriteUrls(sql, table.name);
      const [{ count }] = await sql`select count(*)::int as count from ${sql(table.name)}`;
      report.push({
        table: table.name,
        source: total,
        target: count,
        inserted,
        "urls rewritten": Object.entries(rewritten).map(([c, n]) => `${c}:${n}`).join(" ") || "-",
      });
    }
    console.table(report);

    console.log("\nTệp:");
    const fileReport = [];
    for (const bucket of BUCKETS) {
      const files = await listBucket(bucket);
      const bytes = files.reduce((s, f) => s + (f.size ?? 0), 0);
      const row = { bucket, files: files.length, MB: +(bytes / 1048576).toFixed(1) };
      if (!DRY) {
        row.downloaded = row.skipped = 0;
        for (const f of files) row[await downloadFile(bucket, f)]++;
      }
      fileReport.push(row);
    }
    console.table(fileReport);

    const mismatched = report.filter((r) => r.target !== undefined && r.target < r.source);
    if (mismatched.length) {
      console.warn(`\n! Đích ít dòng hơn nguồn ở: ${mismatched.map((r) => r.table).join(", ")}`);
      process.exitCode = 1;
    }
  } finally {
    await sql?.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
