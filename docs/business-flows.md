# Nghiệp vụ và luồng sử dụng (kèm ví dụ)

Trang này kể lại **người dùng làm gì và hệ thống xử lý ra sao**, bằng ví dụ cụ thể. Đọc nó trước khi đọc các tài liệu kỹ thuật
([architecture.md](architecture.md), [data-model.md](data-model.md), [security.md](security.md)): bạn sẽ hiểu vì sao chúng được thiết kế như vậy.

Các tên người và con số trong ví dụ (Linh, Minh, đề 65 câu, 130 phút…) là **giả định để minh hoạ**, không phải dữ liệu thật.
Tên nút và thông báo trích đúng từ giao diện (tiếng Anh).

## 1. Ai dùng hệ thống, để làm gì

CloudCert Prep là nơi **luyện thi chứng chỉ** (AWS, Google Cloud, Microsoft, CompTIA, PMI, Scrum.org, ISTQB, NVIDIA, Claude).
Không có đăng ký công khai: mọi tài khoản do admin tạo.

| Vai trò | Làm được gì |
|---|---|
| **Người học** (ví dụ: Linh) | Làm đề **luyện tập** hoặc **thi thử có bấm giờ**; đánh dấu câu, ghi chú riêng cho từng câu; đặt **mục tiêu học**; báo lỗi câu hỏi. Chỉ thấy các exam mà admin đã cấp |
| **Admin** (ví dụ: Minh) | Tạo tài khoản, cấp quyền theo exam, đặt lại mật khẩu, xoá tài khoản; xử lý câu bị báo lỗi, **sửa câu hỏi ngay trong app**; xử lý câu bị ẩn vì dữ liệu nguồn lỗi. Admin dùng được mọi exam |
| **Chủ dự án** (kỹ thuật) | Nạp đề từ file JSON bằng script, đặt admin đầu tiên bằng SQL, deploy |

### Từ vựng

| Thuật ngữ | Nghĩa |
|---|---|
| **Exam** | Một đề thi chứng chỉ, ví dụ `SAA-C03` của AWS. Có số câu, thời gian mặc định và **mức đạt** (`pass_percent`) |
| **Question** | Một câu hỏi của exam. Câu thường có nhiều lựa chọn, một hoặc nhiều đáp án đúng; **câu nhóm** (HOTSPOT / DRAG DROP) gồm nhiều hàng, mỗi hàng chọn Yes/No hoặc một giá trị |
| **Attempt** | Một lần làm bài: một tập câu hỏi cố định lúc tạo, có chế độ `practice` hoặc `timed` |
| **Luyện tập** (practice) | Không giới hạn thời gian, kiểm tra từng câu là thấy đáp án và giải thích ngay |
| **Thi thử** (timed) | Có bấm giờ, **không thấy đáp án** cho tới khi nộp bài, chấm điểm và so với mức đạt |
| **Pool** | Nhóm câu để lấy ra làm: tất cả, chưa làm, lần trước làm sai, đã đánh dấu, có ghi chú của tôi |

## 2. Ví dụ xuyên suốt: từ lúc có tài khoản đến lúc thi thử

Minh (admin) tạo tài khoản cho Linh. Linh luyện đề AWS SAA-C03 trong hai tuần, đặt mục tiêu 20 câu mỗi ngày, gặp một câu có đáp án
đáng ngờ và báo lỗi, rồi làm một bài thi thử. Các mục dưới đây đi qua từng bước đó.

## 3. Cấp tài khoản và quyền (admin)

1. **Minh tạo tài khoản:** `Users → Add user`, nhập email của Linh, nhập hoặc bấm **Generate** để sinh mật khẩu tạm (14 ký tự, bỏ ký tự dễ nhầm như `0/O`, `1/l`), bấm **Copy** rồi gửi cho Linh.
2. **Cấp exam:** Minh tick các exam Linh được dùng (có nút chọn cả một hãng) rồi **Save access**. Có hiệu lực ngay.
   Một tài khoản mới **không thấy exam nào** cho tới bước này.
3. **Linh đăng nhập lần đầu:** hệ thống chỉ cho vào trang **Account** cho tới khi Linh tự đặt mật khẩu mới (tài khoản mang cờ `must_change_password`; `proxy.ts` chặn mọi trang khác).

Các việc admin khác trên trang của từng người (`/admin/users/[id]`):

| Tình huống | Làm gì | Điều xảy ra |
|---|---|---|
| Gõ nhầm email | **Change email** | Giữ nguyên dữ liệu; người đó bị đăng xuất |
| Quên mật khẩu | **Set new password** | Người đó bị đăng xuất ở mọi nơi và phải đổi lại khi đăng nhập |
| Thu hồi một exam | Bỏ tick rồi **Save access** | Người đó **thấy mất ngay** exam đó, cả ghi chú của exam đó; cấp lại thì hiện lại |
| Xoá tài khoản | **Delete account**, gõ lại email để xác nhận | **Không hoàn tác**: xoá luôn bài làm, ghi chú, đánh dấu, tiến độ, quyền |

Mọi thao tác trên được ghi vào nhật ký (**Recent admin activity** ở trang Users). Admin khác không bị sửa hay xoá từ giao diện; cờ admin chỉ
đặt tay bằng SQL một lần (xem [getting-started.md](getting-started.md) mục 3).

## 4. Hai chế độ làm bài

| | **Luyện tập** | **Thi thử** |
|---|---|---|
| Thời gian | Không giới hạn | Có đồng hồ; hạn chót do **server** giữ |
| Thấy đáp án | Ngay sau khi bấm **Check answer** (kèm giải thích) | **Sau khi nộp bài** |
| Có chấm điểm tổng, so mức đạt | Không. Chỉ "N of M correct" | Có: điểm %, **Passed / Not passed** theo `pass_percent` của exam |
| Ghi vào tiến độ | Mỗi lần kiểm tra một câu | Khi nộp bài |
| Chọn câu thế nào | Một pool hoặc một khoảng số câu | Đề đầy đủ hoặc tuỳ chỉnh (số câu, số phút, pool, xáo trộn) |
| Bao nhiêu bài cùng lúc | Bắt đầu phiên mới thì phiên luyện tập đang mở **bị đóng** | **Một bài đang chạy cho mỗi exam** (một đồng hồ thứ hai sẽ chạy ngầm không ai biết); luật này do **database** giữ (`create_attempt` có khoá theo người và exam), nên bấm đúp hay mở hai tab cũng chỉ ra một bài |

### 4.1 Luyện tập

Linh mở `/exams/SAA-C03`, ở khối luyện tập chọn **Questions to practice**:

| Lựa chọn | Lấy những câu nào |
|---|---|
| All questions | Mọi câu dùng được của exam |
| Not answered yet | Câu Linh chưa từng làm |
| Wrong last time | Câu mà lần trả lời gần nhất của Linh bị sai |
| Bookmarked | Câu Linh đã đánh dấu |
| With my notes | Câu Linh đã ghi chú |
| A range of questions | Từ câu số `From` đến câu số `To` |

Lựa chọn nào đang không có câu nào thì bị khoá. Nếu chọn xong mà **không có câu nào khớp**, phiên luyện tập cũ của Linh vẫn nguyên (phiên cũ chỉ bị đóng khi phiên mới tạo được).

Trong lúc làm, với mỗi câu Linh chọn đáp án rồi bấm **Check answer**: hệ thống chấm, hiện đáp án đúng và giải thích. Nếu bí, bấm **I don't know**
để xem đáp án mà không trả lời (câu này tính là **làm sai** và không tính vào mục tiêu ngày). Có thể **Bookmark** câu, viết **ghi chú** riêng, hoặc **Report** lỗi.

Kết thúc: "36 of 50 correct". Luyện tập không có mức đạt.

### 4.2 Thi thử

Linh chọn **Full mock exam** (ví dụ: 65 câu · 130 phút, theo mặc định của exam) hoặc **Customize** (số câu, số phút, pool, xáo trộn
thứ tự). Hộp xác nhận hỏi **Start the timed exam?** rồi mới bắt đầu.

- **Đồng hồ do server giữ.** Lúc tạo bài, DB ghi `deadline_at = bây giờ + số phút`. Đồng hồ trên màn hình chỉ để hiển thị: đóng tab hay đổi máy cũng không làm giờ chạy chậm lại.
- **Không lộ đáp án.** Chọn đáp án chỉ **lưu**, không chấm. Muốn xem đáp án phải nộp bài.
- **Cờ ôn lại:** bấm **Flag** ở câu chưa chắc. Trước khi nộp, hộp **Review before you submit** liệt kê câu chưa làm, câu thiếu lựa chọn (câu chọn nhiều) và câu đã flag, bấm để nhảy tới.
- **Nộp bài:** **Submit exam**. Hệ thống chấm cả bài một lần.
- **Cảnh báo giờ:** còn 10, 5, 1 phút; có chỉ báo nhịp độ (đang nhanh, đúng, hay chậm so với số câu đã làm).
- **Mất mạng giữa chừng:** đáp án vào hàng đợi trên trình duyệt và được gửi lại với độ trễ tăng dần (1,5 s tới tối đa 15 s); chỉ báo hiện *Saved / Saving / Not saved · retrying*.
  Rời trang khi còn đáp án chưa lưu thì trình duyệt cảnh báo.

**Chấm điểm.** Một câu **đúng khi tập đáp án Linh chọn trùng khớp hoàn toàn với tập đáp án đúng** (so hai mảng đã sắp xếp). Không có điểm từng phần: câu chọn hai đáp án mà chỉ chọn một là **sai**. Câu bỏ trống là sai.
Điểm % = số câu đúng / tổng số câu, làm tròn hai chữ số, rồi so với mức đạt.

Ví dụ: đề 65 câu, mức đạt 72%.

| Số câu đúng | Điểm | Kết quả |
|---|---|---|
| 50 | 76,92% | **Passed** |
| 46 | 70,77% | **Not passed** |

**Hết giờ.** Nếu Linh không nộp, bài vẫn được chấm khi mở dashboard hoặc trang exam lần sau (hàm `settle_expired_attempts`, **không cần lịch chạy nền**). Nộp trễ quá 5 giây sau hạn thì
bài ghi là **time expired**; điểm vẫn được tính trên các câu đã lưu.

### 4.3 Câu nhóm (HOTSPOT / DRAG DROP)

Một câu nhóm có nhiều hàng, ví dụ ba mệnh đề cần chọn Yes hoặc No:

| Hàng | Mệnh đề | Đáp án đúng |
|---|---|---|
| 1 | "Bucket S3 mặc định là công khai" | No |
| 2 | "Mã hoá phía server có thể bật cho bucket" | Yes |
| 3 | "Có thể bật versioning" | Yes |

Hệ thống chấm theo đúng quy tắc của câu thường: phải đúng **cả ba hàng** thì mới tính đúng câu. Chọn đúng hai hàng vẫn là sai.

## 5. Mục tiêu học (Study goals)

Mỗi người tự đặt trên `/dashboard`, mỗi exam một mục tiêu (tối đa 5). Hai thông tin: **Exam date** (tuỳ chọn) và **Questions per day** (1 tới 500).

Ví dụ: Linh đặt SAA-C03, ngày thi cách **30 ngày**, **20 câu mỗi ngày**. Exam có 600 câu chưa làm.

- **Đếm ngược:** còn 30 ngày.
- **Cần làm mỗi ngày:** `ceil(600 / 30) = 20` câu. Đúng bằng mục tiêu Linh đặt, nên thẻ mục tiêu ghi: *"At 20 a day you will see all 600 questions you have not answered yet before the exam."* Nếu Linh chỉ đặt 10 câu mỗi ngày thì thẻ ghi: *"To see the 600 questions you have not answered yet before the exam you need 20 a day; your target is 10."*
- **Hôm nay:** thanh tiến độ đếm số **câu khác nhau** Linh đã trả lời trong ngày. Cả luyện tập lẫn thi thử đều tính; **I don't know** thì không.
- **Chuỗi ngày (streak):** số ngày liên tiếp đạt mục tiêu.

| Ngày | Số câu | Đạt (≥ 20)? |
|---|---|---|
| Thứ Hai | 25 | Có |
| Thứ Ba | 22 | Có |
| Thứ Tư (hôm nay, mới làm 8 câu) | 8 | Chưa |

Chuỗi hiện tại là **2**: hôm nay chưa kết thúc nên chưa làm đứt chuỗi, hệ thống đếm lùi từ hôm qua. Linh làm thêm 12 câu thì thành **3**.
Nếu hết ngày thứ Tư mà vẫn chỉ 8 câu, sáng thứ Năm chuỗi về **0**.

Những điều cần biết:
- Ngày "hôm nay" tính theo **múi giờ** của mục tiêu, lấy từ trình duyệt lúc lưu. Đi sang múi giờ khác thì mở **Edit** rồi **Save goal** để cập nhật.
- Chuỗi **không được lưu**, mà tính lại mỗi lần mở dashboard từ các câu trả lời. Vì vậy sửa số câu mỗi ngày là **chấm lại cả quá khứ**; xoá mục tiêu rồi đặt lại thì chuỗi trở lại (câu trả lời không bị xoá).
- Người chưa được cấp exam nào thì không thấy khối này. Chi tiết cách tính: [data-model.md](data-model.md) mục 7.

## 6. Đánh dấu và ghi chú

- **Luyện lại câu sai:** chọn pool **Wrong last time** (cả ở luyện tập lẫn thi thử tuỳ chỉnh). Câu vào danh sách khi lần trả lời gần nhất bị sai, kể cả bấm **I don't know**, và **ra khỏi danh sách** khi lần sau làm đúng. Ở thi thử, chỉ câu có trả lời mà sai mới tính; câu bỏ trống thì không.
- **Bookmark** một câu để gom lại; sau đó chọn pool **Bookmarked** để luyện lại đúng các câu đó.
- **Ghi chú** riêng cho từng câu (tối đa 5.000 ký tự). Pool **With my notes** luyện lại những câu có ghi chú.
- Trang **My notes** (`/notes`) gom ghi chú **theo exam**: trước hết một thẻ cho mỗi exam (số ghi chú, lần sửa gần nhất), bấm vào để xem ghi chú của exam đó theo thứ tự câu hỏi, 20 ghi chú mỗi trang.
- Mở lại một câu từ ghi chú (`/questions/[id]`) thì thấy cả đáp án, nhưng **chỉ khi người đó có ghi chú trên câu ấy và còn quyền với exam**.
- Ghi chú và đánh dấu của một exam **biến mất khỏi tầm nhìn** khi admin thu hồi quyền exam, và hiện lại khi được cấp lại.

## 7. Báo lỗi câu hỏi: từ người học đến admin rồi quay lại

Dữ liệu đề đến từ nguồn bên ngoài nên có câu sai. Luồng sửa:

1. **Linh báo lỗi.** Làm câu 17, thấy đáp án "đúng" lạ, bấm **Report** và chọn loại lỗi, ví dụ *The correct answer is wrong* (ghi chú ≤ 1.000 ký tự). Hệ thống tự ghi kèm đáp án Linh đã chọn và phiên bản của câu lúc báo; Linh không thể giả mạo hai thứ này.
2. **Admin thấy badge** ở mục **Reports** trong menu. Minh mở `/admin/reports`, chọn câu: thấy câu hỏi, **đáp án đúng**, giải thích, và từng report (loại lỗi, ghi chú, người báo, đáp án họ chọn).
3. **Sửa:** Minh bấm **Edit question**, sửa đề, lựa chọn, đáp án đúng hoặc giải thích (có xem trước Markdown), rồi lưu. Admin cũng thấy liên kết "Edit this question" ngay trong màn làm bài. Luật kiểm tra giống hệt lúc import nên câu lưu xong luôn hiển thị được.
4. **Đóng report:** **Mark as resolved** (hoặc **Dismiss** nếu báo sai), kèm ô **Note to the reporters** (tuỳ chọn). *Đừng ghi đáp án vào ghi chú*: người khác có thể gặp lại câu này trong bài thi.
5. **Linh nhận phản hồi** ở mục **My reports** (badge số phản hồi chưa đọc, nhãn "New"). Hệ thống không gửi email.

Quy tắc đáng nhớ:

| Quy tắc | Lý do |
|---|---|
| Mỗi người chỉ có **một report mở cho mỗi câu**; báo lại là sửa report cũ | Tránh báo trùng |
| Tối đa **30 report mới mỗi ngày** cho một người | Chống spam |
| Khi bài thi thử còn đang chạy, **không báo được** "đáp án sai" hay "giải thích sai" (chỉ báo lỗi đề, lựa chọn, chính tả, ảnh) | Lúc đó người học chưa thấy đáp án để mà đánh giá, và tránh lộ đáp án qua báo lỗi |
| Report cũ của câu đã sửa hiện nhãn "Question edited since" | Admin biết có cần xem lại không |

**Sửa nhầm thì khôi phục.** Mỗi lần sửa được lưu lại (`/admin/questions/[id]/history`): xem **trước / sau** từng phần đã đổi, bấm **Restore the version before this edit** để quay về. Khôi phục cũng là một lần sửa mới nên có thể hoàn tác tiếp.
Bài **đã nộp** giữ nguyên điểm cũ; bài đang làm dở sẽ chấm theo đáp án mới.

## 8. Nạp đề và câu bị ẩn

Chủ dự án nạp đề bằng script từ file JSON (file nằm ngoài git). Ví dụ một file có 100 câu:

| Việc | Kết quả |
|---|---|
| 97 câu hợp lệ | Hiện cho người học |
| 3 câu lỗi (một câu chỉ có 1 lựa chọn, một câu không có đáp án, một câu đáp án nằm ngoài lựa chọn) | Vẫn được lưu nhưng **ẩn** (`needs_review`) và vào hàng đợi **Needs review** của admin, mỗi dòng nêu lý do bằng đúng chữ của import |
| Tuần sau file mới bỏ mất 1 câu | Câu đó **ẩn** (`is_active = false`), không xoá, để giữ lịch sử làm bài |
| Nạp lại file y nguyên | Không ghi gì thêm (so băm nội dung `content_hash`): nạp bao nhiêu lần cũng ra cùng kết quả |
| Minh đã sửa tay một câu trong app | Import **bỏ qua** câu đó và in "kept N edited in the app"; file gốc không tự đổi |

Minh vào tab **Needs review**, mở câu lỗi bằng **Edit question**, sửa cho hợp lệ rồi lưu: câu hiện lại cho người học và số câu của exam tăng theo.
Số "câu dùng được" của một exam luôn **không tính câu bị ẩn**; khi tạo bài thi thử, số câu mặc định là số nhỏ hơn giữa mặc định của đề và số câu dùng được.

## 9. Ai thấy gì, đáp án lộ khi nào

| Dữ liệu | Khách (chưa đăng nhập) | Người học | Admin |
|---|---|---|---|
| Danh mục exam (tên, mã, số câu, logo) | Thấy | Thấy | Thấy |
| Nội dung câu hỏi | Không | Chỉ exam được cấp | Mọi exam |
| **Đáp án đúng và giải thích** | Không | Chỉ qua các hàm có kiểm tra (xem dưới) | Có, trong màn sửa câu |
| Bài làm, ghi chú, đánh dấu | Không | Chỉ của chính mình | Chỉ của chính mình |

Đáp án đúng **không bao giờ** nằm trong dữ liệu mà trình duyệt đọc trực tiếp. Người học chỉ nhận được nó qua ba cách, đều do DB kiểm tra:

1. Luyện tập: sau khi bấm **Check answer** (hoặc **I don't know**).
2. Thi thử: sau khi nộp bài.
3. Xem lại một câu từ ghi chú, khi người đó có ghi chú trên câu ấy.

Vì quy tắc nằm ở database nên dù ai gọi thẳng API bằng khoá công khai cũng không vượt được. Chi tiết và cách kiểm chứng: [security.md](security.md).

## 10. Tình huống thường gặp

| Tình huống | Điều xảy ra |
|---|---|
| Linh đóng tab giữa chừng bài thi thử | Bài vẫn chạy; mở lại thì tiếp tục từ câu đang làm. Hết giờ mà chưa nộp thì tự chấm khi mở dashboard hoặc trang exam |
| Linh mở một bài thi thử đã quá hạn | Hệ thống tự chấm rồi chuyển sang trang kết quả |
| Linh muốn thi lại | Bắt đầu một bài mới. Mỗi exam chỉ có **một bài thi thử đang chạy** tại một thời điểm; muốn bỏ bài đang chạy thì huỷ (không chấm, không ghi tiến độ) |
| Admin thu hồi exam của Linh khi Linh đang làm bài | Linh mất quyền ngay; các hàm làm bài kiểm tra lại quyền ở mỗi lần gọi |
| Admin sửa đáp án của một câu mà Linh đã nộp bài từ trước | Điểm đã nộp **giữ nguyên** |
| Linh đổi trình duyệt hoặc máy | Cỡ chữ, giao diện Sáng/Tối, đáp án đã gạch lưu **theo từng trình duyệt**, không theo tài khoản; bài làm, ghi chú, mục tiêu thì theo tài khoản |
| Câu hỏi có ảnh bị lỗi 404 | Dùng **Report** loại *An image is missing or unreadable* |

## 11. Đọc tiếp

| Bạn muốn biết | Đọc |
|---|---|
| Các thành phần và luồng request, cách màn làm bài giữ đáp án không mất | [architecture.md](architecture.md) |
| Bảng, hàm RPC, mô hình câu hỏi, cách tính mục tiêu | [data-model.md](data-model.md) |
| Vì sao đáp án không lộ, test tấn công | [security.md](security.md) |
| Cài đặt và chạy ở máy cá nhân | [getting-started.md](getting-started.md) |
| Deploy, nạp đề, tài khoản, xử lý report, sao lưu | [operations.md](operations.md) |
| Kiểm thử và các bẫy khi sửa code | [development.md](development.md) |
| Số đo tốc độ và cách tối ưu | [performance.md](performance.md) |
