import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";

import { PUBLIC_BUCKETS, contentTypeOf, mediaPath } from "@/lib/media";

/** Phục vụ tệp upload công khai: /media/<bucket>/<key> → MEDIA_DIR/<bucket>/<key> */
async function serve(params: Promise<{ bucket: string; path: string[] }>, withBody: boolean) {
  const { bucket, path } = await params;
  const key = path.join("/");
  const file = PUBLIC_BUCKETS.includes(bucket) ? mediaPath(bucket, key) : null;
  const info = file ? await stat(file).catch(() => null) : null;
  if (!file || !info?.isFile()) return new Response("Not found", { status: 404 });

  const type = contentTypeOf(key);
  const headers = new Headers({
    "Content-Type": type,
    "Content-Length": String(info.size),
    "Last-Modified": info.mtime.toUTCString(),
    // Ảnh upload mang tên UUID mới mỗi lần tải lên → cache vĩnh viễn được
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
  });
  // SVG có thể chứa script — không cho chạy khi mở trực tiếp
  if (type === "image/svg+xml") headers.set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; sandbox");

  if (!withBody) return new Response(null, { headers });
  return new Response(Readable.toWeb(createReadStream(file)) as ReadableStream, { headers });
}

export async function GET(_req: Request, { params }: RouteContext<"/media/[bucket]/[...path]">) {
  return serve(params, true);
}

export async function HEAD(_req: Request, { params }: RouteContext<"/media/[bucket]/[...path]">) {
  return serve(params, false);
}
