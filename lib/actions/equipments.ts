"use server";

import { revalidatePath } from "next/cache";

import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { requireAdmin } from "@/lib/actions/guard";
import { db } from "@/lib/db";
import { newId } from "@/lib/store";
import { equipmentSchema, type EquipmentInput } from "@/lib/validations/settings";

export async function saveEquipment(id: string | null, input: EquipmentInput): Promise<ActionResult> {
  await requireAdmin();
  const parsed = equipmentSchema.safeParse(input);
  if (!parsed.success) return fail("Thông tin thiết bị chưa hợp lệ", parsed.error);

  const sql = await db();
  if (id) await sql`update equipments set ${sql(parsed.data)} where id = ${id}`;
  else await sql`insert into equipments ${sql({ ...parsed.data, id: newId("eq") })}`;

  revalidatePath("/", "layout");
  return ok(undefined);
}

export async function deleteEquipment(id: string): Promise<ActionResult> {
  await requireAdmin();
  const sql = await db();
  await sql`delete from equipments where id = ${id}`;
  revalidatePath("/", "layout");
  return ok(undefined);
}
