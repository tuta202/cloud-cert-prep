# Bắt đầu: cài đặt và chạy ở máy cá nhân

Đưa bạn từ một bản clone mới tới một site chạy được ở `http://localhost:3000`, rồi nói các biến môi trường. Deploy lên Vercel và Supabase cloud, nạp đề, quản lý tài khoản
và sao lưu ở [operations.md](operations.md); kiểm thử, quy ước và bẫy khi sửa code ở [development.md](development.md).

**Cần có:** Node.js (bản LTS mới), Docker (cho Supabase local), Git. Dữ liệu đề (file JSON) nằm ngoài git; quy trình nạp ở [operations.md](operations.md) mục 2.

## 1. Chạy ở máy cá nhân

Cần Docker.

```bash
npx supabase start -x studio,imgproxy,edge-runtime,logflare,vector,mailpit,realtime,storage-api,postgres-meta,supavisor
npx supabase status -o env        # chép API_URL, PUBLISHABLE/ANON key, SERVICE_ROLE key vào .env.local
npm run import:questions -- ../data   # nạp đề (xem operations.md mục 2)
npm run dev                        # http://localhost:3000
```

- Migration trong `supabase/migrations/` tự áp khi `supabase start`. Cấu hình ở `supabase/config.jsonc`; **sửa file này cần khởi động lại stack** (`npx supabase stop` rồi `start`).
  `supabase stop` giữ nguyên dữ liệu (có backup), **không** dùng `--no-backup` nếu không muốn mất.
- Local **không có Storage service** (đã loại khi `start`) nên ảnh logo trỏ về bucket cloud; `next.config.ts` cho phép `**.supabase.co` khi không ở production.
- Đăng ký công khai đã tắt cả local. Tạo tài khoản đầu tiên bằng Admin API (khoá service local) rồi đặt admin (mục 3 bên dưới).

## 2. Biến môi trường

| Biến | Dùng ở | Ghi chú |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | trình duyệt + server + script | URL dự án Supabase (local: `http://127.0.0.1:54321`) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | trình duyệt + server | Khoá công khai (`sb_publishable_…` hoặc anon). An toàn khi lộ: mọi quyền do RLS/RPC giữ. |
| `SUPABASE_SERVICE_ROLE_KEY` | **chỉ server** (action tạo tài khoản) + script import/test | **Bí mật**, bỏ qua mọi RLS. Vercel: **không** đặt tiền tố `NEXT_PUBLIC_`. Không commit, không dán vào chat. |

`.env.local` bị git ignore; mẫu ở `.env.example`. `next.config.ts` đọc `NEXT_PUBLIC_SUPABASE_URL` để cho phép tối ưu ảnh logo từ đúng host.

## 3. Tạo tài khoản đầu tiên và đặt admin

Không có đăng ký công khai (đã tắt cả cloud lẫn local), nên tài khoản đầu tiên được tạo bằng Admin API với khoá service của môi trường đó, rồi đặt cờ admin bằng một dòng SQL chạy tay (không bao giờ từ giao diện).

```bash
node --env-file=.env.local -e 'require("@supabase/supabase-js").createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY).auth.admin.createUser({email:"you@example.com",password:"mat-khau-dai",email_confirm:true}).then(r=>console.log(r.error??"ok"))'
```

Rồi trong SQL editor (local: `docker exec -i supabase_db_cloud-cert-prep psql -U postgres`):

```sql
insert into public.admins (user_id) select id from auth.users where email = 'you@example.com';
```

Từ đó admin tạo các tài khoản còn lại trong giao diện (**Users → Add user**); xem [operations.md](operations.md) mục 3 và [business-flows.md](business-flows.md) mục 3.

## 4. Kiểm tra nhanh

```bash
npm test
npm run lint && npx tsc --noEmit
```

Các lệnh kiểm tra khác (kể cả `check:security`) và các bẫy khi sửa code: [development.md](development.md).
