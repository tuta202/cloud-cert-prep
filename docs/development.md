# Phát triển: kiểm thử và bẫy khi sửa code

Dành cho người sửa code. Cài đặt và chạy local ở [getting-started.md](getting-started.md); cách đóng góp ở [../CONTRIBUTING.md](../CONTRIBUTING.md).

## 1. Kiểm thử

```bash
npm test                # Vitest: validate import, câu hỏi nhóm, validate form đăng nhập, danh mục báo lỗi, mục tiêu học, ghi chú theo exam 
npm run lint && npx tsc --noEmit
npm run build           # bắt lỗi server-only, cache component…
npm run check:ui-sync   # so mã dùng chung với repo devnotes (../devnotes); bỏ qua nếu không có thư mục đó
npm run check:security  # tấn công thử API local như người ngoài (229 phép thử, đếm thật ngày 2026-12-13); cần `supabase start` **và đã áp mọi migration** trong `supabase/migrations/` (nếu thiếu, script dừng sớm với lỗi kiểu `relation ... does not exist`)
npm run check:ui        # bấm thử giao diện bằng trình duyệt thật (Chromium, đổi đường dẫn bằng CHROMIUM_PATH); cần Supabase local và app đang chạy: `npm run build && npx next start -p 3000`
```

`check:security` tạo tài khoản tạm bằng Admin API (khoá service local), xoá sau khi chạy, và từ chối chạy nếu URL không phải localhost. Nếu bị ngắt giữa chừng có thể để lại tài khoản `*@example.test`;
xoá bằng `delete from auth.users where email like '%@example.test'` ở DB local (cẩn thận nếu bạn tự có tài khoản thử trùng đuôi này).

## 2. Bẫy khi sửa code

- **Việc dở không được mất vì lỡ tay.** Ba công cụ dùng chung (nằm trong danh sách đồng bộ với devnotes): `useCloseGuard` + `<CloseWarning>` (`components/ui/close-guard.tsx`, cùng prop `guard` của `Dialog` để Esc không đóng thẳng) hỏi "Keep waiting / Close anyway" khi đóng hộp thoại còn việc dở; `useLeaveWarning` (`components/use-leave-warning.ts`) hỏi khi bấm link trong app hoặc đóng tab lúc còn thay đổi chưa lưu (`beforeunload` một mình không bắt được việc bấm link nội bộ). Nút Back/Forward của trình duyệt giữa hai trang của app cũng được hỏi, nhờ **Navigation API** (huỷ được bước "traverse"; trình duyệt chưa có API này vẫn như cũ, và bước ra khỏi trang web thì do `beforeunload`). Form gọi server action thì tắt nút lúc đang chạy: `SubmitButton` (`components/ui/submit-button.tsx`), còn `ConfirmSubmit` đã tự làm. Nếu không, bấm đúp chạy action hai lần.
- **Next.js 16 khác bản cũ:** đọc `node_modules/next/dist/docs/` trước (xem `AGENTS.md`). Middleware nay là `proxy.ts`; có Cache Components, nên dữ liệu động phải nằm trong `<Suspense>` sau `await connection()`.
- **Server Component không được import module có hook** (vd. `useSyncExternalStore`): vì vậy `theme-init.ts` (script thuần) tách khỏi `theme.ts` (hook).
- **`cn()` không gộp class Tailwind xung đột** (khác `tailwind-merge`): đừng truyền `absolute` vào component đã có `relative`; bọc thêm một `<div>` hoặc dùng prop kích cỡ có sẵn. Class tuỳ ý (arbitrary) phải viết nguyên văn, không nối chuỗi động.
- **Token dark mode khai báo hai lần** trong `globals.css` (media query + `[data-theme="dark"]`): giữ hai khối giống hệt nhau.
- **`typography` margin:** muốn bỏ margin đoạn văn trong Markdown dùng `[&_p]:my-0`; `Badge` tự đặt `display` nên muốn ẩn phải bọc trong thẻ khác.
- **Câu hỏi nhóm** dùng chung cột với câu thường (`group1:… | a, b`); mọi chỗ hiển thị câu hỏi phải gọi `parseGroups` (UI làm bài, xem câu qua ghi chú, kết quả).
- **Đổi `next.config.ts`** (header, ảnh): `next dev` tự khởi động lại; **đổi `supabase/config.jsonc`** thì phải khởi động lại stack Supabase local.
- **Đừng để client đọc `correct_answers`/`explanation`:** không `select("*")` trên `questions`; dùng `QUESTION_COLUMNS`.
- **Luật kiểm tra câu hỏi chỉ có một nơi:** `src/lib/question-validation.ts` (`prepareQuestion`). Import và form sửa đều gọi nó; đừng viết lại luật ở chỗ khác. `admin_update_question` chỉ kiểm tra thêm cấu trúc cơ bản ở DB.
- **Một số mã dùng chung với devnotes là bản sao chép tay** (hook hành vi, `lib/cn|paging|theme|theme-init`, `scripts/lib/*`). Danh sách file nằm ở `scripts/check-ui-sync.mjs`; sửa một file trong danh sách thì sửa cả bên kia rồi chạy `npm run check:ui-sync` ở cả hai repo. **Giao diện thì mỗi app một kiểu** (từ 2026-12-13): màu trong `globals.css` (`tests/theme-tokens.test.ts` giữ độ tương phản và hai khối token tối giống nhau) và các component không còn phải giống nhau.
- **PWA:** `proxy.ts` phải loại `manifest.webmanifest` và `sw.js` khỏi matcher: trình duyệt tải hai file này không kèm cookie, nếu qua proxy sẽ bị chuyển về trang đăng nhập và app không cài được (`tests/pwa.test.ts` canh điều này). Service worker (`public/sw.js`) **cố ý không lưu trang** (trang chứa đáp án và ghi chú của từng người, máy dùng chung sẽ lộ sau khi đăng xuất); chỉ lưu `/_next/static/` và hiện trang "offline" khi mất mạng. Đổi `VERSION` trong `sw.js` để làm mới cache. Service worker chỉ đăng ký ở production, nên muốn thử phải `npm run build && npm start`.
- **`git pull` có thể kéo theo migration mới, và DB local sẽ tụt lại** (trang hoặc `check:security` báo lỗi vì thiếu hàm/cột). Áp bằng `npx supabase migration up`; dump trước (`docker exec supabase_db_cloud-cert-prep pg_dump …`) nếu dữ liệu local quan trọng.
- **Chế độ tập trung** là thuộc tính `data-focus` trên `<html>` (`lib/use-focus-mode.ts`), chỉ `exam-runner` bật/tắt và luôn tắt khi rời trang. Phần tử nào của khung trang cần ẩn thì gắn `data-focus-hide` (đã có ở thanh bên và thanh trên); thanh thao tác cố định dưới đáy dùng `data-focus-bar` để bỏ khoảng chừa cho thanh bên.
- **Mọi RPC mới** phải: `revoke execute … from public, anon`, tự kiểm tra quyền, đặt `search_path`; bảng mới phải bật RLS. Rồi thêm phép thử vào `scripts/security-check.mjs`.

## 3. Quy ước khi thêm migration hoặc hàm database

- Migration **chỉ thêm** (bảng/cột/hàm mới, code cũ vẫn chạy) thì áp lên cloud **trước** khi push code; migration **xoá hoặc đổi chữ ký** thì push code mới trước, đợi Vercel chạy xong rồi mới áp. Chi tiết: [operations.md](operations.md) mục 1.
- Bảng mới bật RLS. Hàm mới: `revoke execute … from public, anon`, tự kiểm tra quyền, đặt `search_path`.
- Sau khi áp migration đụng RLS, quyền hay hàm: chạy `npm run check:security` ở local và thêm phép thử cho thứ mới vào `scripts/security-check.mjs` ([security.md](security.md) mục 4).
- Đặt tên tệp `YYYYMMDDHHMMSS_mo_ta.sql`, ghi vào bảng lịch sử ở [data-model.md](data-model.md) và `CHANGELOG.md`.

## 4. Tích hợp liên tục (CI)

`.github/workflows/ci.yml` chạy trên mọi push vào `main` và mọi pull request, một job duy nhất, ba bước sau `npm ci`: `npm run lint`, `npx next typegen && npx tsc --noEmit`, `npm test`. Không cần khoá hay database: unit test không nói chuyện với Supabase.

- **Vì sao có `next typegen`:** kiểu `PageProps` và `LayoutProps` do Next.js sinh ra (chỉ có sau khi chạy `next dev`, `next build` hoặc `next typegen`). Trên máy sạch không có thư mục `.next`, nên thiếu bước này `tsc` báo "Cannot find name 'PageProps'".
- **Chạy lại đúng như CI ở máy bạn:** clone sạch rồi `npm ci && npm run lint && npx next typegen && npx tsc --noEmit && npm test`.
- **Job riêng `.github/workflows/security.yml`** chạy `check:security` trên một Supabase local dựng ngay trên runner (áp mọi migration, rồi `supabase/ci-seed.sql` thêm 6 đề giả × 40 câu vì đề thật không nằm trong repo). Không cần secret. Chỉ chạy khi đổi `supabase/**`, script hoặc workflow đó (và chạy tay được). Chưa từng chạy thật trên GitHub khi viết: lần đầu có thể phải chỉnh. Ở máy đã thử bài kiểm tra chỉ với đề giả (qua hết) và chuỗi migration từ database trống.
- **CI không chạy:** `npm run build` và `npm run check:ui-sync` (cần repo kia nằm cạnh). Chạy tay khi đổi migration, RLS, hàm hoặc mã dùng chung. Hai test cần file đề thật trong `data/` được bỏ qua khi chạy trên CI.
