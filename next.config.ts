import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Gói gọn để chạy bằng Docker trên VPS (deploy/)
  output: "standalone",
  images: {
    formats: ["image/avif", "image/webp"],
    qualities: [60, 75, 90],
    // Ảnh upload từ /admin là đường dẫn nội bộ /media/uploads/... (app/media) — không cần remotePatterns
  },
  experimental: {
    // Ảnh công trình & file Profile PDF được upload qua Server Actions
    serverActions: { bodySizeLimit: "25mb" },
  },
};

export default nextConfig;
