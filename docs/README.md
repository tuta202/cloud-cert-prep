# CloudCert Prep — tài liệu hệ thống

> Cập nhật lần cuối: 2026-12-13 (luyện lại câu sai: 26 migration, 229 phép thử bảo mật; trước đó: danh sách 20 mục mỗi trang, tiêu đề trang gọn một hàng; trước đó: viết lại trang này cho dễ đọc, thêm [business-flows.md](business-flows.md)). Đây là điểm bắt đầu: đọc trang này trước.

## Hệ thống này là gì

CloudCert Prep là website **luyện thi chứng chỉ** (AWS, Google Cloud, Microsoft, CompTIA, PMI, Scrum.org, ISTQB, NVIDIA, Claude).

- Người học làm đề theo hai kiểu: **luyện tập** (không giới hạn thời gian, kiểm tra là thấy đáp án và giải thích ngay) hoặc **thi thử có bấm giờ** (chỉ thấy đáp án sau khi nộp bài).
- Người học còn ghi chú riêng cho từng câu, đánh dấu câu, theo dõi tiến độ và đặt **mục tiêu học** (ngày thi, số câu mỗi ngày).
- **Không có đăng ký công khai.** Admin tạo tài khoản và quyết định mỗi người được dùng những exam nào.

Giao diện bằng tiếng Anh; tài liệu bằng tiếng Việt, giữ nguyên thuật ngữ kỹ thuật.

## Bức tranh trong một phút

```mermaid
flowchart LR
  U[Người học / Admin<br/>trình duyệt] -->|mở trang| V[Vercel<br/>Next.js: vẽ giao diện]
  V -->|đọc / ghi dữ liệu| S[(Supabase<br/>database + đăng nhập)]
  U -->|màn làm bài gọi thẳng| S
```

Có hai phần:

1. **Website** (Next.js, chạy trên Vercel): chỉ lo giao diện, không có "backend riêng".
2. **Database** (Supabase: Postgres + đăng nhập): giữ dữ liệu **và giữ luôn các quy tắc quan trọng**.

Ý tưởng cốt lõi, đáng nhớ nhất: **quy tắc nằm trong database, không nằm trong giao diện.** Ai được xem đề nào, khi nào lộ đáp án, ai
chấm điểm, hạn giờ bao lâu: tất cả do database quyết định. Nhờ vậy, dù ai gọi thẳng API bằng khoá công khai (bỏ qua hẳn giao diện) cũng
không xem được đáp án hay đề của exam không được cấp. Bộ test tấn công tự động (`npm run check:security`) chứng minh điều đó.

## Bạn muốn làm gì, nên đọc gì

| Bạn là / bạn muốn | Đọc |
|---|---|
| **Mới vào dự án**, muốn hiểu hệ thống làm gì và người dùng đi qua những bước nào | [business-flows.md](business-flows.md): luồng nghiệp vụ kèm ví dụ |
| Muốn chạy thử ở máy, biết các biến môi trường, tạo admin đầu tiên | [getting-started.md](getting-started.md) |
| Muốn biết các thành phần ghép với nhau thế nào, cấu trúc thư mục, màn làm bài, cài như app | [architecture.md](architecture.md) |
| Cần biết bảng nào, hàm nào, cách chấm điểm, cách tính mục tiêu, cách nạp đề | [data-model.md](data-model.md) |
| Quan tâm bảo mật: vì sao đáp án không lộ, mô hình tấn công, rủi ro còn lại | [security.md](security.md) |
| Quan tâm tốc độ: số đo, cache, ảnh, việc còn mở | [performance.md](performance.md) |
| Deploy, nạp đề, tạo tài khoản, xử lý câu bị báo lỗi, sao lưu, các vấn đề đã biết | [operations.md](operations.md) |
| Sửa code: kiểm thử, các bẫy đã gặp, quy ước khi thêm migration; cách đóng góp | [development.md](development.md), [../CONTRIBUTING.md](../CONTRIBUTING.md) |
| Báo một lỗ hổng bảo mật | [../SECURITY.md](../SECURITY.md) |

Nếu chỉ có 15 phút: đọc [business-flows.md](business-flows.md) mục 1 đến 5, rồi mục "Ý tưởng thiết kế" bên dưới.

## Ý tưởng thiết kế đáng nhớ

Mỗi ý có một câu giải thích và nơi đọc chi tiết.

**Bảo mật và quyền**

| Ý tưởng | Nghĩa là gì | Chi tiết |
|---|---|---|
| Quy tắc ở database | Quyền xem đề (RLS) theo từng exam; cột đáp án đúng và giải thích **không ai đọc trực tiếp được**, chỉ lấy qua hàm có kiểm tra. Hơn 200 phép thử tấn công tự động | [security.md](security.md) |
| Cấp quyền theo từng exam | Admin tạo, đặt lại mật khẩu, sửa email, xoá tài khoản (xoá kéo theo mọi dữ liệu của người đó). Mật khẩu tạm buộc đổi ở lần đăng nhập đầu. Thu hồi quyền có hiệu lực ngay. Mọi thao tác được ghi nhật ký | [security.md](security.md), [business-flows.md](business-flows.md) mục 3 |

**Tốc độ**

| Ý tưởng | Nghĩa là gì | Chi tiết |
|---|---|---|
| Ít request | Mỗi màn hình gọi **một** hàm gộp (dashboard, trang exam, trạng thái bài làm) thay vì hàng chục truy vấn nhỏ; danh mục exam dùng chung một bản cache | [performance.md](performance.md) |
| Khung trang trả về ngay | Khung trang dựng sẵn (Partial Prerendering) gửi về sau khoảng 35 ms, phần riêng của người dùng đến sau; token đăng nhập kiểm tra tại chỗ, không gọi mạng | [performance.md](performance.md) |
| Ảnh logo gọn | Logo qua bộ tối ưu ảnh: tổng ảnh trên Dashboard từ khoảng 1,2 MB xuống khoảng 139 KB | [performance.md](performance.md) |

**Trải nghiệm học**

| Ý tưởng | Nghĩa là gì | Chi tiết |
|---|---|---|
| Màn làm bài không mất đáp án | Tải trước vài câu quanh câu hiện tại; đáp án xếp hàng chờ gửi và tự thử lại khi mất mạng; cảnh báo khi rời trang chưa lưu | [architecture.md](architecture.md) mục 6 |
| Câu hỏi nhóm | HOTSPOT / DRAG DROP: mỗi hàng chọn Yes/No hoặc một giá trị; vẫn chấm bằng cùng quy tắc "đúng cả tập đáp án" | [business-flows.md](business-flows.md) mục 4.3, [data-model.md](data-model.md) |
| Mục tiêu học | Mỗi người đặt ngày thi và số câu mỗi ngày cho từng exam; đếm ngược, chuỗi ngày, 7 ngày gần nhất. **Tính khi đọc, không lưu** | [business-flows.md](business-flows.md) mục 5, [data-model.md](data-model.md) mục 7 |
| Ghi chú theo exam | Trang `/notes` gom ghi chú theo từng exam; `/exams` liệt kê mọi exam được cấp | [architecture.md](architecture.md) |
| Tiện ích khi làm bài | Phím tắt, đánh cờ câu, xem lại trước khi nộp, đổi cỡ chữ, phóng to ảnh, gạch đáp án, giao diện Sáng/Tối/Hệ thống không bị nháy, cài như một app, chế độ tập trung | [architecture.md](architecture.md) mục 6 và 9 |

**Dữ liệu và vận hành**

| Ý tưởng | Nghĩa là gì | Chi tiết |
|---|---|---|
| Nạp đề không sợ nạp lại | So băm nội dung, chỉ ghi khi đổi; câu bị bỏ khỏi file chỉ bị **ẩn** chứ không xoá (giữ lịch sử làm bài); câu lỗi tự vào hàng đợi chờ admin sửa | [business-flows.md](business-flows.md) mục 8, [data-model.md](data-model.md) mục 5 |
| Admin sửa câu hỏi ngay trong app | Có lịch sử trước/sau và khôi phục; câu đã sửa tay không bị lần nạp đề sau ghi đè | [business-flows.md](business-flows.md) mục 7, [operations.md](operations.md) mục 2 |
| Dùng chung một phần mã với `devnotes` | Dự án anh em (sổ ghi chú cá nhân); vài hook, `lib` và script là bản sao, `npm run check:ui-sync` để không lệch (giao diện mỗi app một kiểu). Có `npm run backup` cho dữ liệu | [development.md](development.md) mục 2, [operations.md](operations.md) mục 4, [../../devnotes/docs/](../../devnotes/docs/README.md) |

## Số liệu nhanh (thời điểm viết)

- 123 exam, 9 hãng. 29.925 câu hỏi trong database, trong đó 29.153 câu **dùng được**; 772 câu bị ẩn vì dữ liệu nguồn lỗi (lý do ở [operations.md](operations.md) mục 5).
- Migration SQL ở `supabase/migrations/` (xếp theo tên tệp); số unit test: chạy `npm test`; hơn 200 phép thử bảo mật (`npm run check:security`).
- Bản chạy thật: https://cloud-cert-prep.vercel.app (Vercel, vùng `hkg1`) + một dự án Supabase.

## Lưu ý cho người (hoặc AI) sửa code

- `AGENTS.md` ở gốc repo nhắc: phiên bản Next.js này có thay đổi lớn so với kiến thức cũ, hãy đọc `node_modules/next/dist/docs/` trước khi viết code mới.
- Những bẫy riêng của dự án (cache component, token màu cho giao diện tối, `cn()` không gộp class xung đột, bộ giao diện dùng chung với devnotes…) nằm ở mục "Bẫy khi sửa code" trong [development.md](development.md).
- Thêm hàm RPC hay bảng mới: bật RLS, tự kiểm tra quyền, rồi thêm phép thử vào `scripts/security-check.mjs` (xem [development.md](development.md) mục 3).
- Có thay đổi database kèm code? Đọc "Thứ tự an toàn khi có thay đổi DB" trong [operations.md](operations.md) mục 1 trước khi push.
