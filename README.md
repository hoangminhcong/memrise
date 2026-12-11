# Vườn Từ

Ứng dụng học từ vựng Anh – Việt cho từng tài khoản. React hiển thị thư viện khóa học, chậu cây và buổi học. Spring Boot MVC xử lý phiên đăng nhập, khóa học, tiến độ và âm thanh. PostgreSQL lưu dữ liệu trong schema riêng `vuontu`. Mật khẩu tài khoản được băm bằng PBKDF2. Backend kiểm tra chủ sở hữu khi đọc hoặc ghi từng chậu.

## Chạy trên Windows

Cần Node.js 22.12 trở lên, JDK 17 trở lên, Maven 3.9 và Python có pip. Máy đã chuẩn bị có thể dùng JDK và Maven trong thư mục tạm. Trên máy khác hãy đặt Maven trong PATH và cấu hình JAVA_HOME.

1. Đặt mật khẩu PostgreSQL trong file `.env` ở gốc dự án. Có thể sao chép `.env.example` để đổi cơ sở dữ liệu. JDBC nhận mật khẩu riêng qua `DB_PASSWORD`, kể cả mật khẩu có ký tự @.
2. Từ thư mục dự án chạy `powershell -ExecutionPolicy Bypass -File .\Start.ps1`. Script build React, đóng gói giao diện vào JAR và chạy Spring Boot. Dùng Ctrl+C để dừng.
3. Mở [Vườn Từ trên localhost](http://127.0.0.1:8188). Đăng ký, tạo khóa học, tạo chậu cây rồi thêm từ. Nút **Thêm 5 từ mẫu** dùng nhóm từ trong hai file HTML gốc.

## Chế độ học

- **Học bình thường** chia từ theo thứ tự nhập thành nhóm 5. Nhóm cuối có thể có 1–4 từ. Round 1 giới thiệu theo cặp, tăng từ cấp 0 lên 3 và nạp từ mới dần. Round 2 xáo thứ tự, xoay tối đa 4 từ, bổ sung từ kế khi có từ đạt cấp 6. Câu cuối mỗi từ yêu cầu gõ tiếng Anh.
- Bộ chọn ưu tiên từ đủ khoảng cách lượt. Sau đáp án đúng, khoảng cách mục tiêu là 3 lượt. Sau đáp án sai hoặc thẻ giới thiệu, khoảng cách là 2. Khi còn quá ít từ, bộ chọn dùng từ lâu nhất chưa xuất hiện. Trả lời sai mở thẻ chữa bài và giữ cấp.
- Trong chế độ học bình thường, màn hình giữ phản hồi 1,3 giây sau mỗi đáp án. Thẻ giới thiệu và thẻ chữa bài chờ Enter hoặc nút Tiếp tục. Có phím 1–4 để chọn và Ctrl+R để nghe lại.
- **Speed Review** xáo các từ trong chậu, đếm ngược 3–2–1, cho khoảng 6 giây mỗi câu và 3 tim. Một đáp án sai hoặc hết giờ mất 1 tim. Sau khi trả lời hoặc hết giờ, thanh thời gian đầy lại trong 0,65 giây. Câu tiếp theo xuất hiện sau 1,3 giây. Mỗi đáp án đúng được 200 điểm. Phiên kết thúc khi hết từ hoặc hết tim.
- Khi bắt đầu học, trình duyệt tải trước âm thanh của nhóm từ hiện tại. Trong Speed Review, danh sách tải là các từ trong chậu. Từ tiếng Anh kèm IPA, nghĩa tiếng Việt kèm từ loại. Khi một mục thiếu từ loại, app tra các từ loại có trong [Princeton WordNet](https://wordnet.princeton.edu/).
- App lưu lượt học thường trên trình duyệt theo tài khoản và chậu. Khi xong từng round, app ghi cấp 3 hoặc 6 lên PostgreSQL. Đăng nhập từ thiết bị khác tiếp tục từ mốc round gần nhất. Kỷ lục Speed Review lưu riêng cho từng chậu.
- Python edge-tts phát giọng en-US-JennyNeural qua IPv4. Lần tạo đầu cần mạng. Các file MP3 đã tạo nằm trong `.local/audio` và được dùng lại qua API có kiểm tra phiên đăng nhập.

## Nhập từ vựng từ ảnh

Trong chậu, chọn **Nhập từ bằng AI** và chọn ảnh JPG, PNG hoặc WebP. Trình duyệt nhận ảnh tối đa 24 MB, thu nhỏ cạnh dài xuống tối đa 1.600 pixel và gửi tối đa 8 MB. Khi quét ảnh hoặc dán dòng `fast = quick = rapid : nhanh`, app tạo một mục với từ chính **fast**, hai từ đồng nghĩa **quick, rapid** và nghĩa **nhanh**.

Khi quét ảnh, dán danh sách hoặc gõ tay, ô **Phiên âm (IPA)** tự điền theo từ tiếng Anh. Backend tra từ điển Anh–Mỹ đóng gói trong app và lưu phiên âm cùng từ. Bạn có thể sửa trước khi lưu. Với cụm từ, app tra cả cụm trước rồi mới ghép cách đọc từng từ nếu cần. Từ chưa tra được có thể để trống. Dữ liệu phiên âm lấy từ [ipa-dict en_US](https://github.com/open-dict-data/ipa-dict/blob/972cd67dd5f96bc5660e28070cde26e3928abcd7/data/en_US.txt).

Trên Render, mở dịch vụ backend **memrise → Environment**, thêm `GROQ_API_KEYS` rồi chọn **Save and deploy**. Một khóa có thể đặt trong `GROQ_API_KEY`. Nếu có nhiều khóa, phân cách bằng dấu phẩy. Backend cũng đọc secret file `/etc/secrets/GROQ_API_KEYS` hoặc `/etc/secrets/.env`. Khi chạy trên máy, đặt khóa trong `.env` ở gốc dự án.

Mặc định backend quét bằng Groq Vision trước. Nếu Groq gặp lỗi dịch vụ và có `GEMINI_API_KEYS` hoặc `GEMINI_API_KEY`, backend thử Gemini. Nếu đã đặt `AI_PRIMARY_PROVIDER=gemini`, sau lỗi dịch vụ của mô hình Gemini đầu tiên, backend thử Groq trước các mô hình Gemini còn lại. Có thể chọn mô hình qua `GROQ_VISION_MODEL` và `GEMINI_MODEL`. Khi quét thất bại, giao diện giữ ảnh để thử lại và báo nếu backend thiếu khóa Groq. Kết quả quét thành công được nhớ tối đa 30 phút theo tài khoản và nội dung ảnh.

## Cấu trúc MVC và phát triển

- `frontend/src/main.jsx` và `Study.jsx` là các view React. `learning.js` điều phối từng lượt ngay trên trình duyệt để phản hồi đúng nhịp khi độ trễ mạng thay đổi.
- `backend/src/main/java/vn/vuontu/controller` nhận HTTP, `model` định nghĩa dữ liệu, `service` xử lý nghiệp vụ và truy cập PostgreSQL qua JdbcTemplate. SQL khởi tạo nằm trong `backend/src/main/resources/schema.sql`.
- `audio/speak.py` nhận văn bản qua stdin và ghi MP3 vào file backend chỉ định. Có thể đặt `TTS_PYTHON`, `TTS_SCRIPT` và `TTS_CACHE` để đổi đường dẫn.
- Khi Spring Boot đang chạy, dùng `npm --prefix frontend run dev` để mở Vite với hot reload trên cổng 5173. Vite chuyển các yêu cầu /api đến Spring Boot trên cổng 8188.
- Chạy `npm --prefix frontend test` để kiểm tra bộ chọn câu, tiến độ, trường hợp sai, hết giờ và nhóm cuối dưới 5 từ.
"# memrise" 
