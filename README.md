# Anyhome — Website Hồ sơ năng lực & Content Studio

Website giới thiệu năng lực của **Công ty Cổ phần Tư vấn Công nghệ Xây dựng Anyhome** kèm trang quản trị nội dung `/admin`.
Nội dung gốc được trích từ [Company Profile](https://heyzine.com/flip-book/908b044467.html).

## Công nghệ

Next.js 16 (App Router, Server Components, Server Actions, `proxy.ts`) · React 19 · TypeScript · Tailwind CSS v4 ·
shadcn/ui (style `base-nova`, chạy trên Base UI) · Framer Motion · Lucide · react-hook-form + Zod 4 ·
TanStack Table · Tiptap 3 · react-dropzone · yet-another-react-lightbox · Embla Carousel.

## Design System (ui-ux-pro-max)

Giao diện tuân theo skill [`ui-ux-pro-max`](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill)
(cài tại `~/.claude/skills/ui-ux-pro-max`). Nguồn quy chuẩn: [`design-system/anyhome/MASTER.md`](design-system/anyhome/MASTER.md)
— mục **Anyhome Brand Adaptation** ở đầu file ghi đè đề xuất mặc định của skill (màu thương hiệu navy/vàng,
font Be Vietnam Pro vì Cinzel không hỗ trợ tiếng Việt) và quy tắc tối ưu mobile.

## Chạy dự án

```bash
npm install
cp .env.example .env.local   # điền DATABASE_URL (PostgreSQL) + ADMIN_USER / ADMIN_PASSWORD
psql "$DATABASE_URL" -f db/schema.sql -f db/seed.sql   # tạo bảng + dữ liệu mẫu
npm run dev
```

- Website: `http://localhost:3000`
- Quản trị: `http://localhost:3000/admin` → đăng nhập tại `/admin/login`

Khi **chưa** đặt `ADMIN_USER`/`ADMIN_PASSWORD`: `/admin` mở tự do ở môi trường dev, và **bị khoá hoàn toàn** ở production.

Phiên đăng nhập là cookie httpOnly ký HMAC (`lib/auth.ts`), hết hạn sau 12 giờ hoặc 30 ngày nếu chọn "Ghi nhớ".
Khoá ký lấy từ `AUTH_SECRET` (tuỳ chọn); đổi `ADMIN_PASSWORD` sẽ đăng xuất mọi phiên cũ. Sai mật khẩu 5 lần/15 phút sẽ bị chặn tạm.

## Cấu trúc chính

```
app/
  page.tsx                 Trang chủ (Hero → Về Anyhome → Năng lực → Dự án → Đối tác → Tin tức → Liên hệ)
  tin-tuc/[slug]/          Trang bài viết
  api/profile/             Tải Profile PDF + đếm lượt tải
  media/[bucket]/[...path]/ Phục vụ ảnh đã upload (MEDIA_DIR/uploads)
  admin/                   Layout (sidebar + header), Dashboard, projects, posts(/new, /[id]/edit),
                           equipments, leads (+ /export CSV), settings
components/
  sections/                Hero, About, OrgChart, Certificates, Capacity, Projects, Partners, News, Contact
  site/                    Header, Footer, FloatingContact (Gọi/Zalo ghim di động), motion helpers, Logo
  admin/                   DataTable, RichTextEditor (Tiptap), ImageDropzone, PostForm, ProjectForm, …
  ui/before-after-slider.tsx   Thanh trượt so sánh 3D vs Thực tế (chuột, cảm ứng, bàn phím)
  ui/lightbox-gallery.tsx      Xem ảnh high-res (zoom, vuốt)
lib/
  data.ts                  Dữ liệu gốc từ profile (seed)
  db.ts                    Kết nối PostgreSQL (DATABASE_URL, server-only)
  media.ts                 Lưu/đọc tệp upload trên đĩa (MEDIA_DIR)
  store.ts                 Truy vấn database + map dữ liệu
  actions/                 Server Actions (CRUD, upload, settings) — đều kiểm tra quyền admin
  validations/             Schema Zod (post, project, lead, settings)
proxy.ts                   Chuyển /admin về trang đăng nhập khi chưa có phiên hợp lệ
```

## Lưu trữ dữ liệu (PostgreSQL + đĩa máy chủ)

- **Database**: PostgreSQL qua `DATABASE_URL` (gói `postgres`). Schema ở `db/schema.sql` (chạy lại được),
  dữ liệu mẫu ở `db/seed.sql` (sinh từ `lib/data.ts` bằng `npm run db:seed-sql`).
- **Giao diện & cài đặt** (`/admin/settings/<nhóm>`): nội dung website (thông tin chung & SEO, menu, banner,
  Về Anyhome, Năng lực, tiêu đề các khối, đối tác, chứng chỉ, footer) lưu dạng JSONB trong bảng `site_content`.
  Cấu hình form ở `lib/content-schema.ts`, mặc định ở `lib/content.ts` — thêm trường vào đó là form tự hiện.
- **Tệp upload**: `MEDIA_DIR/<bucket>/<key>` (dev mặc định `./.data/media`). Ảnh: bucket `uploads`, phục vụ công khai
  tại `/media/uploads/<key>`. **Profile PDF**: bucket `documents`, chỉ tải qua `/api/profile` (đếm lượt tải).
- `lib/store.ts` là lớp truy vấn + map snake_case ↔ camelCase; Server Actions ghi thẳng bằng `db()` (`lib/db.ts`).
- Trang đọc dữ liệu luôn render theo request (`connection()` trong `db()`), nên `next build` không cần database.
- **Chuyển từ Supabase** (một lần): `SUPABASE_URL=… SUPABASE_SECRET_KEY=… DATABASE_URL=… MEDIA_DIR=… node scripts/migrate-from-supabase.mjs [--dry-run]`
  — chép mọi bảng và tệp, đổi URL Supabase Storage trong dữ liệu thành `/media/...`. Chỉ đọc từ Supabase, chạy lại được.

## Dữ liệu cần thay trước khi go-live

Các mục đánh dấu `// MẪU` trong `lib/data.ts`:

- **Ảnh**: ảnh công trình là ảnh thật trong `MEDIA_DIR/uploads/anyhome/`, phần lớn được ghép vào dự án theo phỏng đoán — kiểm tra lại trong `/admin/projects`.
  4 dự án chưa có ảnh (Bơm Hải Dương, 2 quán café, căn hộ Japandi) đang ẩn; thiết bị chưa có ảnh hiện biểu tượng; ảnh chứng chỉ là SVG giả lập (`public/certificates/`).
- **Ảnh 3D Render vs Thực tế**: dữ liệu mẫu dùng chung 1 ảnh và mô phỏng "bản render" bằng filter — upload cặp ảnh thật trong `/admin/projects`.
- **Số liệu**: tổng m² thi công, quy mô/năm hoàn thành từng dự án, danh mục thiết bị — profile gốc không công bố.
- **Logo đối tác**: đang hiển thị dạng wordmark chữ.
