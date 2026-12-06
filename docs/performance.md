# Hiệu năng

Số đo lấy ngày 2026-11-29 trên bản chạy thật (https://cloud-cert-prep.vercel.app, Vercel `hkg1`) và trên DB local. Mọi con số dưới đây là **đã đo**, trừ khi ghi "ước tính".

## 1. Tóm tắt

| Chỉ số | Kết quả | Ghi chú |
|---|---|---|
| HTML đầu tiên về trình duyệt (TTFB) | ~35 ms | Khung trang prerender, phát từ edge |
| Trang tải đầy đủ (DOMContentLoaded), tải nóng | 0,28 – 0,68 s | Dashboard, trang hãng, trang exam, ghi chú; đo 3 lần mỗi trang |
| JS (gzip) mỗi trang | ~150 KB (dashboard, hãng, exam); ~281 KB (màn làm bài) | Màn làm bài nặng hơn vì bộ Markdown |
| CSS | 16 KB | |
| Font | 79 KB, 4 tệp | |
| Logo trên Dashboard | ~139 KB (trước: ~1,2 MB) | Xem mục 5 |
| Truy vấn DB (local, 30 nghìn câu) | 0,1 – 5 ms | Xem mục 3 |
| REST `/exams` (123 dòng, 48 KB) từ máy phát triển | 160 – 300 ms | Xử lý phía server ~4 ms; phần còn lại là độ trễ mạng |

Không có điểm nghẽn nghiêm trọng. Việc còn mở nằm ở mục 7.

## 2. Giảm số request và số lần gọi DB

Nguyên tắc: **mỗi màn hình tối đa vài lần gọi DB**, mỗi lần trả đủ thứ màn hình cần. Migration `20261128000400_performance.sql` gom "hàng chục truy vấn nhỏ" thành:

| Màn hình | Cách làm | Số lần gọi DB (không cache) |
|---|---|---|
| Dashboard | RPC `get_dashboard()` trả tiến độ theo exam, số ghi chú, số bài thi, hoạt động 14 ngày, các bài đang làm dở | 2 (`get_dashboard` + `get_my_access`) |
| Trang exam | RPC `get_exam_overview(exam)` trả số liệu, các nhóm câu, bài đang mở, lịch sử thi | 2 (`get_exam_overview` + `get_my_access`) |
| Mở màn làm bài | `attempts` (1) + `get_attempt_state` (đáp án + id câu đã đánh dấu/có ghi chú) + một truy vấn nội dung câu hỏi cho cửa sổ quanh câu hiện tại | 3 |
| Chuyển câu | Chỉ nạp thêm khi cửa sổ (trước 1, sau 5 câu) chạm câu chưa có; thường ~1 request cho mỗi ~6 câu | ≤ 1 |
| Ghi vị trí đang làm | Tối đa 1 lần mỗi 8 giây + 1 lần khi ẩn tab; không ghi mỗi lần bấm Next | ≈ 0,1 / giây |
| Ghi chú | Trạng thái bài chỉ gửi **id** câu có ghi chú; nội dung ghi chú chỉ tải cho câu đang xem. (Trước đây: người có hàng trăm ghi chú tải hàng trăm KB mỗi lần mở bài.) | 0 khi mở câu không có ghi chú |
| Lưu đáp án thi thử | Hàng đợi gửi lần lượt; hàng đợi gộp theo câu (chọn lại chỉ giữ lựa chọn mới nhất) | 1 / lần chọn |

Các hàm `get_dashboard`, `get_exam_overview`, `get_attempt_state` là **security invoker**, nên gộp truy vấn mà không phải nới quyền: RLS vẫn quyết định dữ liệu.

## 3. Tối ưu truy vấn (database)

- **Đúng chỉ mục cho đúng truy vấn:** `questions(exam_id, number)` cho việc lấy câu theo exam/khoảng số câu; `attempts(user_id, exam_id, status)` cho "bài đang mở của tôi"; `user_question_progress(user_id, updated_at)` cho hoạt động 14 ngày và lọc "chưa làm";
  `exam_access(exam_id)`. Khoá chính kép `(user_id, question_id)` phục vụ ghi chú, bookmark, tiến độ.
- **`(select auth.uid())` trong mọi policy** (thay vì `auth.uid()` trần): Postgres tính một lần cho cả truy vấn thay vì từng dòng.
- **Chỉ chọn cột cần:** client chỉ lấy `id, number, question_text, options, answer_count` (hằng `QUESTION_COLUMNS`); `explanation` (có thể dài) chỉ tải khi cần qua RPC.
- **`exams.question_count` lưu sẵn** (số câu dùng được) thay vì đếm mỗi lần; `questions.answer_count` là cột sinh tự động.
- **Chọn câu cho bài làm một lần lúc tạo** (`attempts.question_ids`), không truy vấn lại nhiều lần; thứ tự cố định, nên bài mở lại ổn định.
- **Chấm hạn chế quét:** `submit_attempt` chỉ động vào các câu của bài; `settle_expired_attempts` chạy lười khi mở dashboard/trang exam thay vì cần scheduler.
- **Phân trang khi đọc số lượng lớn** (vd. bookmark theo trang 1000 dòng ở trang kết quả).
- Đo trên DB local (bảng `questions` ~50 MB, 1.019 câu/exam lớn nhất, dữ liệu làm bài ít): `get_dashboard` 0,9 – 4 ms, `get_exam_overview` ~5 ms, `get_my_access` 0,7 ms, đọc danh sách exam 0,14 ms,
  đếm câu của exam lớn nhất qua RLS 1,2 ms, lấy 50 câu 0,65 ms. **Lưu ý:** DB chưa có nhiều lịch sử làm bài; nên đo lại `get_dashboard` khi dữ liệu người dùng lớn lên.

## 4. Cache và render

| Lớp | Cái gì | Cấu hình |
|---|---|---|
| CDN / edge | Khung trang prerender (Partial Prerendering) | `cacheComponents`, `partialPrefetching` |
| Data cache dùng chung | `getExams()` — danh mục exam | `"use cache"`, `stale 300s / revalidate 600s / expire 3600s`, tag `exams` (làm mới ngay bằng `revalidateTag("exams")`) |
| Trong một request | `getMyAccess`, `getDashboard` | `React.cache`: layout và trang dùng chung một lần gọi. `get_my_access` trả luôn hai số badge của menu nên layout chỉ cần **một** lần gọi DB (trước đó hai lần nối tiếp) |
| Xác thực | `getClaims()` kiểm tra JWT ES256 bằng JWKS | Cục bộ, không gọi mạng mỗi request |
| Trình duyệt | JS/CSS/font có hash (cache dài); logo (mục 5) | Mặc định của Next + `minimumCacheTTL` |

Danh mục exam là thứ duy nhất cache **dùng chung** giữa mọi người dùng, và chỉ chứa siêu dữ liệu công khai; quyền xem exam của từng người luôn lấy từ `get_my_access` (theo từng người), không bao giờ cache chung.

Stream: phần riêng của người dùng nằm trong `<Suspense>` sau `await connection()`, nên khung và skeleton hiện ngay (TTFB ~35 ms) trong khi dữ liệu được stream vào.

## 5. Logo exam: từ 1,2 MB xuống 139 KB

Vấn đề: 40 tệp PNG 256×256 (~45 KB mỗi huy hiệu) hiển thị ở 80–112 px; Supabase Storage trả `cache-control: private, no-cache` (trình duyệt phải hỏi lại).

Cách sửa (commit `7c68ed9`): `src/components/exam-card.tsx` dùng `next/image` (`quality 70`, `sizes="(min-width: 640px) 112px, 80px"`); `next.config.ts` cho phép tối ưu ảnh từ thư mục
`exam-logos` của bucket và đặt `minimumCacheTTL` 30 ngày.

| | Trước | Sau |
|---|---|---|
| Toàn bộ logo trên Dashboard (tải hết) | ~1,2 MB, 40 tệp PNG | ~139 KB, 38 ảnh WebP + 2 tệp SVG nhỏ |
| Huy hiệu GCP PMLE | 45,7 KB | 5,0 KB (1x) / 10,8 KB (2x) |
| Trung bình mỗi ảnh | ~30 KB | ~3,6 KB |
| Cache | `private, no-cache` | `public, max-age=2592000` |

Lần đầu mỗi ảnh vẫn `x-vercel-cache: MISS` (Vercel chuyển đổi một lần), sau đó nằm ở CDN và trình duyệt. SVG được Next tự bỏ qua bước tối ưu (hành vi mặc định). Ảnh dưới màn hình tải lười (`loading="lazy"` mặc định của `next/image`).
Hạn chế: thay logo **cùng tên tệp** có thể mất tới 30 ngày mới thấy; hãy dùng tên tệp mới.

## 6. Phía client

- **Cửa sổ nạp trước** quanh câu hiện tại (mục 2) thay vì tải cả đề; thi 1.000 câu vẫn chỉ nạp vài câu mỗi lần.
- **Không ghi theo từng thao tác:** vị trí đang làm throttle 8 s; hàng đợi lưu đáp án tự gộp và thử lại, không dựng lại cả bài.
- **Font:** font mono (chỉ đồng hồ) đặt `preload: false` để không tải trên mọi trang.
- **Bộ nhớ:** màn làm bài giữ ~128 MB heap JS khi đo trong trình duyệt; Dashboard ~2.059 phần tử DOM (123 thẻ exam), vẫn thoải mái.

## 7. Chưa đo / việc còn mở

| Mức | Việc | Ghi chú |
|---|---|---|
| Cần đo | LCP, FCP, CLS thật | Cửa sổ trình duyệt tự động chạy nền nên không có số đo vẽ trang. Bật Vercel Speed Insights hoặc chạy Lighthouse trong Chrome. |
| Cần kiểm | **Vùng đặt DB Supabase so với Vercel `hkg1`** | Chưa ghi nhận vùng của dự án Supabase. Cùng khu vực châu Á sẽ tốt nhất; xem Project Settings → General. |
| Cần đo | `get_dashboard` / trang kết quả khi lịch sử làm bài lớn | DB local chỉ có ít dữ liệu làm bài. |
| Thấp | Màn làm bài ~281 KB JS gzip | Phần lớn là bộ Markdown; nạp động các hộp thoại ít dùng là khả thi. |
| Rất thấp | Font 79 KB (4 tệp) | Giao diện chỉ tiếng Anh; có thể cắt bớt subset thừa (chưa kiểm tệp nào tải gì). |
| Rất thấp | Dashboard dựng 123 thẻ cùng lúc | Chưa cần phân trang. |

## 8. Cách đo lại

- Số đo trang: dùng `performance.getEntriesByType("navigation")` / `"resource"` trong trình duyệt; với ảnh lười, ép `loading = "eager"` rồi đo.
- Truy vấn DB: trong `psql` đặt `set local role authenticated; set local request.jwt.claims = '{"sub":"<uid>","role":"authenticated"}';` rồi `\timing on` và gọi hàm.
- Tối ưu ảnh: gọi `/_next/image?url=<URL-gốc>&w=128&q=70` và xem `content-length`, `cache-control`.

## 9. Cập nhật 2026-12-04

Đo trên DB local với 29.100 câu giả lập (đã rollback), tài khoản admin:

| Việc | Trước | Sau |
|---|---|---|
| Đếm câu `needs_review` (số trên tab) | ~30 ms (quét cả bảng, kèm tính tổng theo exam) | ~1,3 ms (`admin_needs_review_count` + partial index) |
| Danh sách `needs_review` một trang | ~30 ms (16 ms khi lọc theo exam) | ~3,6 ms |
| Layout mỗi lần tải cứng | 2 lần gọi DB nối tiếp (quyền, rồi badge) | 1 lần (`get_my_access` trả luôn badge); phía DB ~1,7 ms |

Chưa đo trên cloud: lợi ích thực của việc bớt một lượt gọi phụ thuộc vào khoảng cách Supabase ↔ Vercel.

## 10. Cập nhật 2026-12-02: mục tiêu học

`get_dashboard` giờ trả thêm `goals` và biểu đồ 14 ngày đếm từ `attempt_answers` (xem [data-model.md](data-model.md) mục 7). `attempt_answers` không có cột `user_id`, nên phải đi từ `attempts` của người dùng rồi quét các dòng trả lời của họ: chi phí tăng theo **số câu người đó đã trả lời**, không theo số người dùng.

Đo trên DB local, một người dùng, dữ liệu giả lập (đã rollback), gọi `get_dashboard` ở tài khoản admin (số ở đây là thời gian phía DB; nóng, lần 2 trở đi):

| Câu đã trả lời của người đó | Chưa có mục tiêu | 2 mục tiêu |
|---|---|---|
| 5.000 | ~3,4 ms | ~8 ms |
| 50.000 | ~22 ms | ~71 ms |

- Trước thay đổi, `get_dashboard` đo được 0,9 – 4 ms với ít lịch sử (mục 3); biểu đồ dùng chỉ mục `user_question_progress(user_id, updated_at)`. Biểu đồ mới đắt hơn vì phải quét `attempt_answers` của người đó trong 15 ngày gần nhất.
- Mỗi mục tiêu thêm một lượt quét trên 400 ngày của exam đó (tối đa 5 mục tiêu). 5.000 câu trả lời là mức của người học rất đều; 50.000 là mức cực đoan (50 lượt làm hết 1.000 câu).
- Chưa đo trên cloud. **Nếu dashboard chậm** khi lịch sử lớn: thêm bảng đếm theo ngày `(user_id, exam_id, day, n)` ghi trong `check_answer` / `save_answer` (đánh đổi: đụng vào hai hàm nóng, và phải đồng bộ với số đếm distinct).
- Dashboard không còn dựng lưới exam (123 thẻ và logo với admin, xem mục 5 và 6): phần đó chuyển sang `/exams`, nên các số "Dashboard" ở mục 1, 5 và 6 nay áp dụng cho trang `/exams`; dashboard nhẹ hơn tương ứng. Chưa đo lại.

## 11. Cập nhật 2026-12-03: ghi chú theo exam, thanh bên, header

- **Ghi chú theo exam (`/notes`, `/notes/[code]`) không tải hết ghi chú rồi nhóm ở phía client.** PostgREST không `GROUP BY` được và không sắp theo cột của bảng nối, nên có hai hàm **security invoker** (migration `20261206000100_notes_by_exam.sql`): `my_notes_summary()` trả đúng **một dòng cho mỗi exam có ghi chú** (đếm và nhóm ở DB), và `list_my_notes(exam, limit, offset)` trả **một trang 20 ghi chú** theo thứ tự câu hỏi, kèm tổng bằng `count(*) over ()` (không cần truy vấn đếm riêng). Chi phí của trang cấp 1 tỉ lệ với số exam có ghi chú, của trang cấp 2 với 20 dòng, không phụ thuộc người đó có bao nhiêu trăm ghi chú. `limit` bị kẹp 1..50 ở DB. Chưa đo số liệu riêng cho hai hàm này; chúng đi qua chỉ mục khoá chính `(user_id, question_id)` của `question_notes`.
- **Bỏ ô "Search my notes" khỏi mọi trang:** bớt một thành phần client trên thanh trên và một đường tìm kiếm chạy mỗi lần gõ.
- **Breadcrumb vào thanh trên (màn rộng), dashboard dùng tiêu đề + lời chào ở đó:** mỗi trang bớt một dòng, nên nội dung lên sớm hơn trong khung nhìn đầu. Không đổi số request.
- **Thanh bên:** việc kéo mục đang xem vào tầm nhìn chỉ chạy khi đổi trang và chỉ cuộn bên trong thanh bên.
- **Hai việc đã cố ý làm trong cùng đợt về chi phí:** layout chỉ một lần gọi DB (mục 9) và `get_dashboard` trả cả mục tiêu (mục 10), nên dashboard không dựng lại lưới 123 thẻ exam (lưới đó sang `/exams`).
