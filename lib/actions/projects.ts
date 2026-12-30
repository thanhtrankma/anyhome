"use server";

import { revalidatePath } from "next/cache";

import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { requireAdmin } from "@/lib/actions/guard";
import { db, defined } from "@/lib/db";
import { newId, projectToRow } from "@/lib/store";
import type { Project, PublishStatus } from "@/lib/types";
import { projectSchema, type ProjectInput } from "@/lib/validations/project";

const refresh = () => revalidatePath("/", "layout");

export async function saveProject(id: string | null, input: ProjectInput): Promise<ActionResult> {
  await requireAdmin();
  const parsed = projectSchema.safeParse(input);
  if (!parsed.success) return fail("Vui lòng kiểm tra lại các trường bị lỗi", parsed.error);

  const { render, real, client, gallery, ...rest } = parsed.data;
  const sql = await db();
  const dup = await sql`select id from projects where slug = ${rest.slug} and id <> ${id ?? ""} limit 1`;
  if (dup.length) {
    return { ok: false, error: "Slug đã tồn tại", fieldErrors: { slug: ["Slug đã được dùng"] } };
  }

  const fields: Omit<Project, "id" | "createdAt"> = {
    ...rest,
    client: client || undefined,
    gallery: gallery.length ? gallery : [rest.cover],
    beforeAfter: render && real ? { render, real } : undefined,
  };

  if (id) await sql`update projects set ${sql(defined(projectToRow(fields)))} where id = ${id}`;
  else await sql`insert into projects ${sql(defined(projectToRow({ ...fields, id: newId("prj"), createdAt: new Date().toISOString() })))}`;

  refresh();
  return ok(undefined);
}

export async function setProjectStatus(id: string, status: PublishStatus): Promise<ActionResult> {
  await requireAdmin();
  const sql = await db();
  const rows = await sql`update projects set status = ${status} where id = ${id} returning id`;
  if (!rows.length) return fail("Không tìm thấy dự án");
  refresh();
  return ok(undefined);
}

export async function deleteProject(id: string): Promise<ActionResult> {
  await requireAdmin();
  const sql = await db();
  await sql`delete from projects where id = ${id}`;
  refresh();
  return ok(undefined);
}
