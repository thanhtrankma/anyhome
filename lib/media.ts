import "server-only";

import { mkdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Tệp upload lưu trên đĩa máy chủ: MEDIA_DIR/<bucket>/<key> (giữ nguyên bucket & key như thời Supabase Storage).
 * - "uploads": ảnh công khai, phục vụ tại /media/uploads/<key> (app/media/[bucket]/[...path]/route.ts)
 * - "documents": Profile PDF, không công khai — chỉ tải qua /api/profile (để đếm lượt tải)
 */
export const UPLOAD_BUCKET = "uploads";
export const DOCUMENT_BUCKET = "documents";
export const PUBLIC_BUCKETS: readonly string[] = [UPLOAD_BUCKET];

// turbopackIgnore: đường dẫn chỉ biết lúc chạy — không để Turbopack đưa cả dự án vào bản build standalone
export function mediaRoot(): string {
  const dir = process.env.MEDIA_DIR;
  if (dir) return path.resolve(/*turbopackIgnore: true*/ dir);
  if (process.env.NODE_ENV === "production") throw new Error("Thiếu MEDIA_DIR (thư mục lưu tệp upload)");
  return path.resolve(/*turbopackIgnore: true*/ ".data/media");
}

/** Đường dẫn tuyệt đối của 1 tệp; trả null nếu bucket/key không hợp lệ (chặn path traversal). */
export function mediaPath(bucket: string, key: string): string | null {
  const parts = key.split("/");
  const bad = (s: string) => !s || s === "." || s === ".." || /[\\\0]/.test(s);
  if (bad(bucket) || bucket.includes("/") || parts.some(bad)) return null;

  const base = path.join(/*turbopackIgnore: true*/ mediaRoot(), bucket);
  const full = path.join(/*turbopackIgnore: true*/ base, ...parts);
  return full.startsWith(base + path.sep) ? full : null;
}

/** URL công khai (site-relative) của tệp trong bucket public */
export const mediaUrl = (bucket: string, key: string) =>
  `/media/${bucket}/${key.split("/").map(encodeURIComponent).join("/")}`;

/** Ghi tệp (ghi ra tệp tạm rồi rename — người đang tải không bao giờ đọc phải tệp ghi dở). */
export async function saveMedia(bucket: string, key: string, bytes: Buffer) {
  const file = mediaPath(bucket, key);
  if (!file) throw new Error(`Tên tệp không hợp lệ: ${bucket}/${key}`);
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${crypto.randomUUID()}.tmp`;
  await writeFile(tmp, bytes);
  await rename(tmp, file);
}

const TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  avif: "image/avif",
  gif: "image/gif",
  svg: "image/svg+xml",
  ico: "image/x-icon",
  pdf: "application/pdf",
  mp4: "video/mp4",
  webm: "video/webm",
};

export const contentTypeOf = (key: string) =>
  TYPES[key.split(".").pop()?.toLowerCase() ?? ""] ?? "application/octet-stream";
