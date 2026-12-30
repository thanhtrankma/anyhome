"use server";

import { revalidatePath } from "next/cache";

import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { requireAdmin } from "@/lib/actions/guard";
import { sanitizeHtml } from "@/lib/sanitize";
import { db, defined } from "@/lib/db";
import { getPostById, newId, postToRow } from "@/lib/store";
import type { PublishStatus } from "@/lib/types";
import { postSchema, type PostInput } from "@/lib/validations/post";

const refresh = () => revalidatePath("/", "layout");

export async function savePost(id: string | null, input: PostInput): Promise<ActionResult<{ id: string }>> {
  await requireAdmin();
  const parsed = postSchema.safeParse(input);
  if (!parsed.success) return fail("Vui lòng kiểm tra lại các trường bị lỗi", parsed.error);

  const data = { ...parsed.data, content: sanitizeHtml(parsed.data.content) };
  const sql = await db();
  const dup = await sql`select id from posts where slug = ${data.slug} and id <> ${id ?? ""} limit 1`;
  if (dup.length) {
    return { ok: false, error: "Slug đã tồn tại", fieldErrors: { slug: ["Slug đã được dùng cho bài khác"] } };
  }

  const now = new Date().toISOString();
  const existing = id ? await getPostById(id) : null;

  if (existing) {
    const publishedAt = data.status === "published" ? (existing.publishedAt ?? now) : existing.publishedAt;
    const row = defined(postToRow({ ...data, updatedAt: now, publishedAt }));
    await sql`update posts set ${sql(row)} where id = ${existing.id}`;
    refresh();
    return ok({ id: existing.id });
  }

  const newPostId = newId("post");
  const row = postToRow({ ...data, id: newPostId, publishedAt: data.status === "published" ? now : null, updatedAt: now });
  await sql`insert into posts ${sql(row)}`;
  refresh();
  return ok({ id: newPostId });
}

export async function setPostStatus(id: string, status: PublishStatus): Promise<ActionResult> {
  await requireAdmin();
  const post = await getPostById(id);
  if (!post) return fail("Không tìm thấy bài viết");
  const now = new Date().toISOString();
  const row = defined(
    postToRow({ status, updatedAt: now, publishedAt: status === "published" ? (post.publishedAt ?? now) : post.publishedAt }),
  );
  const sql = await db();
  await sql`update posts set ${sql(row)} where id = ${id}`;
  refresh();
  return ok(undefined);
}

export async function deletePost(id: string): Promise<ActionResult> {
  await requireAdmin();
  const sql = await db();
  await sql`delete from posts where id = ${id}`;
  refresh();
  return ok(undefined);
}
