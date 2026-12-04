# CloudCert Prep — tài liệu hệ thống

> Cập nhật lần cuối: 2026-12-03 (sau đợt mục tiêu học, trang All exams, ghi chú theo exam và chỉnh vỏ giao diện). Đây là điểm bắt đầu: đọc trang này trước, rồi vào từng tài liệu chi tiết.

CloudCert Prep là website luyện thi chứng chỉ (AWS, Google Cloud, Microsoft, CompTIA, PMI, Scrum.org, ISTQB, NVIDIA, Claude).
Người học làm đề **luyện tập** (không giới hạn thời gian, xem đáp án và giải thích ngay) hoặc **thi thử có bấm giờ**, ghi chú riêng cho từng
câu và theo dõi tiến độ. Tài khoản do **admin tạo**, và admin quyết định mỗi người được dùng những đề nào.

Giao diện bằng tiếng Anh; tài liệu này bằng tiếng Việt, giữ nguyên thuật ngữ kỹ thuật.

## Bản chất của hệ thống (một đoạn)

Next.js 16 (App Router) chạy trên Vercel, nói chuyện trực tiếp với Supabase (Postgres + Auth + Storage). **Mọi quy tắc quan trọng nằm trong
database**: ai được xem đề nào (RLS), đáp án chỉ lộ qua hàm RPC có kiểm tra, chấm điểm và hạn giờ do server quyết định. Tầng web chỉ là giao
diện: dù ai gọi thẳng API Supabase bằng khoá công khai cũng không vượt được các quy tắc này (đã có bộ test tấn công tự động để chứng minh).

## Những điểm hay đáng nhớ

| # | Điểm hay | Ở đâu |
|---|---|---|
| 1 | **Bảo mật dồn vào DB, không dựa vào UI.** RLS theo từng exam; cột `correct_answers` và `explanation` không ai đọc trực tiếp được, chỉ qua RPC; bộ test `npm run check:security` đóng vai kẻ tấn công thật (hơn 200 phép thử). | [security.md](security.md) |
| 2 | **Cấp quyền theo từng exam, admin quản lý tài khoản.** Không có đăng ký công khai; admin tạo / đặt lại mật khẩu / sửa email / xoá tài khoản (xoá kéo theo toàn bộ dữ liệu), mật khẩu tạm buộc đổi ở lần đăng nhập đầu, mọi thao tác ghi nhật ký; thu hồi quyền có hiệu lực ngay. | [security.md](security.md) |
| 3 | **Ít request, ít truy vấn:** mỗi màn hình dùng 1 RPC gộp (dashboard, trang exam, trạng thái bài làm) thay vì hàng chục truy vấn nhỏ; danh mục exam được cache dùng chung cho mọi người. | [performance.md](performance.md) |
| 4 | **Trang tải rất nhanh:** khung trang dựng sẵn (Partial Prerendering) trả về sau ~35 ms, phần riêng của người dùng stream vào sau; JWT ký ES256 nên kiểm tra cục bộ, không gọi mạng. | [performance.md](performance.md) |
| 5 | **Màn làm bài bền vững:** tải trước cửa sổ câu hỏi quanh câu hiện tại, hàng đợi lưu đáp án có thử lại (retry, backoff), cảnh báo khi rời trang chưa lưu, ghi vị trí có throttle. | [architecture.md](architecture.md) |
| 6 | **Hỗ trợ câu hỏi dạng nhóm** (HOTSPOT / DRAG DROP): mỗi hàng Yes/No hoặc chọn một giá trị, chấm bằng cùng cơ chế so sánh mảng như câu thường. | [data-model.md](data-model.md) |
| 7 | **Import dữ liệu idempotent:** so sánh `content_hash`, chỉ ghi khi đổi, câu bị bỏ khỏi file chỉ bị ẩn chứ không xoá (giữ lịch sử làm bài), câu lỗi tự vào diện `needs_review`. | [data-model.md](data-model.md) |
| 8 | **Logo exam qua bộ tối ưu ảnh:** tổng ảnh trên Dashboard từ ~1,2 MB xuống ~139 KB (WebP, cache 30 ngày). | [performance.md](performance.md) |
| 9 | **Trải nghiệm làm bài:** phím tắt, đánh cờ câu, xem lại trước khi nộp, cỡ chữ A−/A+, phóng to ảnh, gạch đáp án, cảnh báo nhịp độ, giao diện Sáng/Tối/Hệ thống không bị nháy. | [architecture.md](architecture.md) |
| 10 | **Mục tiêu học theo exam và ghi chú gom theo exam.** Mỗi người đặt ngày thi + số câu mỗi ngày cho từng exam (đếm ngược, chuỗi ngày, 7 ngày gần nhất; tính khi đọc, không lưu); `/exams` liệt kê mọi exam, `/notes` gom ghi chú theo exam. | [architecture.md](architecture.md), [data-model.md](data-model.md) |
| 11 | **Vỏ giao diện gọn, tận dụng chiều cao:** breadcrumb nằm trong thanh trên (màn rộng), thanh bên cuộn được khi có nhiều hãng và luôn giữ mục đang xem trong tầm nhìn, dashboard dùng thanh trên làm tiêu đề. | [architecture.md](architecture.md) mục 7b |
| 12 | **Dùng chung bộ UI với dự án devnotes** (cùng token, cùng component) và có script `check:ui-sync` để hai bản không lệch nhau; có `npm run backup` cho dữ liệu. | [operations.md](operations.md), [../../devnotes/docs/](../../devnotes/docs/README.md) |

## Mục lục

- [architecture.md](architecture.md) — kiến trúc, luồng request, chiến lược render, cấu trúc thư mục, thiết kế màn làm bài.
- [data-model.md](data-model.md) — bảng, hàm RPC, mô hình câu hỏi (thường / nhóm), quy trình import.
- [security.md](security.md) — mô hình mối đe doạ, các lớp bảo vệ, cách kiểm chứng, rủi ro còn lại.
- [performance.md](performance.md) — số đo thực tế, các kỹ thuật tối ưu (truy vấn, số request, cache, ảnh), việc còn mở.
- [operations.md](operations.md) — cài đặt, biến môi trường, deploy đúng thứ tự, tạo tài khoản, import, kiểm thử, vấn đề đã biết.

## Số liệu nhanh (thời điểm viết)

- 123 exam, 9 hãng; 29.925 câu hỏi trong DB, trong đó 29.153 câu dùng được (772 câu bị ẩn vì dữ liệu nguồn lỗi, lý do ở [operations.md](operations.md)).
- 24 migration SQL; 93 unit test (Vitest, 2 test chỉ chạy khi có file đề thật trong `data/`) + hơn 200 phép thử bảo mật (`check:security`).
- Bản chạy thật: https://cloud-cert-prep.vercel.app (Vercel, vùng `hkg1`) + 1 dự án Supabase.

## Lưu ý cho người (hoặc AI) sửa code

`AGENTS.md` ở gốc repo nhắc: phiên bản Next.js này có thay đổi lớn so với kiến thức cũ, hãy đọc `node_modules/next/dist/docs/` trước khi viết code
mới. Những bẫy riêng của dự án (cache component, token CSS dark mode, `cn()` không gộp class xung đột…) nằm ở mục "Bẫy khi sửa code" trong
[operations.md](operations.md).
