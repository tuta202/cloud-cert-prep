# Mô hình dữ liệu, hàm RPC và quy trình import

Nguồn sự thật là thư mục `supabase/migrations/` (26 file, áp dụng theo thứ tự tên). Trang này mô tả **trạng thái hiện tại** sau tất cả migration.

## 1. Bảng (schema `public`)

```mermaid
erDiagram
  exams ||--o{ questions : "có"
  exams ||--o{ attempts : "được làm"
  exams ||--o{ exam_access : "cấp quyền"
  questions ||--o{ attempt_answers : ""
  attempts ||--o{ attempt_answers : "có"
  auth_users ||--o{ attempts : "sở hữu"
  auth_users ||--o{ exam_access : "được cấp"
  auth_users ||--o| admins : "là admin"
  auth_users ||--o{ question_notes : ""
  auth_users ||--o{ question_bookmarks : ""
  auth_users ||--o{ user_question_progress : ""
  questions ||--o{ question_reports : "bị báo lỗi"
  auth_users ||--o{ question_reports : "gửi"
  exams ||--o{ exam_goals : "có mục tiêu"
  auth_users ||--o{ exam_goals : "đặt"
```

| Bảng | Nội dung chính |
|---|---|
| `exams` | `code` (duy nhất, vd. `SAA-C03`), `provider` (aws, gcp, microsoft, comptia, pmi, scrum, istqb, nvidia, claude), `title`, `question_count` (**số câu dùng được**, không tính câu bị ẩn), `default_duration_min`, `default_question_total`, `pass_percent`, `is_published`, `logo_url`. |
| `questions` | `exam_id`, `source_id` (id trong file JSON), `number` (vị trí 1..n trong đề), `question_text` và `explanation` (Markdown), `options` (jsonb mảng chuỗi), `correct_answers` (text[]), `answer_count` (cột sinh tự động = số đáp án đúng), `content_hash`, `is_active`, `needs_review`, `edited_at` (có giá trị = admin đã **sửa tay trong app**; import không được đụng tới câu này, xem mục 5; cột không cấp SELECT cho client). Duy nhất `(exam_id, source_id)`. |
| `attempts` | Một lần làm bài: `mode` (`practice` / `timed`), `config` (jsonb: `source`, `from`, `to`, `count`, `shuffleQ`, `durationSec`, `showAnswer`), `question_ids` (uuid[], **thứ tự cố định lúc tạo**), `status` (`in_progress` / `submitted` / `expired`), `deadline_at`, `current_index`, `flagged` (uuid[]), `correct_count`, `score_percent`. |
| `attempt_answers` | `(attempt_id, question_id)` → `selected` (text[]), `is_correct`. **Chỉ hàm RPC được ghi.** |
| `user_question_progress` | Câu nào người dùng đã làm, lúc nào (`updated_at`) và lần trả lời gần nhất đúng hay sai (`last_correct`, rỗng = không rõ) — để lọc "chưa làm", "làm sai" và thống kê. `check_answer` ghi khi kiểm tra một câu ("I don't know" là sai); `submit_attempt` ghi cho câu **có trả lời** của bài thi thử. |
| `question_notes` | Ghi chú riêng (`content` tối đa 5000 ký tự). |
| `question_highlights` | Chữ người học tô trong câu hỏi hoặc lời giải thích, kèm ghi chú thuật ngữ tuỳ chọn. Mỗi (người, câu) một dòng, cột `items` là danh sách tối đa 50 mục `{id, r, quote, prefix, suffix, t, n?, note?}` (`r`: `q` câu hỏi, `e` lời giải thích; `note` ≤ 1000 ký tự). Chỉ đọc được dòng của mình, **không ai ghi thẳng vào bảng**: ba hàm `add_question_highlights`, `remove_question_highlights`, `set_question_highlight_note` (security definer) kiểm câu hỏi thuộc exam được cấp, lọc từng mục theo đúng trường đã biết và sửa danh sách trong một câu lệnh nên hai thiết bị cùng thêm không đè nhau. Quá 50 thì bỏ mục không ghi chú cũ nhất trước. **Một highlight không mở khoá đáp án** (`reveal_question` vẫn đòi ghi chú câu hỏi). Neo vị trí bằng đoạn trích + chữ trước/sau (`src/lib/highlights.ts`), nên câu hỏi được admin sửa nhẹ vẫn tìm lại được chỗ tô; đoạn bị xoá thì mục vẫn nằm trong danh sách "This passage is no longer in the text". |
| `question_bookmarks` | Câu đã đánh dấu. |
| `decks`, `deck_cards` | Bộ thẻ ghi nhớ người học **tự import** (Quizlet, Anki, gõ tay): `decks` (`user_id`, `name` ≤ 100, `card_count` 1..2000), `deck_cards` (`front` ≤ 4000, `back` ≤ 8000, theo `position`). Chữ thuần, app không bao giờ hiển thị như Markdown / HTML. Chỉ đọc và xoá được bộ của mình; tạo **chỉ** qua `import_deck`. |
| `admins` | Danh sách admin (chỉ `user_id`). Không ai đọc được qua API. |
| `exam_access` | `(user_id, exam_id)` + `granted_by`: người này được dùng exam này. |
| `admin_audit` | Nhật ký thao tác của admin (append-only): `actor_email`, `action` (`user_created`, `password_reset`, `email_changed`, `user_deleted`, `access_changed`), `target_email`, `details`. **Không có khoá ngoại** để dòng nhật ký còn lại sau khi tài khoản bị xoá. Không ai đọc/ghi trực tiếp được; chỉ qua hàm bên dưới. |
| `question_revisions` | Lịch sử sửa câu hỏi của admin: `question_id` (cascade), `edited_by` / `editor_email`, `edited_at`, `before` và `after` (jsonb: đề, lựa chọn, đáp án, giải thích, `needs_review`). Không ai đọc/ghi trực tiếp được; chỉ `admin_update_question` ghi; `admin_get_question_for_edit` (số lần sửa, người sửa gần nhất) và `admin_list_question_revisions` (50 lần sửa gần nhất, kèm nội dung trước/sau) đọc. |
| `question_reports` | Người học báo lỗi một câu: `question_id`, `reporter_id` (`SET NULL` khi xoá tài khoản, report vẫn còn), `category` (`wrong_answer`, `wrong_explanation`, `wrong_question`, `wrong_option`, `typo`, `image`, `other`), `message` (≤ 1000 ký tự), `status` (`open` / `resolved` / `dismissed`), `admin_note`, `reporter_seen_at` (người báo đã đọc phản hồi chưa; các phản hồi có trước migration `20261204000100` được coi là đã đọc). Ngữ cảnh do server điền từ `attempt_id`: `mode`, `selected` (đáp án người đó đã chọn) và `content_hash` của câu lúc báo (để admin biết câu đã đổi sau đó chưa). Mỗi người chỉ có **một report mở cho mỗi câu** (báo lại = sửa report cũ). Không ai đọc/ghi trực tiếp được; chỉ qua các hàm `report_question`, `admin_*`. |
| `exam_goals` | Mục tiêu học của một người cho một exam: `exam_date` (có thể rỗng), `daily_target` (1..500 câu mỗi ngày), `timezone` (tên IANA: nơi "hôm nay" bắt đầu và kết thúc). Khoá chính `(user_id, exam_id)`, tối đa 5 mục tiêu mỗi người; xoá theo tài khoản và theo exam (`ON DELETE CASCADE`). Người dùng chỉ đọc được dòng của mình (policy SELECT); **ghi chỉ qua** `set_exam_goal` / `delete_exam_goal`. **Chuỗi ngày không được lưu**: `get_dashboard` tính khi đọc (mục 7). |

Chỉ mục: `questions(exam_id, number)`, `attempts(user_id, exam_id, status)`, `exam_access(exam_id)`, `user_question_progress(user_id, updated_at)`, cộng các khoá chính
kép `(user_id, question_id)`. Không có trigger nào trong schema `public`.

**Xoá tài khoản kéo theo dữ liệu:** mọi bảng của người dùng (`attempts` → `attempt_answers`, `question_notes`, `question_highlights`, `question_bookmarks`, `user_question_progress`, `exam_access`, `admins`) tham chiếu `auth.users` với `ON DELETE CASCADE`; riêng `exam_access.granted_by` là `SET NULL` (giữ lại quyền của người được cấp khi admin cấp quyền bị xoá). Vì vậy xoá một người dùng bằng Auth Admin API là đủ.

## 2. Hai cấp "ẩn" của một câu hỏi

| Cờ | Ý nghĩa | Ai đặt |
|---|---|---|
| `needs_review = true` | Dữ liệu nguồn không hợp lệ (xem 5). RLS ẩn câu này khỏi người học. | Script import |
| `is_active = false` | Câu từng có nhưng đã bị bỏ khỏi file nguồn. Không xoá để giữ lịch sử làm bài. | Script import |

`exams.question_count` luôn là số câu **đang dùng được** (`is_active` và không `needs_review`).

## 3. Mô hình câu hỏi

**Câu thường:** `options = ["A. …", "B. …"]`, đáp án là chữ cái (`["A"]`, hoặc nhiều chữ cho câu chọn nhiều). Chữ cái = vị trí trong `options`.

**Câu nhóm (HOTSPOT / DRAG DROP):** mỗi hàng có tập lựa chọn riêng, lưu trong cùng các cột:

```text
options          ["group1:<mệnh đề> | Yes, No", "group2:<mệnh đề> | Yes, No", …]
correct_answers  ["group1:No", "group2:Yes", …]            (mỗi hàng một đáp án)
```

Chấm điểm vẫn là phép so sánh **mảng đã sắp xếp** giống câu thường, nên các hàm `check_answer` / `submit_attempt` không cần biết đó là câu nhóm. Việc phân tích
nằm ở `src/lib/grouped.ts` (dùng chung cho UI và script import). Một câu chỉ coi là nhóm khi **mọi** option đều khớp mẫu `groupN:… | …`.

## 4. Hàm RPC (schema `public`, gọi qua `supabase.rpc`)

Tất cả bị thu hồi quyền với `anon`; chỉ `authenticated` gọi được, và mỗi hàm tự kiểm tra thêm.

| Hàm | Loại | Việc làm |
|---|---|---|
| `get_my_access()` | security definer | `{is_admin, exam_ids, unseen_answers, open_reports}` của người gọi. Hai số cuối là badge ở menu (phản hồi chưa đọc cho report của mình; số câu có report đang mở, chỉ tính cho admin, người khác luôn 0), gộp vào đây để layout chỉ gọi DB một lần. |
| `is_admin()`, `my_exam_ids()` | security definer | Admin → mọi exam đã publish; còn lại → exam trong `exam_access`. Dùng trong RLS. |
| `create_attempt(exam, mode, config)` | security definer | Kiểm tra quyền exam, chọn câu (nguồn: tất cả / chưa làm / lần trước làm sai / đã đánh dấu / có ghi chú; khoảng số câu; số lượng; xáo trộn), đặt hạn giờ cho thi thử. **Thi thử là nguyên tử:** một người không thể có hai bài thi thử đang chạy của cùng một exam, kể cả khi hai yêu cầu tới cùng lúc (bấm đúp, hai tab): việc kiểm "đã có bài đang chạy chưa" nằm trong hàm, sau một khoá theo (người, exam), nên yêu cầu thứ hai đợi, thấy bài đang chạy và bị từ chối (migration `20261207000200_one_running_exam`). |
| `start_practice(exam, config)` | security definer | Tạo phiên luyện tập **và** đóng phiên luyện tập cũ trong cùng một transaction (chọn rỗng thì phiên cũ còn nguyên). |
| `save_answer(attempt, question, selected)` | security definer | Lưu đáp án (không chấm). Từ chối khi bài đã đóng hoặc quá hạn + 5 s. |
| `check_answer(…)` | security definer | Chấm một câu và trả `correct_answers` + `explanation`. Chỉ khi bài cho phép lộ đáp án (xem `private.can_reveal`). |
| `reveal_answer(attempt, question)` | security definer | Trả lại đáp án + giải thích của câu thuộc bài (dùng khi mở lại câu đã kiểm tra). |
| `reveal_question(question)` | security definer | Đáp án của một câu **chỉ khi người gọi có ghi chú trên câu đó và có quyền exam**. |
| `submit_attempt(attempt)` | security definer | Chấm cả bài, tính điểm, ghi tiến độ; bài nộp trễ quá 5 s hạn thành `expired`. |
| `discard_attempt(attempt)` | security definer | Xoá một bài thi thử đang chạy (không chấm, không ghi tiến độ). |
| `settle_expired_attempts()` | security definer | Chấm các bài thi thử đã hết giờ mà chưa ai nộp. Được gọi khi mở dashboard / trang exam, **không cần scheduler**. |
| `get_dashboard()`, `get_exam_overview(exam)`, `get_attempt_state(attempt)` | **security invoker** | Một lần gọi cho cả màn hình; RLS vẫn quyết định người dùng thấy gì. `get_dashboard` còn trả khoá `goals` (mục tiêu học, chuỗi ngày: mục 7). |
| `my_notes_summary()`, `list_my_notes(exam_code, limit, offset)` | **security invoker** | Ghi chú theo exam (`/notes`, `/notes/[code]`). `my_notes_summary` trả mỗi exam có ghi chú của người gọi một dòng (mã, tên, hãng, logo, số ghi chú, lần sửa gần nhất), mới sửa nhất trước. `list_my_notes` trả một trang ghi chú của một exam theo **thứ tự câu hỏi**, kèm `total` (giống nhau ở mọi dòng; trang quá cuối thì không có dòng nào nên không có `total`); `limit` bị kẹp 1..50, `offset` âm thành 0. PostgREST không nhóm được và không sắp theo cột của bảng nối nên phải là hàm. RLS vẫn quyết định: ghi chú của exam đã bị thu hồi quyền không hiện (và hiện lại khi cấp lại). |
| `my_terms_summary()`, `list_my_terms(exam_code, limit, offset)` | **security invoker** | Thuật ngữ (highlight có ghi chú) theo exam, cho tab **Terms** của `/notes/[code]` và số thuật ngữ trên thẻ ở `/notes`. Cùng quy tắc với hai hàm ghi chú: chỉ dòng của người gọi, chỉ exam còn được cấp, `limit` kẹp 1..50. |
| `study_cards(exam, question_ids)` | security definer | Thẻ ghi nhớ của tối đa 50 câu trong một exam được cấp, **kèm đáp án và giải thích**. Chỉ trả câu dùng được của đúng exam đó. |
| `import_deck(name, cards)` | security definer | Tạo một bộ thẻ cùng toàn bộ thẻ trong một giao dịch: 1..2000 thẻ, tối đa 2 MB, mỗi người 50 bộ. |
| `set_exam_goal(exam, date, target, tz)`, `delete_exam_goal(exam)` | security definer | Đặt / sửa / xoá mục tiêu **của chính người gọi**. `set_exam_goal` kiểm tra: exam thuộc `my_exam_ids()`; `target` 1..500; múi giờ có trong `pg_timezone_names`; `exam_date` rỗng hoặc từ hôm nay (theo múi giờ đó) đến +3 năm; tối đa 5 mục tiêu (sửa mục tiêu đã có vẫn được khi đã đủ 5). |
| `admin_list_users()`, `admin_get_user(id)`, `admin_set_user_access(id, exam_ids)` | security definer | Chỉ admin. Đọc `auth.users`; ghi `exam_access`. |
| `admin_log(action, target_id, target_email, details)`, `admin_list_audit(limit)` | security definer | Chỉ admin. Ghi một dòng nhật ký (người thực hiện luôn là người gọi, không phải tham số) / đọc các dòng gần nhất. |
| `admin_revoke_sessions(user)` | security definer | Chỉ admin; xoá `auth.sessions` của người đó (không dùng cho admin khác). Dùng sau khi đặt lại mật khẩu / đổi email. |
| `report_question(question, category, message, attempt)` | security definer | Báo lỗi một câu thuộc exam người gọi được dùng. Nếu có `attempt` thì phải là bài của chính họ và chứa câu đó (đáp án đã chọn và chế độ lấy từ DB, không tin client). Báo `wrong_answer` / `wrong_explanation` bị từ chối khi bài thi bấm giờ còn đang chạy (người đó chưa thấy đáp án để mà đánh giá). Tối đa 30 report mới / người / ngày; báo lại cùng câu thì sửa report đang mở. |
| `my_reported_question_ids()` | security definer | Các câu người gọi đang có report mở (để nút hiện "Reported"). |
| `my_reports(limit)`, `my_unseen_report_count()`, `mark_my_reports_seen()` | security definer | Người học xem phản hồi cho report của chính mình: danh sách (mới nhất trước, tối đa 100; chỉ `admin_note` khi report đã đóng; **không** có đề, đáp án hay giải thích), số phản hồi chưa đọc (badge) và đánh dấu đã đọc. Chỉ đụng dòng của người gọi. |
| `admin_get_question_for_edit(question)`, `admin_update_question(question, text, options, correct, explanation)` | security definer | Chỉ admin. Đọc một câu **kèm đáp án** để sửa; lưu bản sửa: kiểm tra cấu trúc (đề không rỗng ≤ 20000 ký tự, 1..26 lựa chọn không rỗng, câu thường ≥ 2 lựa chọn và đáp án là chữ cái trong phạm vi, câu nhóm đáp án dạng `groupN:…`), cập nhật `content_hash`, đặt `edited_at`, **xoá `needs_review`**, ghi `question_revisions`, tính lại `exams.question_count`. Câu đã bị bỏ khỏi file (`is_active = false`) vẫn ẩn. Bài **đã nộp** giữ điểm cũ; bài đang làm dở chấm theo đáp án mới. |
| `admin_list_question_revisions_page(question, limit, offset)`, `admin_get_question_revision(question, revision)` | security definer | Chỉ admin. Một trang lịch sử sửa (mới nhất trước, `limit` ≤ 50, kèm `total`): `id`, `edited_at`, `editor_email`, `before`, `after`; và một lần sửa theo `id` (khôi phục dùng nó nên không phụ thuộc vị trí trong danh sách). `admin_list_question_revisions` (50 lần gần nhất) không còn được app dùng, để lại cho bản code cũ; xoá ở migration dọn dẹp sau. |
| `admin_needs_review_count()` | security definer | Chỉ admin. Số câu `needs_review` còn trong file (số trên tab "Needs review"). Dùng partial index `questions_needs_review_idx (exam_id, number) where needs_review and is_active`: ~1 ms ở 29.000 câu (trước đó đếm bằng quét cả bảng, ~30 ms). |
| `admin_list_needs_review(exam_code, limit, offset)` | security definer | Chỉ admin. Một trang các câu `needs_review` còn trong file (`is_active`), tuỳ chọn theo exam, kèm tổng số, số câu theo exam, và `options` / `correct_answers` để app nêu lý do. |
| (cũ) `admin_list_question_revisions(question)` | security definer | Chỉ admin. 50 lần sửa gần nhất của một câu (mới nhất trước): `id`, `edited_at`, `editor_email`, `before`, `after`. Trang lịch sử dùng nó; **khôi phục không có hàm ghi riêng**: app gọi `admin_update_question` với nội dung cũ, nên mỗi lần khôi phục cũng là một lần sửa mới và lịch sử chỉ dài thêm. |
| `admin_list_reported_questions(status)`, `admin_get_reported_question(question)`, `admin_resolve_reports(question, status, note)`, `admin_open_report_count()` | security definer | Chỉ admin. Danh sách câu bị báo (gom theo câu), một câu kèm **đáp án đúng, giải thích, `source_id`** và mọi report, đóng các report mở (`resolved` / `dismissed`), số câu có report mở (badge ở menu). |
| `private.can_reveal(attempt)` | schema `private` | Đáp án lộ khi bài đã đóng, hoặc khi `config.showAnswer` (mặc định `true` cho luyện tập). Schema `private` không mở cho API. |

Các hàm security definer đều có `search_path` cố định (`public` hoặc rỗng) để không bị đánh tráo đối tượng.

## 5. Quy trình import dữ liệu đề

File nguồn nằm ngoài git (thư mục `data/`, `.gitignore` loại `*.json`). Mỗi file là mảng `{id, question_number?, question_text, options, correct_answers, explanation}`.

```bash
npm run import:questions -- ../data --dry-run      # một thư mục (mọi *.json) hoặc một file; --dry-run chỉ báo cáo
npm run import:questions -- ../data
```

- **Mã exam, tên, hãng** lấy từ `scripts/lib/catalog.ts`, khoá theo tên file (123 exam). Logo theo `scripts/lib/logos.ts`.
- **Idempotent:** so khớp theo `(exam, source_id)`, chỉ ghi khi `content_hash` đổi hoặc câu đang bị ẩn; ghi theo lô (upsert).
- **Câu bỏ khỏi file → `is_active = false`**, không xoá.
- **Kiểm tra từng câu** (`scripts/lib/questions.ts`): trùng id, thiếu đáp án, câu thường chỉ có < 2 lựa chọn, đáp án nằm ngoài các lựa chọn; câu nhóm thì đáp án phải phủ đủ mọi hàng
  và là một trong các lựa chọn. Câu lỗi vẫn được lưu nhưng `needs_review = true` (người học không thấy).
- **Số câu mặc định của đề thi thử** = min(mặc định, số câu dùng được).
- Script cần `NEXT_PUBLIC_SUPABASE_URL` và `SUPABASE_SERVICE_ROLE_KEY` trong `.env.local`; chỉ chạy trên máy của chủ dự án.

## 6. Logo exam

- Tệp ảnh trong bucket công khai `exam-logos` (giới hạn 256 KB, PNG/SVG/WebP/JPEG); `exams.logo_url` trỏ tới tệp.
- Ảnh trong ghi chú câu hỏi: bucket công khai `question-note-images` (≤ 5 MB, PNG/JPEG/WebP/GIF), tệp nằm trong thư mục `<user id>/<năm>/<tháng>/`; `question_notes.content` chỉ giữ địa chỉ. Gỡ ảnh khỏi ghi chú không xoá tệp; xoá tài khoản thì xoá cả thư mục.
- AWS và Google Cloud: huy hiệu riêng từng chứng chỉ; Microsoft: huy hiệu cấp độ (Fundamentals / Associate / Expert) hoặc huy hiệu chính thức nếu có; hãng khác: logo hãng
  (`vendor-<hãng>.png`). Ánh xạ nằm ở `scripts/lib/logos.ts`.
- `npx tsx scripts/logo-sql.ts <url-dự-án>` in ra các câu `UPDATE` để dán vào SQL editor.
- Hiển thị qua `next/image` (xem [performance.md](performance.md)). Muốn thay logo: **dùng tên tệp mới** (ảnh cũ có thể còn trong cache tới 30 ngày).

## 7. Mục tiêu học: cách tính

Migration `20261205000100_study_goals.sql`; giao diện ở khối "Study goals" trên `/dashboard`.

- **Câu đã làm trong ngày**, tính riêng từng exam: số câu khác nhau (`count(distinct question_id)`) có dòng `attempt_answers` với `selected` không rỗng và `updated_at` rơi vào ngày đó **theo múi giờ của mục tiêu**. Practice (`check_answer`) và thi thử (`save_answer`) đều ghi vào bảng này nên **cả hai đều tính**; "I don't know · show the answer" (`check_answer` với lựa chọn rỗng) không tính, cũng như dòng rỗng do `submit_attempt` thêm cho câu bỏ trống.
- **Ngày đạt** là ngày có số câu ≥ `daily_target`. **Chuỗi hiện tại** là số ngày đạt liên tiếp tính ngược từ hôm nay nếu hôm nay đã đạt, ngược lại từ hôm qua (hôm nay chưa kết thúc nên chưa làm đứt chuỗi). Cách tính trong SQL: đánh `row_number()` giảm dần trên các ngày đạt; các ngày liên tiếp có `ngày + rn` không đổi, nên chuỗi cần tìm là nhóm có giá trị đó bằng `neo + 1`.
- Mọi thứ **tính khi đọc** trên 400 ngày gần nhất, không lưu: không có bảng đếm theo ngày và hai hàm nóng `check_answer` / `save_answer` không bị đụng tới. Hệ quả: **đổi `daily_target` là chấm lại cả quá khứ**; xoá mục tiêu rồi đặt lại thì chuỗi trở lại.
- `days_left` = `exam_date` − hôm nay (theo múi giờ của mục tiêu), âm khi đã qua ngày thi. `remaining` = số câu dùng được chưa làm; `per_day_needed` = `ceil(remaining / max(days_left, 1))`, rỗng khi không có ngày thi hoặc đã qua.
- Múi giờ lấy từ trình duyệt lúc lưu mục tiêu (`Intl.DateTimeFormat().resolvedOptions().timeZone`); đi sang múi giờ khác thì lưu lại mục tiêu để đổi.
- Biểu đồ "Questions practiced" 14 ngày cũng đếm từ `attempt_answers`, theo múi giờ của mục tiêu cũ nhất (UTC nếu chưa có mục tiêu). Trước migration này nó đếm theo `user_question_progress.updated_at`, mà bảng đó chỉ giữ **một dòng cho mỗi câu** với ngày làm gần nhất, nên làm lại một câu hôm nay thì ngày cũ bị trừ đi, và bài thi thử chỉ được tính lúc nộp.
- Giới hạn đã biết: huỷ một bài thi thử đang làm (`discard_attempt`) xoá luôn câu trả lời của nó nên các ngày đó mất số câu; làm lại một câu trong cùng bài ở ngày khác dời dòng đó sang ngày mới (`updated_at` bị ghi đè).
