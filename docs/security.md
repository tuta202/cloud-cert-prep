# Bảo mật

Mục tiêu chính: **người không có quyền không lấy được đề hay đáp án của exam chưa được cấp**, dù họ bỏ qua giao diện và gọi thẳng API Supabase.
Kết luận của lần đánh giá ngày 2026-11-29: chưa tìm ra cách nào làm được điều đó (xem mục 5).

## 1. Nguyên tắc thiết kế

1. **Database là nơi thực thi quy tắc**, không phải UI. Ẩn nút trong giao diện chỉ để dễ dùng; thứ ngăn người tấn công là RLS, quyền cột và kiểm tra trong hàm RPC.
2. **Đáp án không bao giờ nằm trong dữ liệu client đọc được.** Cột `correct_answers` và `explanation` không được cấp quyền SELECT; chỉ hàm RPC (security definer) trả về, sau khi kiểm tra.
3. **Mặc định từ chối.** Bảng nhạy cảm không có policy cho API (`admins`) hoặc chỉ cho đọc dòng của chính mình; hàm RPC bị thu hồi quyền với `anon`.
4. **Đặc quyền cao chỉ ở một chỗ.** Khoá `service_role` chỉ dùng trong một server action đã kiểm tra admin (mục 3).
5. **Có test tự động** chứng minh các quy tắc trên, chạy lại sau mỗi lần sửa migration (mục 4).

## 2. Các lớp bảo vệ

### 2.1 Quyền truy cập theo exam (`exam_access`, `admins`)

- `my_exam_ids()`: admin → mọi exam đã publish; người khác → các exam trong `exam_access`.
- Chính sách RLS trên `questions`: người dùng thấy câu hỏi khi `is_active`, không `needs_review`, exam đã publish **và** `exam_id` nằm trong `my_exam_ids()`.
- `create_attempt`, `check_answer`, `reveal_answer`, `reveal_question` đều kiểm tra lại `my_exam_ids()`. Nhờ vậy **thu hồi quyền có hiệu lực ngay**, kể cả với bài đang làm dở hoặc đã nộp.
- Admin tạo tài khoản và cấp quyền; người dùng mới **không thấy exam nào** cho tới khi được cấp.

### 2.2 RLS và quyền cột

| Đối tượng | Quy tắc |
|---|---|
| `exams` | `anon` và `authenticated` chỉ đọc dòng `is_published` (siêu dữ liệu công khai: tên, mã, số câu, logo). Không ai ghi. |
| `questions` | `authenticated` chỉ SELECT các cột `id, exam_id, number, question_text, options, answer_count, needs_review`, và chỉ dòng thuộc exam được cấp. **Không** có `correct_answers`, `explanation`. |
| `attempts` | Chỉ đọc dòng của mình. UPDATE chỉ cột `current_index`, `flagged` và chỉ khi bài còn `in_progress`. Không đổi được `status`, `deadline_at`, `question_ids`, `exam_id`, `config`. |
| `attempt_answers`, `user_question_progress` | Chỉ đọc phần của mình; **không có quyền ghi** (chỉ RPC ghi). |
| `question_notes`, `question_bookmarks` | Toàn quyền nhưng chỉ trên dòng của mình (`user_id = (select auth.uid())`). |
| `exam_access` | Đọc dòng của mình; không ghi (chỉ `admin_set_user_access`). |
| `admins` | Không policy, không quyền: không ai đọc/ghi được qua API. |
| Storage `exam-logos` | Bucket công khai chỉ để đọc; không có policy ghi hay liệt kê. Giới hạn 256 KB, chỉ ảnh. |
| Storage `question-note-images` | Bucket công khai: ai có đúng địa chỉ (tên tệp ngẫu nhiên) thì xem được ảnh. Chỉ chủ thư mục `<user id>/` được thêm, liệt kê, xoá. Tối đa 5 MB, không nhận SVG. `check:security` thử các quy tắc này. |

### 2.3 Hàm RPC

- Thu hồi quyền `execute` với `public` và `anon`; chỉ `authenticated` gọi được.
- `check_answer` / `reveal_answer` chỉ trả đáp án khi `private.can_reveal(attempt)`: bài đã đóng, hoặc luyện tập. **Thi bấm giờ đang chạy không lộ gì.**
  Thi thử gửi `showAnswer: false` từ server action; một người dùng *có quyền exam* tự gọi API với `showAnswer: true` chỉ làm lộ đáp án chính exam họ đã được cấp (không vượt quyền).
- `reveal_question` chỉ trả đáp án nếu người gọi **có ghi chú trên câu đó và có quyền exam**; ghi chú gắn vào câu của exam khác không mở khoá được gì.
- Bài thi có hạn giờ: `save_answer` từ chối sau `deadline_at + 5 s`; `submit_attempt` đánh dấu `expired` nếu nộp trễ; chấm điểm hoàn toàn ở server.
- Hàm security definer đặt `search_path` cố định; hàm admin kiểm tra `is_admin()` đầu tiên.
- `get_dashboard`, `get_exam_overview`, `get_attempt_state` là security **invoker** nên không thể trả nhiều hơn những gì RLS cho phép.

### 2.4 Xác thực và tài khoản

- Đăng nhập email + mật khẩu (Supabase Auth). Mật khẩu tối thiểu 8 ký tự (cloud và local). Lỗi đăng nhập hiển thị chung chung ("Email or password is incorrect"); lỗi lạ không bao giờ lộ nguyên văn.
- **Không có đăng ký công khai**: `enable_signup = false` (local) và "Allow new users to sign up" tắt trên cloud; API đăng ký trả `signup_disabled`.
- JWT ký **ES256** với JWKS: server kiểm tra chữ ký cục bộ (`getClaims`), không cần tin cookie mà không kiểm.
- Cờ admin do `INSERT INTO public.admins` đặt tay một lần; email admin không nằm trong code hay repo.
- **Mật khẩu tạm buộc đổi:** tài khoản do admin tạo hoặc đặt lại mật khẩu mang `app_metadata.must_change_password = true`; `proxy.ts` chỉ cho vào `/account` tới khi đổi xong. Cờ này nằm trong `app_metadata` (chỉ khoá service ghi được, người dùng tự sửa `user_metadata` không đụng tới). Đây là luồng tiện dụng chứ không phải ranh giới bảo mật.
- **Đổi mật khẩu của chính mình** (`/account`): server kiểm tra mật khẩu hiện tại bằng một client dùng-một-lần (đăng xuất cục bộ ngay, không ảnh hưởng phiên đang dùng), rồi mới đặt mật khẩu mới bằng phiên của người đó; cờ "phải đổi" chỉ được xoá **sau khi** mật khẩu mới đã lưu. Mật khẩu mới phải khác mật khẩu cũ và đạt quy tắc ≥ 8 ký tự.
- `proxy.ts` chuyển người chưa đăng nhập về `/`; mọi trang `/admin/*` còn tự gọi `requireAdmin()` (người không phải admin thấy 404).
- Chuyển hướng sau đăng nhập (`/auth/callback?next=`) chỉ chấp nhận đường dẫn nội bộ bắt đầu bằng `/` và không phải `//`.

### 2.5 Quản lý tài khoản bởi admin (nơi duy nhất dùng `service_role`)

Mọi action nằm ở `src/app/(app)/admin/users/**/actions.ts` và đi qua `src/lib/admin-guard.ts`:

1. `adminCall()` gọi `rpc("is_admin")` bằng phiên của người gọi; không phải admin → từ chối **trước khi** tạo client đặc quyền.
2. `loadManageableUser()` tải tài khoản đích qua `admin_get_user`; **tài khoản admin bị từ chối** (một admin không đổi/xoá được admin khác từ web), và không ai tự xoá mình.
3. Kiểm tra dữ liệu (email, mật khẩu ≥ 8 ký tự), rồi mới dùng Auth Admin API.

| Thao tác | Chi tiết bảo vệ |
|---|---|
| Tạo tài khoản | `email_confirm: true`, gắn cờ phải đổi mật khẩu; ghi nhật ký. |
| Đặt lại mật khẩu | Gắn cờ phải đổi; **thu hồi mọi phiên** của người đó (`admin_revoke_sessions`); ghi nhật ký. Mật khẩu đặt lại không bao giờ hiển thị lại sau khi gửi form. |
| Sửa email | Giữ nguyên dữ liệu và quyền exam; thu hồi mọi phiên; email trùng bị từ chối. |
| Xoá tài khoản | Admin phải gõ lại đúng email (server kiểm tra lại); xoá user → `ON DELETE CASCADE` dọn toàn bộ dữ liệu liên quan; nhật ký giữ lại email để truy vết. |
| Đổi quyền exam | Ghi nhật ký `access_changed` (số exam). |

**Nhật ký (`admin_audit`)**: chỉ thêm, không sửa/xoá qua API; ghi qua hàm `admin_log` (người thực hiện luôn là người gọi, không thể giả mạo), đọc qua `admin_list_audit` (chỉ admin). Không có khoá ngoại nên còn nguyên khi tài khoản bị xoá.

`src/lib/supabase/admin.ts` có `import "server-only"`: nếu lỡ import vào client component thì build lỗi. Khoá `SUPABASE_SERVICE_ROLE_KEY` đặt trong biến môi trường của Vercel **không có** tiền tố `NEXT_PUBLIC_`.
Đã thử một lần giả mạo: người dùng thường gửi lại form của admin → bị từ chối, không tạo tài khoản.

### 2.6 Phía web

- Header: `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` tắt camera/micro/định vị/thanh toán (`next.config.ts`).
- Markdown của câu hỏi và ghi chú render bằng `react-markdown` **không cho HTML thô**, link `javascript:` bị loại → không có đường XSS qua nội dung đề; link ngoài mở `noopener noreferrer`.
- Lỗi trả về trang bằng **mã ngắn** (`?error=empty`) rồi ánh xạ sang câu chữ cố định: không ai nhét được lời lẽ của mình lên biểu ngữ bằng link giả.
- Không có khoá bí mật trong repo hay lịch sử git; `.env*` bị ignore, chỉ `.env.example` được commit. Bundle trình duyệt chỉ chứa khoá công khai (`sb_publishable_…`).

### 2.7 Báo lỗi câu hỏi (`question_reports`)

- Bảng bật RLS, **không grant, không policy**: không ai đọc/ghi qua API (mẫu giống `admin_audit`). Người học chỉ gọi `report_question` và `my_reported_question_ids`; mọi hàm `admin_*` kiểm tra `is_admin()` đầu tiên.
- Một report **không lộ gì**: nó lưu chữ người học gõ và lựa chọn của họ, không bao giờ trả lại đáp án. Chỉ `admin_get_reported_question` (admin) trả `correct_answers` / `explanation`.
- `report_question` kiểm tra câu thuộc `my_exam_ids()` (không báo được câu của exam chưa được cấp) và, nếu có `attempt_id`, bài đó phải là của người gọi và chứa câu đó. Đáp án đã chọn, chế độ và `content_hash` do server lấy, không nhận từ client.
- Chống làm ngập hàng đợi: tối đa 30 report mới mỗi người mỗi ngày; mỗi người một report mở cho mỗi câu (báo lại thì sửa); ghi chú ≤ 1000 ký tự, loại lỗi nằm trong danh sách cố định (check constraint).
- Chặn báo `wrong_answer` / `wrong_explanation` khi thi bấm giờ còn đang chạy. Đây là luật cho gọn nghiệp vụ (người đó chưa thấy đáp án để đánh giá), **không phải ranh giới bảo mật**: report không giúp ai dò ra đáp án.
- **Người báo xem phản hồi** qua `my_reports` / `my_unseen_report_count` / `mark_my_reports_seen`: chỉ trả và chỉ sửa dòng của chính người gọi (`reporter_id = auth.uid()`), không trả đề, đáp án hay giải thích; ghi chú của admin chỉ hiện khi report đã đóng. Ghi chú do admin gõ nên có thể vô tình chứa đáp án: form nhắc không ghi đáp án.
- Người báo hiện trong trang admin bằng email; xoá tài khoản người báo thì `reporter_id` thành null, report vẫn còn.
- Văn bản người học gõ chỉ hiện ở trang admin dưới dạng chữ thường (`whitespace-pre-wrap`), không render Markdown/HTML nên không có đường XSS.

### 2.8 Sửa câu hỏi trên giao diện (admin)

- Chỉ hai hàm: `admin_get_question_for_edit` (đọc kèm đáp án) và `admin_update_question`; cả hai kiểm tra `is_admin()` đầu tiên, `search_path` cố định, không cấp cho `anon`. Server action chạy bằng **phiên của chính admin**, không dùng `service_role`.
- `questions` vẫn không có quyền ghi cho client: người học không PATCH / INSERT được (đã có phép thử). Cột mới `edited_at` không có quyền SELECT cột; bảng `question_revisions` bật RLS, không grant, không policy.
- Kiểm tra hai lớp: server action chạy `prepareQuestion` (cùng luật với import), DB kiểm tra lại cấu trúc (độ dài, số lựa chọn, đáp án nằm trong phạm vi / đúng dạng nhóm). Câu lưu xong luôn hợp lệ nên `needs_review` được xoá.
- Mỗi lần sửa ghi `question_revisions` (trước và sau, người sửa) trong cùng transaction với bản sửa, nên không có bản sửa nào không để lại dấu vết. `admin_list_question_revisions_page`, `admin_get_question_revision` và `admin_list_needs_review` (hàng đợi câu bị ẩn) chỉ admin gọi được.
- **Khôi phục là một lần sửa bình thường với nội dung cũ**: server action đọc bản cũ từ DB (không nhận nội dung từ form), chạy lại `prepareQuestion` rồi gọi `admin_update_question`. Bản cũ không hợp lệ (vd. câu từng bị import đánh `needs_review`) bị từ chối; không có đường ghi nào khác, và lịch sử không bao giờ bị xoá hay sửa.
- Nội dung do admin gõ được render bằng `Markdown` không cho HTML thô, như mọi nội dung đề.

### 2.9 Mục tiêu học (`exam_goals`)

- Bảng bật RLS; người dùng chỉ có quyền **SELECT** và policy chỉ cho đọc dòng của mình (`user_id = (select auth.uid())`). Không có quyền INSERT / UPDATE / DELETE: PostgREST trực tiếp bị từ chối. Admin cũng chỉ đọc được dòng của chính mình qua bảng này.
- Ghi chỉ qua `set_exam_goal` và `delete_exam_goal` (security definer, `search_path` rỗng, thu hồi quyền với `anon`). Người gọi luôn là `auth.uid()` (không có tham số "người dùng"); `set_exam_goal` kiểm tra exam nằm trong `my_exam_ids()`, nên không đặt được mục tiêu cho exam chưa được cấp và **thu hồi quyền có hiệu lực ngay**: mục tiêu của exam đó không còn được trả về trong `get_dashboard`.
- Dữ liệu vào bị giới hạn ở DB: `daily_target` 1..500 (cũng là check constraint), múi giờ phải có trong `pg_timezone_names`, ngày thi rỗng hoặc trong khoảng hôm nay..+3 năm, tối đa 5 mục tiêu mỗi người (chặn việc ghi tràn bảng).
- Mục tiêu không lộ đề hay đáp án: chỉ chứa số, ngày, múi giờ. `get_dashboard` vẫn là security invoker nên RLS của `attempts`, `attempt_answers`, `questions` vẫn quyết định số đếm của người gọi.
- Lỗi trả về trang bằng mã ngắn ánh xạ sang câu chữ cố định (`GOAL_ERRORS` trong `src/lib/goals.ts`), không in nguyên văn lỗi của DB.

### 2.10 Ghi chú theo exam (`my_notes_summary`, `list_my_notes`)

- Cả hai là security **invoker**, nên không mở thêm quyền nào: RLS của `question_notes` (chỉ dòng của mình), `questions` (chỉ exam được cấp) và `exams` vẫn quyết định người gọi thấy gì. Admin cũng chỉ thấy ghi chú của chính mình.
- Điều kiện lọc theo người dùng nằm trong hàm (`user_id = auth.uid()`) chứ không dựa vào tham số; tham số duy nhất là mã exam, nên không có cách nào hỏi ghi chú của người khác.
- Một ghi chú chỉ hiện khi người gọi còn đọc được câu hỏi của nó: thu hồi quyền exam thì ghi chú của exam đó biến mất khỏi danh sách, cấp lại thì hiện lại.
- `limit` bị kẹp 1..50 và `offset` âm thành 0, nên không dùng hàm để kéo dữ liệu hàng loạt hay gây lỗi.
- Nội dung ghi chú và đề hiển thị như chữ thường (`whitespace-pre-wrap`, đề qua `plainText`), không render HTML.

## 3. Mô hình mối đe doạ (rút gọn)

| Kẻ tấn công | Muốn | Bị chặn bởi |
|---|---|---|
| Người chưa đăng nhập | Đọc đề / gọi RPC | `anon` không có quyền bảng `questions` và các RPC; chỉ đọc được `exams` công khai |
| Người tự đăng ký | Xem exam chưa được cấp | Không đăng ký được; nếu có tài khoản mà chưa được cấp thì RLS trả rỗng |
| Tài khoản có exam X | Lấy đề / đáp án exam Y | RLS theo `my_exam_ids()`, kiểm tra trong từng RPC, `question_ids` của bài chỉ chứa câu của X |
| Người có quyền X | Gian lận thi bấm giờ | Không PATCH được `status`, `deadline_at`, `question_ids`, `config`; đáp án ẩn tới khi nộp |
| Mọi người | Tự cấp quyền / thành admin | Không có quyền ghi `exam_access`, `admins`; `admin_*` kiểm tra `is_admin()` |
| Mọi người | Giả token | Chữ ký ES256 phải khớp JWKS |
| Người đã bị thu hồi quyền | Giữ truy cập | Mọi RPC kiểm tra lại quyền tại thời điểm gọi |
| Tài khoản bất kỳ | Đọc report của người khác / lấy đáp án qua báo lỗi | `question_reports` không có grant; `admin_*` kiểm tra `is_admin()`; report không trả đáp án |
| Người học | Tự sửa đề / đáp án | Không có quyền ghi `questions`; `admin_update_question` kiểm tra `is_admin()`; `question_revisions` không đọc/ghi được qua API |
| Tài khoản có exam X | Làm ngập hàng đợi báo lỗi | Giới hạn 30 report mới / ngày, một report mở / câu, ghi chú ≤ 1000 ký tự |

## 4. Cách kiểm chứng

### 2.11 Highlight và thuật ngữ (`question_highlights`, `my_terms_summary`, `list_my_terms`)

- Bảng bật RLS, chỉ có policy đọc dòng của mình; `anon` và `authenticated` bị `revoke all` rồi chỉ cấp `select`. **Không ai ghi thẳng vào bảng**: việc ghi đi qua `add_question_highlights`, `remove_question_highlights`, `set_question_highlight_note` (security definer, `search_path` rỗng, thu quyền của `public` và `anon`). Mỗi hàm lấy người gọi từ `auth.uid()` chứ không từ tham số, và `add` kiểm câu hỏi thuộc exam người gọi được cấp.
- Mỗi mục được dựng lại từ đúng các trường đã biết (nên cột không chứa được thứ gì khác); thiếu hoặc sai kiểu trường, `r` ngoài `q`/`e`, đoạn trích > 1000 ký tự, ghi chú > 1000 ký tự, quá 50 mục: lỗi `22023`. Hai thiết bị cùng thêm không đè nhau vì danh sách được sửa trong một câu lệnh có khoá dòng.
- Highlight **không mở khoá đáp án**: `reveal_question` vẫn chỉ xét `question_notes`. `check:security` thử cả hai điều.
- `my_terms_summary` và `list_my_terms` là security invoker như hai hàm ghi chú: chỉ dòng của người gọi, chỉ exam còn được cấp. Ghi chú hiển thị qua `NoteText` (không HTML).

### 2.12 Thẻ ghi nhớ và bộ thẻ tự import (`study_cards`, `decks`)

- `study_cards` là hàm security definer trả đáp án cho tối đa 50 câu mỗi lần, sau khi kiểm `my_exam_ids()`. Nó **không mở thêm quyền**: người được cấp exam vốn xem được mọi đáp án của exam đó qua phiên luyện tập (`check_answer` / `reveal_answer`). Thu hồi quyền có hiệu lực ngay.
- Giới hạn "chỉ xuất câu làm sai và đã đánh dấu" là **của giao diện**, để không ai tải cả ngân hàng đề bằng một nút bấm. Nó không phải ranh giới bảo mật: người có quyền exam và biết gọi API vẫn lấy được từng lô 50 câu. Ranh giới thật vẫn là `exam_access`.
- `decks` / `deck_cards`: RLS chỉ cho đọc và xoá bộ của mình; không có quyền insert / update, tạo qua `import_deck` (kiểm số thẻ, độ dài, dung lượng, tối đa 50 bộ). Nội dung là chữ thuần do người dùng đưa vào, được hiển thị bằng React như văn bản (không Markdown, không HTML) nên không chạy được mã.

### 4.1 Test tấn công tự động: `npm run check:security`

`scripts/security-check.mjs` chạy trên **Supabase local** (từ chối chạy nếu URL không phải localhost). Nó tạo tài khoản tạm bằng Admin API (khoá service local, vì đăng ký công khai đã tắt), đóng vai: chưa đăng nhập; tài khoản không quyền;
tài khoản có exam X muốn exam Y; rồi bị thu hồi quyền. Gồm 64 phép thử ở lần đánh giá 2026-11-29 (nay script có 229 phép thử, gồm nhóm "Wrong last time" (người khác không xem được mình sai câu nào, không tự sửa được, bài thi đang chạy không để lộ đúng sai), nhóm "My notes by exam" (hai hàm đọc ghi chú theo exam: người khác và cả admin không thấy ghi chú của mình, ghi chú trên exam không được cấp không hiện, phân trang, thu hồi quyền) và nhóm "Study goals": quyền đọc/ghi `exam_goals`, giới hạn dữ liệu vào, tối đa 5 mục tiêu, số học chuỗi ngày trên dữ liệu giả lùi ngày, và mục tiêu biến mất khi bị thu hồi quyền) (kể cả kiểm tra đăng ký công khai bị từ chối), cộng thêm nhóm phép thử cho báo lỗi câu hỏi và phản hồi cho người báo (My reports: chỉ thấy báo cáo của mình, badge, đánh dấu đã đọc) (RPC `report_question` / `admin_*`, bảng `question_reports`, giới hạn 30/ngày) và cho sửa câu hỏi (người học bị từ chối; admin sửa hợp lệ / bị từ chối khi dữ liệu sai; lịch sử; câu bị ẩn hiện lại và số câu của exam tăng; script tự phục hồi dữ liệu sau khi chạy), ví dụ: đọc `questions` / `correct_answers` / `explanation` trực tiếp, nhúng qua `exams` và qua ghi chú, GraphQL,
gọi từng RPC, tự chèn `exam_access` / `admins`, PATCH `attempts`, đánh lừa bằng ghi chú/bookmark, token giả `service_role`, thu hồi quyền rồi gọi lại. **Chạy lại sau mỗi lần sửa migration.**

### 4.2 So khớp cấu hình cloud với local (phát hiện lệch)

Một truy vấn băm (md5) chính sách RLS, quyền bảng/cột, quyền hàm, thân hàm, trạng thái bật RLS ở cả hai nơi rồi so sánh. Ngày 2026-11-29 mọi băm đều khớp (riêng local còn một
hàm thừa `add_time_spent` đã xoá). Nếu lệch, liệt kê từng hàm (tên, loại, quyền, md5 thân hàm) để tìm chỗ khác. Mẫu truy vấn: nhóm `pg_policies`, `information_schema.table_privileges`,
`information_schema.column_privileges`, `pg_proc` (+ `has_function_privilege`), `pg_tables.rowsecurity`.

### 4.3 Kiểm tra từ bên ngoài bản chạy thật

Bằng khoá công khai (lấy từ bundle JS), không đăng nhập: đọc `questions`, `correct_answers`, `admins`, `exam_access` → 401; gọi `admin_list_users`, `create_attempt`, `reveal_question` → 404 (hàm
không hiện với `anon`); đăng ký → `signup_disabled`.

## 5. Rủi ro còn lại và việc nên làm thêm

| Mức | Rủi ro / ý tưởng | Ghi chú |
|---|---|---|
| Vốn có | Người **đã được cấp** exam có thể sao chép toàn bộ đề của exam đó qua API của chính họ. | Không ngăn được về mặt kỹ thuật; chỉ cấp cho người tin cậy. |
| Cao | **Tài khoản admin là điểm yếu duy nhất.** | Dùng mật khẩu mạnh, riêng biệt; nên bật MFA (TOTP) cho tài khoản này. |
| Thấp | Cloud đang `mailer_autoconfirm = true`: email không cần xác nhận. | Chấp nhận được vì admin nhập email; khi cấp quyền hãy đối chiếu người thật. |
| Thấp | Chưa có CSP (chính sách nội dung). | Dễ làm hỏng script chọn giao diện Sáng/Tối chạy sẵn trong `<head>`; hiện không có đường XSS. |
| Thấp | Chưa có giới hạn tốc độ riêng ngoài của Supabase Auth; chưa có CAPTCHA. | Đăng ký đã đóng nên bề mặt nhỏ. |
| Thấp | Người dùng có thể tạo nhiều ghi chú / bookmark (mỗi ghi chú ≤ 5000 ký tự). | Có thể thêm giới hạn số lượng nếu bị lạm dụng. |
| Chưa làm | Tự đặt lại mật khẩu qua email ("quên mật khẩu"): cần cấu hình SMTP. | Hiện: người dùng nhờ admin đặt lại mật khẩu. |
| Thấp | Đặt lại mật khẩu thu hồi phiên bằng cách xoá `auth.sessions`: access token đang dùng còn hiệu lực tối đa ~1 giờ nhưng không làm mới được. | Chấp nhận được; muốn chặn tức thì phải rút ngắn thời hạn JWT trong Supabase. |
| Chưa kiểm | Storage API chưa chạy ở local nên chưa thử tấn công bucket; theo cấu hình thì không có policy ghi/liệt kê. | Có thể thử trực tiếp trên cloud khi cần. |

## 6. Quy trình vận hành liên quan bảo mật

- **Tạo admin đầu tiên:** tạo tài khoản (Supabase Dashboard → Authentication → Add user, hoặc Admin API), rồi
  `insert into public.admins (user_id) select id from auth.users where email = '…';` trong SQL editor.
- **Cấp / thu hồi quyền:** `/admin/users` → Manage → tick exam → Save access (có hiệu lực ngay).
- **Xoay khoá `service_role`:** Supabase → Project Settings → API Keys, tạo/đổi khoá, cập nhật `SUPABASE_SERVICE_ROLE_KEY` ở Vercel và `.env.local`, redeploy.
- **Sau mỗi migration đụng RLS / quyền / hàm:** chạy `npm run check:security` ở local, áp migration lên cloud, rồi so khớp băm (4.2).
- **Thứ tự deploy an toàn:** áp migration *cộng thêm* lên cloud **trước** khi push code cần nó; migration *xoá/đổi chữ ký* hàm thì áp **sau** khi code mới đã chạy (xem [operations.md](operations.md)).
