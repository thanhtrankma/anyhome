import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";

import { DOCUMENT_BUCKET, mediaPath } from "@/lib/media";
import { getSettings, incrementProfileDownloads } from "@/lib/store";

/** Tải Profile PDF + đếm lượt tải cho Dashboard. */
export async function GET() {
  const [settings] = await Promise.all([
    getSettings(),
    // Đếm lượt tải không được làm hỏng việc tải file
    incrementProfileDownloads().catch((e) => console.error(e)),
  ]);

  const file = settings.profilePdfFile ? mediaPath(DOCUMENT_BUCKET, settings.profilePdfFile) : null;
  const info = file ? await stat(file).catch(() => null) : null;
  if (file && info?.isFile()) {
    return new Response(Readable.toWeb(createReadStream(file)) as ReadableStream, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Length": String(info.size),
        "Content-Disposition": 'attachment; filename="Anyhome-Company-Profile.pdf"',
        "Cache-Control": "no-store",
      },
    });
  }
  // Chưa upload hoặc tệp trên đĩa bị mất → quay về URL mặc định
  return Response.redirect(settings.profilePdfUrl, 302);
}
