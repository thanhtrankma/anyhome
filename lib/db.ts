import "server-only";

import { connection } from "next/server";
import postgres, { type Sql } from "postgres";

/**
 * Kết nối PostgreSQL phía server (DATABASE_URL — schema ở db/schema.sql).
 * Pool chỉ được tạo ở truy vấn đầu tiên, nên `next build` không cần database.
 * Tuyệt đối không import file này vào Client Component.
 */
const globalForDb = globalThis as unknown as { __anyhomeSql?: Sql };

function sql(): Sql {
  if (globalForDb.__anyhomeSql) return globalForDb.__anyhomeSql;

  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Thiếu DATABASE_URL (vd. postgres://app:mat-khau@localhost:5432/anyhome)");

  globalForDb.__anyhomeSql = postgres(url, { max: 10, idle_timeout: 60, onnotice: () => {} });
  return globalForDb.__anyhomeSql;
}

/**
 * Lấy client database. `connection()` báo Next.js rằng trang dùng dữ liệu chỉ render khi có
 * request thật — không prerender lúc build (khi build không có database).
 */
export async function db(): Promise<Sql> {
  await connection();
  return sql();
}

/** Bỏ các trường `undefined` — để update một phần chỉ ghi những cột được truyền vào. */
export const defined = <T extends Record<string, unknown>>(row: T) =>
  Object.fromEntries(Object.entries(row).filter(([, v]) => v !== undefined)) as Partial<T>;
