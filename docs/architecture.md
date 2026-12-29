# Kiến trúc hệ thống

## 1. Bức tranh tổng thể

```mermaid
flowchart LR
  B[Trình duyệt] -->|HTML + RSC stream| V[Vercel<br/>Next.js 16 App Router]
  B -->|PostgREST / RPC bằng JWT của người dùng| S
  V -->|PostgREST / RPC bằng JWT của người dùng<br/>qua cookie phiên| S[(Supabase<br/>Postgres 17 + Auth + Storage)]
  V -.->|service_role, chỉ khi admin tạo tài khoản| S
  B -->|/_next/image| V
  V -->|lấy logo gốc| ST[(Storage bucket exam-logos)]
  S --- ST
```

- **Next.js 16.4.6 + React 19.3**, App Router, Tailwind v4, TypeScript. Không có backend riêng: phần "server" là Server Component và Server Action của Next.
- **Supabase** cung cấp Postgres 17 (dữ liệu + RLS + hàm), Auth (email + mật khẩu), Storage (bucket công khai `exam-logos`).
- Có **hai đường** tới database: Server Component / Server Action dùng client có cookie phiên; màn làm bài chạy trong trình duyệt dùng chính JWT của người
  dùng gọi thẳng PostgREST. Cả hai đều chịu RLS như nhau, nên không có "đường tắt" nào bỏ qua quy tắc.
- Khoá `service_role` (bỏ qua mọi RLS) chỉ có ở **một chỗ trong web**: `src/lib/supabase/admin.ts` (có `import "server-only"`), dùng trong action tạo tài khoản
  sau khi đã kiểm tra người gọi là admin. Ngoài ra chỉ script import dữ liệu chạy trên máy của chủ dự án mới dùng nó.

## 2. Luồng một request có đăng nhập

```mermaid
sequenceDiagram
  participant B as Trình duyệt
  participant P as proxy.ts (Next)
  participant L as (app)/layout
  participant S as Supabase
  B->>P: GET /dashboard (cookie phiên)
  P->>P: getClaims(): kiểm tra JWT ES256 bằng JWKS, không gọi mạng
  alt chưa đăng nhập
    P-->>B: redirect về /
  end
  P-->>B: khung trang đã dựng sẵn (PPR, ~35 ms)
  L->>S: get_my_access() (quyền + badge) + getExams() (cache)
  L-->>B: stream vỏ ứng dụng (thanh bên, thanh trên cùng, tên)
  Note over L,S: trang gọi thêm 1 RPC gộp (vd. get_dashboard)
  L-->>B: stream phần nội dung riêng của người dùng
```

- `src/proxy.ts` (tên mới của middleware trong Next 16) làm hai việc: làm mới cookie phiên Supabase và chuyển người chưa đăng nhập về `/`.
  Chỉ `/` và `/auth/*` là công khai.
- `src/app/(app)/layout.tsx` kiểm tra lại claims (`redirect("/")` nếu mất phiên), nạp danh sách exam + quyền, và dựng `AppShell`.
  Mọi thứ phụ thuộc người dùng nằm trong `<Suspense>` sau `await connection()`.

## 3. Chiến lược render (Cache Components + Partial Prerendering)

`next.config.ts` bật `cacheComponents` và `partialPrefetching`. Quy ước xuyên suốt:

| Việc | Cách làm | Lý do |
|---|---|---|
| Khung trang, skeleton | Prerender tĩnh, phát từ edge | TTFB ~35 ms |
| Dữ liệu riêng của người dùng | Component async bọc `<Suspense>`, bắt đầu bằng `await connection()` | Đọc cookie/đồng hồ → phải chạy lúc request, stream vào khung |
| Danh mục exam | `getExams()` dùng `"use cache"`, `cacheLife({stale 300s, revalidate 600s, expire 3600s})`, tag `exams` | Giống nhau cho mọi người, hiếm khi đổi |
| Dữ liệu dùng lại trong cùng 1 request | `React.cache` (`getMyAccess`, `getDashboard`) | Layout và trang cùng cần, chỉ gọi DB 1 lần |
| Logo | `next/image` (tối ưu, cache 30 ngày) | Xem [performance.md](performance.md) |

Danh mục exam đọc được **không cần đăng nhập** (bảng `exams` cho role `anon` đọc) chính là để cache dùng chung được; danh mục chỉ gồm tên, mã, số câu,
mức đạt, logo.

## 4. Các trang (route)

| Route | Vai trò |
|---|---|
| `/` | Trang đăng nhập (hai khung: thương hiệu + form). Chỉ đăng nhập, không có đăng ký. |
| `/dashboard` | **Study goals** (mỗi exam một mục tiêu: đếm ngược tới ngày thi, số câu hôm nay / mục tiêu, chuỗi ngày, 7 ngày gần nhất; đặt / sửa / xoá bằng hộp thoại, server action `saveGoal` / `deleteGoal` ở `dashboard/actions.ts`), thống kê, bài đang làm dở, hoạt động 14 ngày (1 RPC `get_dashboard` lo tất cả, kể cả mục tiêu). **Không còn danh sách exam**: dashboard chỉ nói về tiến độ (khối "In progress" khi trống có liên kết **Browse all exams**). Cách tính xem [data-model.md](data-model.md) mục 7. Khi trang còn một cột (hẹp hơn `xl`) và có phiên đang dở, khối **In progress** nằm trên cùng. |
| `/exams` | **All exams**: danh mục mọi exam người dùng được dùng, một khối cho mỗi hãng (mục "All exams" ở thanh bên), có ô tìm theo tên, mã hoặc hãng. Không có exam nào được cấp thì hiện thông báo nhờ admin cấp quyền. |
| `/vendors/[provider]` | Các exam của một hãng. |
| `/exams/[code]` | Tổng quan exam (1 RPC `get_exam_overview`): luyện tập theo nhóm câu (tất cả / chưa làm / lần trước làm sai / đã đánh dấu / có ghi chú / khoảng số câu) hoặc thi thử bấm giờ. |
| `/exams/[code]/map` | **Bản đồ tiến độ 3D**: mỗi câu một khối (đúng, sai, chưa làm; khối sai cao nhất), xoay và phóng to, bấm một khối để mở câu đó trong phiên đang làm. Đảo đúng hết có nền vàng và cờ; theme tối thì câu sai phát sáng. Cảnh chỉ vẽ khi có gì chuyển động, và không chuyển động khi máy đặt giảm hiệu ứng. three.js chỉ được tải ở trang này (`src/components/progress-map/`: `scene.ts` cảnh và chuyển động, `looks.ts` bóng, ánh sáng đỏ, cờ). |
| `/attempts/[id]` | Màn làm bài (`ExamRunner`). |
| `/attempts/[id]/result` | Kết quả: điểm, đạt/không đạt, lưới câu đúng/sai, xem lại, và nút luyện ngay các câu đang sai của đề (`WrongCallout`, dùng chung với trang đề). |
| `/flashcards`, `/flashcards/exam/[code]`, `/flashcards/deck/[id]`, `/flashcards/import` | **Thẻ ghi nhớ** lật 3D (CSS, không dùng three.js): từ câu làm sai, câu đã đánh dấu, hoặc một khoảng số câu; và bộ thẻ tự import. Xuất file cho Anki / Quizlet (`src/lib/flashcards.ts`): với exam chỉ xuất câu **làm sai và đã đánh dấu**, với bộ tự import thì xuất hết. "Nhớ / Chưa nhớ" chỉ tính trong lượt đang học, không ghi vào tiến độ. |
| `/notes` | **My notes**, cấp 1: các exam người dùng có ghi chú (thẻ có dải màu hãng và logo như danh mục exam; số ghi chú, lần sửa gần nhất), mới sửa nhất trước. Dữ liệu từ `my_notes_summary`. |
| `/notes/[code]` | My notes, cấp 2: ghi chú của một exam theo thứ tự câu hỏi (khi exam cũng có thuật ngữ thì có hai tab **Notes** và **Terms**, `?tab=terms`), 20 ghi chú mỗi trang (`?page=N`, trang quá cuối về trang cuối), nút **Open exam**. Dữ liệu từ `list_my_notes`. Exam không có ghi chú, không tồn tại hoặc không được cấp thì 404. |
| `/questions/[id]` | Xem một câu cùng đáp án (chỉ khi người gọi có ghi chú trên câu đó). |
| `/account` | Đổi mật khẩu của chính mình (nhập mật khẩu hiện tại). Khi admin vừa tạo/đặt lại mật khẩu, đây là trang duy nhất dùng được cho tới khi đổi xong. |
| `/admin/users`, `/admin/users/new`, `/admin/users/[id]` | Admin: danh sách tài khoản + nhật ký thao tác gần đây, tạo tài khoản, và trên trang từng người: cấp quyền theo exam, sửa email, đặt lại mật khẩu, xoá tài khoản. Người không phải admin thấy 404. |
| `/reports` | Người học: **My reports**: các câu mình đã báo, trạng thái (đang chờ / đã xử lý / không đổi) và ghi chú của admin. Badge ở menu đếm phản hồi chưa đọc; mở trang là đánh dấu đã đọc (server action `markReportsSeen`). Không trả đề, đáp án hay giải thích. |
| `/admin/review` | Admin: hàng đợi câu bị ẩn vì lỗi nguồn (`needs_review`), 20 câu mỗi trang, lọc theo exam, nêu lý do và nút **Edit question** (sửa xong quay lại đúng trang). Tab thứ ba cạnh Open / Closed trong `/admin/reports`. |
| `/admin/reports`, `/admin/reports/[questionId]` | Admin: hàng đợi câu hỏi bị người học báo lỗi (Open / Closed, kèm badge số câu đang mở ở menu). Trang từng câu hiện câu hỏi, **đáp án đúng**, giải thích, `source_id`, từng report (loại lỗi, ghi chú, người báo, đáp án họ đã chọn), nút **Edit question** và nút đóng report (Resolved / Dismiss). |
| `/admin/questions/[id]` | Admin: **sửa một câu hỏi ngay trên giao diện** (`QuestionEditor`): đề, lựa chọn, đáp án đúng, giải thích, xem trước Markdown; lưu qua RPC `admin_update_question`. Câu đã sửa bị khoá khỏi import. Admin cũng có link tới đây trong màn làm bài. |
| `/admin/questions/[id]/history` | Admin: lịch sử sửa của một câu (mới nhất trước), mỗi lần sửa hiện **trước / sau** từng phần đã đổi (đề, lựa chọn, đáp án, giải thích) và nút **Restore the version before this edit** (có hộp xác nhận); chia trang 20 lần mỗi trang (`?page=N`). |
| `/auth/signout`, `/auth/callback` | Đăng xuất; đổi `code` lấy phiên (chỉ cho chuyển hướng nội bộ). |

## 5. Cấu trúc thư mục

```
src/
  proxy.ts                     làm mới phiên + chặn người chưa đăng nhập + ép đổi mật khẩu tạm
  app/                         các route ở bảng trên ((app) = khu vực sau đăng nhập)
  components/
    exam-runner/               màn làm bài: runner, lưới câu, giải thích, ghi chú, cỡ chữ, thiết lập thi thử
    shell/                     vỏ ứng dụng: thanh bên, thanh trên cùng (breadcrumb; trên dashboard là tiêu đề + lời chào), skeleton
    admin/                     form cấp quyền, form tạo tài khoản
    goals/                     Study goals: thẻ mục tiêu (dải màu theo hãng, logo chứng chỉ, liên kết tới exam), hộp thoại đặt mục tiêu, khối trên dashboard
    ui/                        nút, input, dialog, toast, icon… (không dùng thư viện UI ngoài)
    notes/                     thẻ exam của trang My notes
    (gốc)                      sign-in-form, theme-menu, markdown, zoom-image, service-worker, use-leave-warning (hỏi trước khi rời trang còn việc dở), use-menu (bàn phím cho menu)
  lib/
    supabase/{client,server,proxy,admin}.ts   bốn kiểu client (trình duyệt / server / proxy / service_role)
    admin-guard.ts            kiểm tra "người gọi là admin" trước khi dùng service_role; tải tài khoản đích; ghi nhật ký
    access.ts                  getMyAccess, allowedExams, requireAdmin
    exams.ts, dashboard.ts     truy vấn có cache
    grouped.ts                 phân tích câu hỏi dạng nhóm
    auth-validation.ts         kiểm tra form đăng nhập + việc thông báo lỗi Auth
    goals.ts                   mục tiêu học: luật form (khớp DB), nhãn đếm ngược / chuỗi / nhịp độ (thuần, có test)
    theme*.ts, reading-scale.ts   giao diện Sáng/Tối, cỡ chữ (localStorage)
    my-notes.ts, reports.ts, review-queue.ts, question-diff.ts, question-validation.ts   ghi chú theo exam, báo lỗi, hàng đợi review, so sánh trước/sau khi sửa câu, luật form sửa câu (thuần, có test)
    paging.ts, providers.ts, tint.ts   phân trang, danh mục hãng, màu theo hãng
scripts/                       import dữ liệu, logo, kiểm thử bảo mật, kiểm tra đồng bộ UI với devnotes
supabase/migrations/           26 file SQL, áp dụng theo thứ tự tên (+ supabase/ci-seed.sql: đề giả cho job bảo mật trên GitHub)
tests/                         Vitest (10 tệp): validate import và đề, câu nhóm, validate form, mục tiêu học, báo lỗi, ghi chú theo exam, so sánh câu hỏi, phân trang, PWA (hai test cần file đề thật trong data/ bị bỏ qua khi không có)
.github/workflows/             ci.yml (lint, kiểu, test) và security.yml (check:security trên Supabase local dựng trên runner)
```

## 6. Thiết kế màn làm bài (`ExamRunner`)

Đây là phần phức tạp nhất phía client; mục tiêu là **không mất đáp án** và **ít request**.

- **Nạp dữ liệu:** 1 lần gọi `get_attempt_state` (đáp án đã chọn + id các câu đã đánh dấu/có ghi chú). Nội dung câu hỏi nạp theo **cửa sổ** quanh câu hiện tại
  (từ câu trước đến 5 câu sau) bằng một truy vấn `in (…)`; chỉ chọn cột không có đáp án (`QUESTION_COLUMNS`). Ghi chú chỉ tải cho các câu *có* ghi chú.
- **Chấm và lộ đáp án:** luyện tập gọi RPC `check_answer` (chấm + trả đáp án + giải thích); thi bấm giờ chỉ `save_answer` (không lộ gì), đến khi nộp mới
  `submit_attempt` chấm toàn bộ. Quy tắc nằm trong DB (xem [security.md](security.md)).
- **Lưu đáp án thi thử:** hàng đợi `unsaved` (Map) gửi lần lượt qua `save_answer`; lỗi mạng thì thử lại với độ trễ tăng dần (1,5 s → tối đa 15 s); lỗi do server từ chối
  (vd. hết giờ) thì bỏ, báo lỗi. Có chỉ báo "Saved / Saving / Not saved · retrying", tự gửi lại khi mạng về hoặc tab hiện lại, và hộp cảnh báo `beforeunload`
  nếu còn đáp án chưa lưu. Nút nộp bài đợi hàng đợi rỗng.
- **Vị trí đang làm:** ghi `current_index` tối đa mỗi 8 s, cộng 1 lần khi ẩn tab/rời trang (không ghi mỗi lần bấm Next).
- **Hết giờ:** hạn chót (`deadline_at`) do server giữ, đồng hồ phía client chỉ để hiển thị; nộp trễ quá 5 s thì bài bị tính `expired`. Mở một bài đã quá hạn sẽ tự
  chấm rồi chuyển sang kết quả.
- **Đồng hồ và cảnh báo:** thanh thời gian, cảnh báo còn 10/5/1 phút (vùng aria-live), chỉ báo nhịp độ (ahead / on / behind) so với tiến độ.
- **Xem lại trước khi nộp (thi thử):** hộp thoại liệt kê câu chưa làm, thiếu lựa chọn, đã đánh cờ; nhảy tới từng câu. Cờ lưu trong cột `attempts.flagged`.
- **Báo lỗi câu hỏi:** nút **Report** cạnh Bookmark (mọi chế độ, kể cả khi xem lại bài đã nộp) mở `ReportDialog`: chọn loại lỗi + ghi chú tuỳ chọn, gửi bằng RPC `report_question` kèm `attempt_id`.
  Khi thi bấm giờ còn đang chạy chỉ hiện các loại không cần đáp án (đề, lựa chọn, lỗi chính tả, ảnh). Lúc mở bài, 1 request `my_reported_question_ids` cho biết câu nào đã báo (nút đổi thành "Reported").
  Danh mục loại lỗi và thông báo lỗi ở `src/lib/reports.ts`.
- **Tiện ích:** phím tắt (A–F chọn, Enter kiểm tra/tiếp, ←/→), nút "I don't know · show the answer", gạch đáp án (lưu `localStorage` theo từng bài),
  phóng to ảnh trong câu hỏi, cỡ chữ A−/A+ (0,8 / 0,9 / 1 / 1,15 / 1,3; `localStorage`), giải thích gập gọn khi dài, bố cục riêng cho điện thoại.

## 7. Giao diện Sáng / Tối / Hệ thống

- Thuộc tính `data-theme` trên `<html>`; token màu là biến CSS trong `globals.css`. Khối token tối được khai báo **hai lần giống hệt nhau** (một cho
  `prefers-color-scheme` khi không ép sáng, một cho `data-theme="dark"`): sửa một nơi phải sửa cả hai.
- Một script nhỏ trong `<head>` đặt `data-theme` trước khi React chạy nên không bị nháy; `<html>` có `suppressHydrationWarning`.
- Lựa chọn lưu trong `localStorage` (`theme`; "Hệ thống" = không có khoá). Cỡ chữ cũng vậy (`examTextScale`). Chúng **theo từng trình duyệt**, không theo tài khoản.
- `theme-init.ts` (script thuần) tách khỏi `theme.ts` (hook): layout gốc là Server Component, không được import module có `useSyncExternalStore`.

## 7b. Vỏ ứng dụng: thanh bên và thanh trên cùng (`components/shell/app-shell.tsx`)

Những quyết định bố cục dưới đây có lý do rõ ràng; đổi thì nên giữ lại tinh thần của chúng.

- **Màn rộng (`lg` trở lên): thanh bên 224 px có chữ**, sáng như trang (tối ở chế độ tối), cao bằng màn hình (`sticky`), bên phải là phần nội dung. Màn hẹp: cùng danh sách đó mở bằng ngăn kéo (drawer) từ thanh trên. Màn làm bài **không có thanh trên**: hàng đầu của runner là tiêu đề (màn hẹp có thêm nút mở ngăn kéo qua `OpenNavContext`, và gom cỡ chữ / theme / Finish sau nút ⋯), và từ `xl` thanh nút **dính ở đáy cột câu hỏi** nên không phải cuộn để bấm Check / Next.
- **Breadcrumb nằm trong thanh trên cùng ở màn rộng**, bên trái các nút điều khiển, thay vì chiếm một dòng riêng bên dưới. Màn hẹp thì breadcrumb nằm đầu phần nội dung. Mỗi trang vì vậy lấy lại một dòng cho nội dung. Riêng màn làm bài tự vẽ breadcrumb trong hàng đầu của runner để khỏi thêm một dòng nữa; ở đó thanh bấm giờ mới là thanh `sticky` (một thanh cố định thứ hai sẽ che một phần tư màn hình điện thoại).
- **Tiêu đề trang (`PageHeader`) gọn một hàng:** tiêu đề, dòng mô tả ngay bên cạnh (tụt xuống dưới tiêu đề khi không đủ chỗ) và các nút của trang ở bên phải, thay vì ba dòng xếp chồng. Nội dung lên cao hơn khoảng 40 px ở mọi trang. 
- **Dashboard không có breadcrumb** (nó là trang gốc), nên bên trái thanh trên là **tiêu đề trang + lời chào** (lời chào chỉ hiện từ `xl`). Màn hẹp vẫn dùng tiêu đề trong nội dung.
- **Thanh bên cuộn được khi có nhiều hãng:** vùng danh sách là `overflow-y-auto` với thanh cuộn ẩn (`[scrollbar-width:none]!`, có dấu `!` vì quy tắc `scrollbar-width: thin` toàn cục sẽ ghi đè tiện ích) và có đo mép trên/dưới để biết còn nội dung bị cuộn khuất. Sau mỗi lần đổi trang, mục đang xem (`aria-current="page"`) được kéo vào tầm nhìn **trong khung thanh bên** (không cuộn cả trang), nên người có hàng chục hãng không mất dấu mình đang ở đâu.
- **Không còn ô "Search my notes" ở bất kỳ đâu.** Ghi chú được tìm bằng cách đi vào exam (`/notes` → `/notes/[code]`, mục 4); một ô tìm riêng trên mọi trang là thừa và tốn chỗ trên thanh trên.
- **Dashboard không còn hai nút "All exams" / "Continue learning"** (nút thứ hai trùng với khối "In progress", nút thứ nhất đã có ở thanh bên).
- **Thẻ mục tiêu (`components/goals/`)**: dải màu theo hãng + logo chứng chỉ ở đầu thẻ để nhận ra exam trong một cái nhìn; thanh tiến độ hôm nay (đổi sang màu thành công khi đạt); dải 7 ngày gồm 7 ô tròn: dấu tích = đạt mục tiêu, con số = số câu đã trả lời nhưng chưa đạt, viền đứt = không có câu nào (mỗi ô có nhãn đọc được bằng trình đọc màn hình). Trên điện thoại lưới thẻ cần `grid-cols-1` rõ ràng, nếu không nội dung thẻ làm vỡ chiều ngang.

## 8. Tài khoản và quyền (tóm tắt, chi tiết ở security.md)

- Đăng nhập bằng email + mật khẩu (Supabase Auth). **Không có đăng ký công khai** (đã tắt trên cloud và local).
- Admin tạo tài khoản ở `/admin/users/new` (đặt hoặc sinh mật khẩu tạm, gửi cho người đó). Tài khoản mang cờ `must_change_password` (trong `app_metadata`, chỉ khoá service ghi được):
  `proxy.ts` chuyển mọi trang về `/account?required=1` cho tới khi người đó tự đặt mật khẩu mới.
- Trên `/admin/users/[id]`: tick exam được dùng, **sửa email** (gõ nhầm), **đặt lại mật khẩu** (quên mật khẩu; người đó bị đăng xuất mọi nơi và phải đổi lại), **xoá tài khoản** (gõ lại email để xác nhận; mọi dữ liệu liên quan bị xoá theo `ON DELETE CASCADE`).
  Admin khác không bị sửa/xoá được từ giao diện (và không tự xoá mình).
- Mọi thao tác trên ghi vào bảng `admin_audit` (xem "Recent admin activity" ở `/admin/users`).
- Cờ admin là một dòng trong bảng `admins`, đặt tay một lần bằng SQL, **không bao giờ từ giao diện**.

## 9. Cài đặt như một app (PWA) và chế độ tập trung

**Cài đặt.** Site có web app manifest (`src/app/manifest.ts`), biểu tượng trong `public/` và một service worker (`public/sw.js`, chỉ đăng ký ở production). Trình duyệt hiện "Install app" (Chrome, Edge) hoặc
"Add to Home Screen" (Safari, Android); cài xong, app mở trong cửa sổ riêng, vào thẳng dashboard.

- Service worker giữ lại script và style đã build để khởi động nhanh hơn, và hiện một trang ngắn "You are offline" khi không tải được trang.
- Nó **cố ý không lưu trang** (trang chứa đáp án và ghi chú riêng của từng người; máy dùng chung sẽ lộ sau khi đăng xuất), nên **không đọc ngoại tuyến được**. Bài thi đang mở thì vẫn tự xếp hàng đợi các đáp án để gửi khi có mạng (mục 6).
- Vẽ lại biểu tượng: `node scripts/make-pwa-icons.mjs`. Buộc làm mới các tệp đã cache: đổi `VERSION` trong `public/sw.js`. Muốn thử service worker phải `npm run build && npm start` (nó không đăng ký ở `next dev`).
- `proxy.ts` phải loại `manifest.webmanifest` và `sw.js` khỏi matcher, nếu không trình duyệt (tải hai tệp này không kèm cookie) bị chuyển về trang đăng nhập và app không cài được; `tests/pwa.test.ts` canh điều này.

**Chế độ tập trung (màn làm bài).** Nút **Focus** (biểu tượng mũi tên góc) ở hàng đầu của phiên làm bài (hàng này gồm tên exam, thanh tiến độ và các nút; ở màn rộng nó thay cho thanh trên cùng), hoặc **Shift+F** (chữ F không có Shift là chọn đáp án F), ẩn thanh bên và thanh trên để câu hỏi chiếm cả cửa sổ;
**Esc** hoặc bấm nút lần nữa để hiện lại. Không được nhớ: luôn tắt khi rời màn làm bài. Cài đặt kỹ thuật (thuộc tính `data-focus` trên `<html>`, `data-focus-hide`, `data-focus-bar`) ở [development.md](development.md) mục 2.
