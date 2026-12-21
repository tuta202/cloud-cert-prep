# Vận hành: deploy, nạp đề, tài khoản, sao lưu

Dành cho người chạy hệ thống. Cài đặt local và biến môi trường ở [getting-started.md](getting-started.md); kiểm thử và bẫy khi sửa code ở [development.md](development.md).

## 1. Deploy: Vercel + Supabase cloud

**Thứ tự an toàn khi có thay đổi DB:**

1. Migration **cộng thêm** (bảng/cột/hàm mới, code cũ vẫn chạy) → áp lên cloud **trước**, rồi push code.
2. Migration **xoá/đổi chữ ký** (thứ code cũ còn dùng) → push code mới và đợi Vercel chạy xong, **rồi** mới áp migration. (Bài học từ `20261128000500_cleanup_unused.sql`: hàm `save_answer` đổi chữ ký.)
3. Sau khi áp migration đụng RLS/quyền/hàm: chạy `npm run check:security` ở local và so khớp băm cấu hình cloud↔local (xem [security.md](security.md) 4.2).

**Áp migration lên cloud:** dán nội dung file vào Supabase → SQL Editor (hoặc `supabase link` + `supabase db push`). Dán theo đúng thứ tự tên file; kiểm tra "Success". Trình soạn thảo của Supabase
có thể chặn câu lệnh "destructive" nhầm, hãy đọc kỹ rồi xác nhận.

**Cài đặt Supabase cloud:**
- Authentication → Sign In / Providers: Email bật; **tắt "Allow new users to sign up"**; mật khẩu tối thiểu 8.
- Authentication → URL Configuration: Site URL là domain Vercel, thêm `https://<domain>/auth/callback` vào redirect URLs.
- Storage: bucket công khai `exam-logos` (tạo bởi migration `…exam_logos.sql`). Ảnh trong ghi chú câu hỏi nằm ở bucket công khai `question-note-images` (migration `20261221000100_question_note_images.sql`).

**Vercel:** 3 biến ở [getting-started.md](getting-started.md) mục 2 (Production). Mỗi lần push `main`, Vercel tự build. Đổi biến môi trường cần **redeploy** mới có hiệu lực.

**Push code:** `git push origin main` (xác thực bằng token GitHub của chủ dự án). Trạng thái build xem ở trang commit trên GitHub hoặc Vercel.

## 2. Nạp / cập nhật đề

File JSON nguồn nằm ngoài git (`data/` bị loại `*.json`). Quy trình chi tiết ở [data-model.md](data-model.md) mục 5.

```bash
npm run import:questions -- ../data --dry-run   # xem trước: số câu dùng được, số câu lỗi cho từng exam
npm run import:questions -- ../data             # ghi thật (cần SUPABASE_SERVICE_ROLE_KEY của ĐÚNG môi trường)
```

- Nạp lên cloud: đổi `NEXT_PUBLIC_SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` sang của cloud **chỉ trong shell của bạn**, chạy, rồi đổi lại. Không gửi khoá cho ai (kể cả công cụ AI).
- Sau import, danh mục exam được cache tới ~10 phút; cần ngay thì gọi `revalidateTag("exams")`.
- Thêm exam mới: khai báo tên file → mã/tiêu đề/hãng trong `scripts/lib/catalog.ts`, logo trong `scripts/lib/logos.ts`, thêm hãng mới vào `src/lib/providers.ts`.
- Cập nhật logo trong DB: `npx tsx scripts/logo-sql.ts <url-dự-án>` in `UPDATE` để dán vào SQL editor; tải ảnh lên bucket `exam-logos` (tên tệp mới nếu thay ảnh).

### Câu hỏi bị báo lỗi và câu bị ẩn

Luồng từng bước (người học báo, admin sửa, đóng report, người học nhận phản hồi) kèm ví dụ ở [business-flows.md](business-flows.md) mục 7 và 8. Ở đây chỉ ghi những điều cần cho người vận hành:

- **Chỗ làm việc:** `/admin/reports` (hàng đợi câu bị báo, badge ở menu), tab **Needs review (n)** (`/admin/review`: câu bị ẩn vì lỗi nguồn, 20 câu mỗi trang, lọc theo exam, mỗi dòng nêu lý do bằng đúng chữ của import như "only 1 option(s)", "no correct answer"), `/admin/questions/[id]` (sửa) và `/admin/questions/[id]/history` (lịch sử). Hàng đợi chỉ liệt kê câu còn nằm trong file (`is_active`): câu đã bị bỏ khỏi file luôn ẩn nên không phải việc cần làm.
- **Luật khi sửa:** giống hệt import (`src/lib/question-validation.ts`), nên câu lưu xong luôn hiển thị được. Câu nhóm (HOTSPOT / DRAG DROP) sửa ở dạng dòng chữ `group1:Câu | Yes, No` và `group1:No`. Lưu một câu đang bị ẩn (`needs_review`) hợp lệ thì nó hiện lại và số câu của exam tăng theo.
- **Ghi chú cho người báo (Note to the reporters):** hiện cho mọi người đang có report mở trên câu đó, nên **đừng ghi đáp án vào ghi chú**: họ có thể gặp lại câu này trong bài thi bấm giờ. Không gửi email; người báo thấy ở **My reports**.
- **Câu đã sửa trong app thuộc về DB:** `npm run import:questions` bỏ qua nó (không ghi, không ẩn) và in "kept N edited in the app"; `exams.question_count` được tính lại từ DB; file JSON gốc **không** tự cập nhật. Muốn cho file ghi đè lại một câu: `update public.questions set edited_at = null where id = '…'` rồi import.
- **Hoàn tác:** **Restore the version before this edit** đưa câu về như trước lần sửa đó (và bỏ các lần sửa sau nó). Khôi phục cũng là một lần sửa mới nên hoàn tác tiếp được. Bản cũ không còn hợp lệ thì không khôi phục được: dùng Edit question.
- **Migration của tính năng này** (`20261203000100_question_reports`, `20261203000200_question_editing`, `20261203000300_question_revision_history`, `20261204000100_report_followup`, `20261204000200_shell_state`, `20261205000100_study_goals`, `20261206000100_notes_by_exam`, `20261207000200_one_running_exam`, `20261213000100_practice_wrong_answers`) chỉ **thêm** bảng/cột/hàm nên áp lên cloud **trước** khi push code. Sau khi code mới chạy, phải dùng bản mới của `scripts/import-questions.ts` (bỏ qua câu đã sửa) để import, vì bản cũ sẽ ghi đè câu đã sửa.

## 3. Tài khoản và quyền

Từng bước kèm hệ quả của mỗi thao tác: [business-flows.md](business-flows.md) mục 3. Ở đây là nơi bấm và những điều cần cho người vận hành.

- **Tạo tài khoản:** admin → Users → **Add user**: nhập email, nhập hoặc bấm **Generate** để sinh mật khẩu tạm (14 ký tự, bỏ ký tự dễ nhầm), **Copy** rồi gửi cho người dùng; trang chuyển sang bước tick exam. Cần `SUPABASE_SERVICE_ROLE_KEY` ở Vercel: thiếu thì form báo thiếu khoá. Cách thay thế: Supabase → Authentication → Users → Add user (tick Auto Confirm).
- **Cấp quyền:** `/admin/users/[id]` → tick exam (có nút chọn cả hãng) → Save access; có hiệu lực ngay.
- **Gõ nhầm email / quên mật khẩu / xoá tài khoản:** cũng ở `/admin/users/[id]`, các mục Email (Change email), Password (Set new password) và Delete account (gõ lại email để xác nhận). Xoá **không hoàn tác được**. Người dùng tự đổi mật khẩu ở `/account` (bấm vào chữ cái đầu ở góc phải).
- **Nhật ký:** `/admin/users` → "Recent admin activity" (15 thao tác gần nhất).
- **Admin không bị sửa hay xoá từ giao diện.** Tạo admin đầu tiên, hoặc thêm admin, là một dòng SQL chạy tay: [getting-started.md](getting-started.md) mục 3.
- **Admin quên mật khẩu:** không có đường qua giao diện (cố ý). Đặt lại trong Supabase → Authentication → Users → chọn người dùng → Send password recovery hoặc đổi mật khẩu.
- **Mục tiêu học:** mỗi người tự đặt ở `/dashboard` → **Study goals**, admin không phải làm gì. Nếu số "hôm nay" lệch so với ngày của người dùng: mục tiêu giữ múi giờ trình duyệt lúc lưu, hãy mở **Edit** → **Save goal** để cập nhật. Cách tính: [data-model.md](data-model.md) mục 7.

## 4. Sao lưu dữ liệu

Dữ liệu chỉ nằm trong database (câu hỏi đã sửa tay trong app, tài khoản, bài làm, ghi chú, mục tiêu, report) nên cần một bản sao riêng. Gói free của Supabase không bảo đảm backup.

```bash
npm run backup                     # ghi vào backups/cloud-cert-prep-<ngày-giờ>/ (đã nằm trong .gitignore)
npm run backup -- --out <thư mục>  # ghi chỗ khác
```

- Cần `NEXT_PUBLIC_SUPABASE_URL` và `SUPABASE_SERVICE_ROLE_KEY` trong `.env.local`; trỏ vào project nào thì sao lưu project đó (local hay cloud). Chỉ chạy trên máy của bạn.
- Mỗi bảng một file `<bảng>.jsonl.gz` (mỗi dòng một bản ghi JSON), thêm `auth-users.jsonl.gz` (id, email, ngày, metadata) và `manifest.json` (số dòng từng bảng, `complete: true/false`). Script thoát với mã 1 và nêu tên bảng lỗi nếu có phần nào không đọc được hoặc thiếu dòng (ví dụ migration chưa áp nên bảng chưa tồn tại).
- **Bản sao chứa thông tin riêng tư** (email, bài làm, ghi chú, đáp án đúng của mọi câu): giữ riêng tư, đừng đẩy lên git hay chia sẻ.
- **Không có trong bản sao:** ảnh trong ghi chú (tệp ở Storage; database chỉ giữ địa chỉ), mật khẩu (API không bao giờ trả ra) và các đối tượng DB (bảng, hàm, policy: đã nằm trong `supabase/migrations/`). Đây là bản sao **nội dung**. Muốn khôi phục toàn bộ database kể cả mật khẩu, dùng `pg_dump` với chuỗi kết nối ở Supabase → Project Settings → Database, hoặc backup của chính Supabase (gói trả phí).
- File JSON đề gốc (`data/`) không nằm trong git và không nằm trong bản sao này (bảng `questions` thì có, kể cả câu đã sửa tay): giữ riêng file nguồn.
- Chạy định kỳ: ví dụ mỗi tuần một lần bằng cron, `0 9 * * 1 cd /đường/dẫn/cloud-cert-prep && npm run backup`; script không tự xoá bản cũ, bạn tự dọn các thư mục cũ trong `backups/`.
- Chưa có script khôi phục tự động: bản sao đọc được bằng `zcat bảng.jsonl.gz`, và import lại bằng `insert` / `upsert` khi cần.

## 5. Vấn đề đã biết

**Câu hỏi bị ẩn (772 / 29.925, lý do ở dữ liệu nguồn):** 587 câu rỗng (không có nội dung hoặc đáp án); 58 câu SIMULATION chỉ có chữ (cần thao tác trên giao diện mô phỏng nên không làm được dạng trắc nghiệm);
122 câu có đáp án nhưng không có lựa chọn; 3 câu có đáp án nằm ngoài các lựa chọn; 2 câu nhóm có đáp án không khớp. Danh sách chi tiết xuất bằng `--dry-run`.

**Khác:**
- Một số giải thích có ký tự thừa `\ \` (định dạng của dữ liệu nguồn). Có thể làm sạch khi import.
- Ảnh trong câu hỏi dùng URL ngoài; có 14 câu có ảnh (SAA-C03 và GCP-PCA); ảnh của GCP-PCA #125 hiện lỗi 404/400.
- 5 exam Microsoft dùng logo chung vì chưa xác định được cấp độ chứng chỉ.
- Cỡ chữ, giao diện Sáng/Tối, đáp án đã gạch lưu ở `localStorage` (theo từng trình duyệt/thiết bị, không theo tài khoản).
- Cloud đang `mailer_autoconfirm = true` (email không cần xác nhận).

## 6. Gợi ý việc tiếp theo

1. Bật MFA (TOTP) cho tài khoản admin; cân nhắc CAPTCHA/giới hạn tốc độ nếu mở đăng ký lại.
2. "Quên mật khẩu" tự phục vụ qua email (cần SMTP riêng, gói Free của Supabase giới hạn vài email mỗi giờ).
3. Lưu cỡ chữ và giao diện theo tài khoản (bảng `user_settings` + migration), vẫn dùng `localStorage` để áp dụng tức thì không nháy.
4. Đo LCP/FCP thật (Speed Insights) và kiểm tra vùng Supabase so với Vercel.
5. Làm sạch ký tự `\ \` trong giải thích khi import; xử lý ảnh lỗi của GCP-PCA #125.
