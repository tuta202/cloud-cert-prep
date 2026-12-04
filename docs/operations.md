# Vận hành: cài đặt, deploy, dữ liệu, kiểm thử, bẫy đã biết

## 1. Biến môi trường

| Biến | Dùng ở | Ghi chú |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | trình duyệt + server + script | URL dự án Supabase (local: `http://127.0.0.1:54321`) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | trình duyệt + server | Khoá công khai (`sb_publishable_…` hoặc anon). An toàn khi lộ: mọi quyền do RLS/RPC giữ. |
| `SUPABASE_SERVICE_ROLE_KEY` | **chỉ server** (action tạo tài khoản) + script import/test | **Bí mật**, bỏ qua mọi RLS. Vercel: **không** đặt tiền tố `NEXT_PUBLIC_`. Không commit, không dán vào chat. |

`.env.local` bị git ignore; mẫu ở `.env.example`. `next.config.ts` đọc `NEXT_PUBLIC_SUPABASE_URL` để cho phép tối ưu ảnh logo từ đúng host.

## 2. Chạy ở máy cá nhân

Cần Docker.

```bash
npx supabase start -x studio,imgproxy,edge-runtime,logflare,vector,mailpit,realtime,storage-api,postgres-meta,supavisor
npx supabase status -o env        # chép API_URL, PUBLISHABLE/ANON key, SERVICE_ROLE key vào .env.local
npm run import:questions -- ../data   # nạp đề (xem mục 4)
npm run dev                        # http://localhost:3000
```

- Migration trong `supabase/migrations/` tự áp khi `supabase start`. Cấu hình ở `supabase/config.jsonc`; **sửa file này cần khởi động lại stack** (`npx supabase stop` rồi `start`).
  `supabase stop` giữ nguyên dữ liệu (có backup), **không** dùng `--no-backup` nếu không muốn mất.
- Local **không có Storage service** (đã loại khi `start`) nên ảnh logo trỏ về bucket cloud; `next.config.ts` cho phép `**.supabase.co` khi không ở production.
- Đăng ký công khai đã tắt cả local. Tạo tài khoản đầu tiên bằng Admin API (khoá service local) rồi đặt admin, xem mục 5.

## 3. Deploy: Vercel + Supabase cloud

**Thứ tự an toàn khi có thay đổi DB:**

1. Migration **cộng thêm** (bảng/cột/hàm mới, code cũ vẫn chạy) → áp lên cloud **trước**, rồi push code.
2. Migration **xoá/đổi chữ ký** (thứ code cũ còn dùng) → push code mới và đợi Vercel chạy xong, **rồi** mới áp migration. (Bài học từ `20261128000500_cleanup_unused.sql`: hàm `save_answer` đổi chữ ký.)
3. Sau khi áp migration đụng RLS/quyền/hàm: chạy `npm run check:security` ở local và so khớp băm cấu hình cloud↔local (xem [security.md](security.md) 4.2).

**Áp migration lên cloud:** dán nội dung file vào Supabase → SQL Editor (hoặc `supabase link` + `supabase db push`). Dán theo đúng thứ tự tên file; kiểm tra "Success". Trình soạn thảo của Supabase
có thể chặn câu lệnh "destructive" nhầm, hãy đọc kỹ rồi xác nhận.

**Cài đặt Supabase cloud:**
- Authentication → Sign In / Providers: Email bật; **tắt "Allow new users to sign up"**; mật khẩu tối thiểu 8.
- Authentication → URL Configuration: Site URL là domain Vercel, thêm `https://<domain>/auth/callback` vào redirect URLs.
- Storage: bucket công khai `exam-logos` (tạo bởi migration `…exam_logos.sql`).

**Vercel:** 3 biến ở mục 1 (Production). Mỗi lần push `main`, Vercel tự build. Đổi biến môi trường cần **redeploy** mới có hiệu lực.

**Push code:** `git push origin main` (xác thực bằng token GitHub của chủ dự án). Trạng thái build xem ở trang commit trên GitHub hoặc Vercel.

## 4. Nạp / cập nhật đề

File JSON nguồn nằm ngoài git (`data/` bị loại `*.json`). Quy trình chi tiết ở [data-model.md](data-model.md) mục 5.

```bash
npm run import:questions -- ../data --dry-run   # xem trước: số câu dùng được, số câu lỗi cho từng exam
npm run import:questions -- ../data             # ghi thật (cần SUPABASE_SERVICE_ROLE_KEY của ĐÚNG môi trường)
```

- Nạp lên cloud: đổi `NEXT_PUBLIC_SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` sang của cloud **chỉ trong shell của bạn**, chạy, rồi đổi lại. Không gửi khoá cho ai (kể cả công cụ AI).
- Sau import, danh mục exam được cache tới ~10 phút; cần ngay thì gọi `revalidateTag("exams")`.
- Thêm exam mới: khai báo tên file → mã/tiêu đề/hãng trong `scripts/lib/catalog.ts`, logo trong `scripts/lib/logos.ts`, thêm hãng mới vào `src/lib/providers.ts`.
- Cập nhật logo trong DB: `npx tsx scripts/logo-sql.ts <url-dự-án>` in `UPDATE` để dán vào SQL editor; tải ảnh lên bucket `exam-logos` (tên tệp mới nếu thay ảnh).

**Xử lý câu hỏi bị báo lỗi:** người học bấm **Report** trên câu hỏi; admin thấy badge ở mục **Reports** trong menu.
1. `/admin/reports` → mở một câu: xem câu hỏi, đáp án đúng, giải thích, các report (loại lỗi, ghi chú, đáp án người đó đã chọn).
2. Bấm **Edit question**: sửa đề, lựa chọn (thêm / xoá / đổi thứ tự, đáp án đúng đi theo lựa chọn), đáp án đúng, giải thích; có xem trước Markdown. Câu nhóm (HOTSPOT / DRAG DROP) sửa ở dạng dòng chữ `group1:Câu | Yes, No` và `group1:No`. Luật kiểm tra giống hệt import (`src/lib/question-validation.ts`), nên câu lưu xong luôn hiển thị được cho người học.
3. Quay lại trang report → **Mark as resolved** (hoặc **Dismiss** nếu báo sai). Report cũ của câu đã sửa hiện nhãn "Question edited since". Admin cũng thấy link "Edit this question" ngay trong màn làm bài.
4. **Báo kết quả cho người báo:** ô **Note to the reporters** (tuỳ chọn) khi đóng report. Người báo thấy trạng thái và ghi chú ở mục **My reports** trong menu (có badge số phản hồi chưa đọc, và nhãn "New" lúc mở trang); không gửi email. Ghi chú hiện cho mọi người đang có report mở trên câu đó, **đừng ghi đáp án vào ghi chú** vì họ có thể gặp lại câu này trong bài thi bấm giờ.
- **Hàng đợi câu bị ẩn (`needs_review`):** tab **Needs review (n)** trong `/admin/reports` (`/admin/review`): mỗi trang 25 câu, lọc theo exam, mỗi dòng nêu lý do bằng đúng chữ của import ("only 1 option(s)", "no correct answer", ...). **Edit question** mở form sửa; lưu hợp lệ thì quay lại hàng đợi (đúng trang và bộ lọc cũ) và câu hiện lại cho người học. Chỉ liệt kê câu còn nằm trong file (`is_active`): câu đã bị bỏ khỏi file luôn ẩn nên không phải việc cần làm.
- **Câu đã sửa trong app thuộc về DB:** `npm run import:questions` bỏ qua nó (không ghi, không ẩn) và in "kept N edited in the app"; `exams.question_count` được tính lại từ DB. File JSON gốc **không** tự cập nhật. Muốn cho file ghi đè lại một câu: `update public.questions set edited_at = null where id = '…'` rồi import.
- **Hoàn tác:** `/admin/questions/[id]` → **History (n)**: mỗi lần sửa hiện trước / sau; **Restore the version before this edit** đưa câu về như trước lần sửa đó (và bỏ các lần sửa sau nó). Khôi phục cũng là một lần sửa mới nên có thể hoàn tác tiếp; lịch sử chia trang (20 lần mỗi trang) nên xem và khôi phục được cả các lần sửa cũ. Bản cũ không hợp lệ thì không khôi phục được, dùng Edit question.
- Câu đang bị ẩn vì lỗi nguồn (`needs_review`, xem mục 7) sửa được bằng chính form này: lưu hợp lệ thì hiện lại và số câu của exam tăng theo.
- Migration `20261203000100_question_reports.sql`, `20261203000200_question_editing.sql`, `20261203000300_question_revision_history.sql` và `20261204000100_report_followup.sql`, `20261204000200_shell_state.sql` `20261205000100_study_goals.sql` và `20261206000100_notes_by_exam.sql` chỉ **thêm** bảng/cột/hàm nên áp lên cloud **trước** khi push code. Sau khi code mới chạy, `scripts/import-questions.ts` mới (bỏ qua câu đã sửa) phải là bản dùng để import, vì bản cũ sẽ ghi đè câu đã sửa.

## 5. Tài khoản và quyền

- **Tạo tài khoản:** đăng nhập admin → Users → **Add user**: nhập email, nhập hoặc bấm **Generate** để sinh mật khẩu tạm (14 ký tự, bỏ ký tự dễ nhầm), **Copy** rồi gửi cho người dùng. Người đó **phải tự đổi mật khẩu** ở lần đăng nhập đầu (trang Account). Sau khi tạo, trang chuyển sang bước tick exam.
  Nếu chưa cấu hình `SUPABASE_SERVICE_ROLE_KEY` ở Vercel thì form báo thiếu khoá. Cách thay thế: Supabase → Authentication → Users → Add user (tick Auto Confirm).
- **Cấp quyền:** `/admin/users/[id]` → tick exam (có nút chọn cả hãng) → Save access; có hiệu lực ngay.
- **Gõ nhầm email:** `/admin/users/[id]` → mục Email → Change email (giữ nguyên dữ liệu; người đó bị đăng xuất).
- **Quên mật khẩu:** `/admin/users/[id]` → mục Password → Set new password (người đó bị đăng xuất mọi nơi và phải đổi lại khi đăng nhập). Người dùng tự đổi mật khẩu ở `/account` (bấm vào chữ cái đầu ở góc phải).
- **Xoá tài khoản:** `/admin/users/[id]` → Delete account → gõ lại email → xác nhận. **Không hoàn tác được**; xoá luôn bài làm, ghi chú, đánh dấu, tiến độ, quyền exam của người đó.
- **Nhật ký:** `/admin/users` → "Recent admin activity" (15 thao tác gần nhất).
- **Admin không bị sửa/xoá từ giao diện.** Tạo admin đầu tiên / thêm admin: tạo tài khoản rồi chạy trong SQL editor (local: `docker exec -i supabase_db_cloud-cert-prep psql -U postgres`):
  ```sql
  insert into public.admins (user_id) select id from auth.users where email = 'admin@example.com';
  ```
- **Tạo tài khoản đầu tiên ở local (không có đăng ký):**
  ```bash
  node --env-file=.env.local -e 'require("@supabase/supabase-js").createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY).auth.admin.createUser({email:"you@example.com",password:"mat-khau-dai",email_confirm:true}).then(r=>console.log(r.error??"ok"))'
  ```
- **Admin quên mật khẩu:** không có đường qua giao diện (cố ý). Đặt lại trong Supabase → Authentication → Users → chọn người dùng → Send password recovery / đổi mật khẩu.

- **Mục tiêu học:** mỗi người tự đặt trên `/dashboard` → **Study goals** (exam, ngày thi tuỳ chọn, số câu mỗi ngày; tối đa 5 mục tiêu), admin không phải làm gì. Một người chưa được cấp exam nào thì không thấy khối này. Xoá một mục tiêu không xoá câu trả lời nên đặt lại là chuỗi trở lại. Nếu số "hôm nay" lệch so với ngày của người dùng: mục tiêu giữ múi giờ trình duyệt lúc lưu, hãy mở **Edit** → **Save goal** để cập nhật. Chi tiết cách tính: [data-model.md](data-model.md) mục 7.

## 6. Kiểm thử

```bash
npm test                # Vitest: validate import, câu hỏi nhóm, validate form đăng nhập, danh mục báo lỗi, mục tiêu học, ghi chú theo exam (86 test)
npm run lint && npx tsc --noEmit
npm run build           # bắt lỗi server-only, cache component…
npm run check:ui-sync   # so bộ UI dùng chung với repo devnotes (../devnotes); bỏ qua nếu không có thư mục đó
npm run check:security  # tấn công thử API local như người ngoài (216 phép thử); cần `supabase start` **và đã áp mọi migration** trong `supabase/migrations/` (nếu thiếu, script dừng sớm với lỗi kiểu `relation ... does not exist`)
```

`check:security` tạo tài khoản tạm bằng Admin API (khoá service local), xoá sau khi chạy, và từ chối chạy nếu URL không phải localhost. Nếu bị ngắt giữa chừng có thể để lại tài khoản `*@example.test`;
xoá bằng `delete from auth.users where email like '%@example.test'` ở DB local (cẩn thận nếu bạn tự có tài khoản thử trùng đuôi này).

## 6b. Sao lưu dữ liệu

Dữ liệu chỉ nằm trong database (câu hỏi đã sửa tay trong app, tài khoản, bài làm, ghi chú, mục tiêu, report) nên cần một bản sao riêng. Gói free của Supabase không bảo đảm backup.

```bash
npm run backup                     # ghi vào backups/cloud-cert-prep-<ngày-giờ>/ (đã nằm trong .gitignore)
npm run backup -- --out <thư mục>  # ghi chỗ khác
```

- Cần `NEXT_PUBLIC_SUPABASE_URL` và `SUPABASE_SERVICE_ROLE_KEY` trong `.env.local`; trỏ vào project nào thì sao lưu project đó (local hay cloud). Chỉ chạy trên máy của bạn.
- Mỗi bảng một file `<bảng>.jsonl.gz` (mỗi dòng một bản ghi JSON), thêm `auth-users.jsonl.gz` (id, email, ngày, metadata) và `manifest.json` (số dòng từng bảng, `complete: true/false`). Script thoát với mã 1 và nêu tên bảng lỗi nếu có phần nào không đọc được hoặc thiếu dòng (ví dụ migration chưa áp nên bảng chưa tồn tại).
- **Bản sao chứa thông tin riêng tư** (email, bài làm, ghi chú, đáp án đúng của mọi câu): giữ riêng tư, đừng đẩy lên git hay chia sẻ.
- **Không có trong bản sao:** mật khẩu (API không bao giờ trả ra) và các đối tượng DB (bảng, hàm, policy: đã nằm trong `supabase/migrations/`). Đây là bản sao **nội dung**. Muốn khôi phục toàn bộ database kể cả mật khẩu, dùng `pg_dump` với chuỗi kết nối ở Supabase → Project Settings → Database, hoặc backup của chính Supabase (gói trả phí).
- File JSON đề gốc (`data/`) không nằm trong git và không nằm trong bản sao này (bảng `questions` thì có, kể cả câu đã sửa tay): giữ riêng file nguồn.
- Chạy định kỳ: ví dụ mỗi tuần một lần bằng cron, `0 9 * * 1 cd /đường/dẫn/cloud-cert-prep && npm run backup`; script không tự xoá bản cũ, bạn tự dọn các thư mục cũ trong `backups/`.
- Chưa có script khôi phục tự động: bản sao đọc được bằng `zcat bảng.jsonl.gz`, và import lại bằng `insert` / `upsert` khi cần.

## 7. Vấn đề đã biết

**Câu hỏi bị ẩn (772 / 29.925, lý do ở dữ liệu nguồn):** 587 câu rỗng (không có nội dung hoặc đáp án); 58 câu SIMULATION chỉ có chữ (cần thao tác trên giao diện mô phỏng nên không làm được dạng trắc nghiệm);
122 câu có đáp án nhưng không có lựa chọn; 3 câu có đáp án nằm ngoài các lựa chọn; 2 câu nhóm có đáp án không khớp. Danh sách chi tiết xuất bằng `--dry-run`.

**Khác:**
- Một số giải thích có ký tự thừa `\ \` (định dạng của dữ liệu nguồn). Có thể làm sạch khi import.
- Ảnh trong câu hỏi dùng URL ngoài; có 14 câu có ảnh (SAA-C03 và GCP-PCA); ảnh của GCP-PCA #125 hiện lỗi 404/400.
- 5 exam Microsoft dùng logo chung vì chưa xác định được cấp độ chứng chỉ.
- Cỡ chữ, giao diện Sáng/Tối, đáp án đã gạch lưu ở `localStorage` (theo từng trình duyệt/thiết bị, không theo tài khoản).
- Cloud đang `mailer_autoconfirm = true` (email không cần xác nhận).

## 8. Bẫy khi sửa code

- **Next.js 16 khác bản cũ:** đọc `node_modules/next/dist/docs/` trước (xem `AGENTS.md`). Middleware nay là `proxy.ts`; có Cache Components, nên dữ liệu động phải nằm trong `<Suspense>` sau `await connection()`.
- **Server Component không được import module có hook** (vd. `useSyncExternalStore`): vì vậy `theme-init.ts` (script thuần) tách khỏi `theme.ts` (hook).
- **`cn()` không gộp class Tailwind xung đột** (khác `tailwind-merge`): đừng truyền `absolute` vào component đã có `relative`; bọc thêm một `<div>` hoặc dùng prop kích cỡ có sẵn. Class tuỳ ý (arbitrary) phải viết nguyên văn, không nối chuỗi động.
- **Token dark mode khai báo hai lần** trong `globals.css` (media query + `[data-theme="dark"]`): giữ hai khối giống hệt nhau.
- **`typography` margin:** muốn bỏ margin đoạn văn trong Markdown dùng `[&_p]:my-0`; `Badge` tự đặt `display` nên muốn ẩn phải bọc trong thẻ khác.
- **Câu hỏi nhóm** dùng chung cột với câu thường (`group1:… | a, b`); mọi chỗ hiển thị câu hỏi phải gọi `parseGroups` (UI làm bài, xem câu qua ghi chú, kết quả).
- **Đổi `next.config.ts`** (header, ảnh): `next dev` tự khởi động lại; **đổi `supabase/config.jsonc`** thì phải khởi động lại stack Supabase local.
- **Đừng để client đọc `correct_answers`/`explanation`:** không `select("*")` trên `questions`; dùng `QUESTION_COLUMNS`.
- **Luật kiểm tra câu hỏi chỉ có một nơi:** `src/lib/question-validation.ts` (`prepareQuestion`). Import và form sửa đều gọi nó; đừng viết lại luật ở chỗ khác. `admin_update_question` chỉ kiểm tra thêm cấu trúc cơ bản ở DB.
- **Bộ UI dùng chung với devnotes là bản sao chép tay.** Danh sách file nằm ở `scripts/check-ui-sync.mjs` (`components/ui/*` dùng chung, `lib/cn|paging|theme|theme-init`, token CSS trong `globals.css`). Sửa một file trong danh sách thì sửa cả bên kia rồi chạy `npm run check:ui-sync` ở cả hai repo; `tint.ts`, `zoom-image.tsx`, `sign-in-form.tsx`, `theme-menu.tsx` khác nhau có chủ đích nên không nằm trong danh sách.
- **PWA:** `proxy.ts` phải loại `manifest.webmanifest` và `sw.js` khỏi matcher: trình duyệt tải hai file này không kèm cookie, nếu qua proxy sẽ bị chuyển về trang đăng nhập và app không cài được (`tests/pwa.test.ts` canh điều này). Service worker (`public/sw.js`) **cố ý không lưu trang** (trang chứa đáp án và ghi chú của từng người, máy dùng chung sẽ lộ sau khi đăng xuất); chỉ lưu `/_next/static/` và hiện trang "offline" khi mất mạng. Đổi `VERSION` trong `sw.js` để làm mới cache. Service worker chỉ đăng ký ở production, nên muốn thử phải `npm run build && npm start`.
- **Chế độ tập trung** là thuộc tính `data-focus` trên `<html>` (`lib/use-focus-mode.ts`), chỉ `exam-runner` bật/tắt và luôn tắt khi rời trang. Phần tử nào của khung trang cần ẩn thì gắn `data-focus-hide` (đã có ở thanh bên và thanh trên); thanh thao tác cố định dưới đáy dùng `data-focus-bar` để bỏ khoảng chừa cho thanh bên.
- **Mọi RPC mới** phải: `revoke execute … from public, anon`, tự kiểm tra quyền, đặt `search_path`; bảng mới phải bật RLS. Rồi thêm phép thử vào `scripts/security-check.mjs`.

## 9. Gợi ý việc tiếp theo

1. Bật MFA (TOTP) cho tài khoản admin; cân nhắc CAPTCHA/giới hạn tốc độ nếu mở đăng ký lại.
2. "Quên mật khẩu" tự phục vụ qua email (cần SMTP riêng, gói Free của Supabase giới hạn vài email mỗi giờ).
3. Lưu cỡ chữ và giao diện theo tài khoản (bảng `user_settings` + migration), vẫn dùng `localStorage` để áp dụng tức thì không nháy.
4. Đo LCP/FCP thật (Speed Insights) và kiểm tra vùng Supabase so với Vercel.
5. Làm sạch ký tự `\ \` trong giải thích khi import; xử lý ảnh lỗi của GCP-PCA #125.
