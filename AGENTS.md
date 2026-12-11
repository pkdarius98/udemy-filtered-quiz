# AGENTS.md — udemy-filtered-quiz

## Tổng quan
Trang web tĩnh (triển khai trên GitHub Pages) dùng để ôn luyện các đề thi chứng chỉ Udemy theo chứng chỉ, theo đề và theo **loại kiến thức (tag)**. Toàn bộ giao diện bằng tiếng Việt, dùng HTML/CSS/JavaScript thuần (ES modules, không có bước build).

Trang đọc **trực tiếp file JSON gốc** bằng `fetch()`. Bắt buộc phục vụ qua HTTP(S) (GitHub Pages hoặc `python3 -m http.server`); mở trực tiếp qua `file://` sẽ bị trình duyệt chặn CORS.

## Cấu trúc dự án
- `index.html` + `js/home.js`: Trang chủ, liệt kê các chứng chỉ từ `certs.json` và tiến độ đã làm.
- `cert.html` + `js/cert.js`: Trang chọn loại kiến thức (tag), chọn đề và tuỳ chọn (`cert.html?cert=<id>`).
- `quiz.html` + `js/quiz.js`: Trang làm bài 3 cột (bản đồ câu, nội dung câu hỏi, bảng giải thích), hỗ trợ chế độ luyện tập / thi thử, tạm dừng và đếm giờ (`quiz.html?cert=<id>&s=<sid>`).
- `result.html` + `js/result.js`: Trang xem điểm, thống kê theo tag, lọc câu sai / đánh dấu và làm lại câu sai (`result.html?cert=<id>&s=<sid>`).
- `js/common.js`: Module dùng chung — đọc/ghi `localStorage`, quản lý phiên làm bài, tải JSON chứng chỉ, helper tag/HTML/URL.
- `js/resizer.js`: Module kéo giãn 3 cột (`--side-w`, `--exp-w`) và lưu vào `localStorage`.
- `style.css`: Stylesheet dùng chung cho cả 4 trang.
- `certs.json`: Danh sách thư mục chứng chỉ, vd `["ccdv-f", "ccar-f"]`.
- `<cert>/`: Thư mục dữ liệu của từng chứng chỉ:
  - `1.json`, `2.json`, ...: File JSON gốc của Udemy (`results[]`), mỗi file là một đề.
  - `config.json`: `name`, `title`, `description`, `files` (danh sách file đề theo thứ tự), `tags[]` (`key`, `name`, `description`, `color`), tuỳ chọn `exams` (đổi tên đề, vd `{"1": "Practice 1"}`).
  - `tags.json`: `{"<id câu hỏi>": "<tag key>"}` hoặc giá trị là mảng nhiều key. Câu không có tag vào nhóm `"Chưa phân loại"`.
  - `index.json`: Chỉ mục nhẹ `{"<tên file đề không đuôi>": [<id câu hỏi>, ...]}` do `build-index.js` sinh ra, giúp `cert.html` không phải tải toàn bộ file đề và `quiz.html`/`result.html` chỉ tải đúng các file đề có trong phiên.
- `build-index.js`: Script Node.js sinh `<cert>/index.json` cho toàn bộ hoặc từng chứng chỉ.
- `start.sh`: Script khởi chạy server HTTP cục bộ (`python -m http.server`).
- `CLAUDE.md`: Tài liệu mô tả dự án tương ứng cho Claude.

## Quy ước kỹ thuật quan trọng
1. **Không dùng leading `/` trong URL hoặc `fetch()`**: GitHub Pages phục vụ repo dưới subpath `/<repo>/`, nên mọi đường dẫn phải là tương đối (`cert.html?cert=...`, `js/common.js`, `certs.json`).
2. **Lưu trữ `localStorage`**:
   - `udemy-quiz-v1`: Lưu lịch sử trả lời (`hist`), tuỳ chọn lọc/đề (`prefs`), độ rộng cột (`cols`), `runs`.
   - `udemy-quiz-s:<sid>`: Lưu trạng thái từng phiên làm bài và kết quả. Chỉ lưu danh sách `itemIds` và mảng trạng thái (`ans`, `checked`, `flag`, `paused`, `done`, `elapsed`, ...), **không** lưu nội dung HTML câu hỏi để tránh tràn quota. Tự động dọn tối đa 20 phiên gần nhất (`MAX_SESSIONS = 20`) và hydrate lại từ dữ liệu chứng chỉ khi mở trang.
   - Lưu ý: yêu cầu `q.id` trong phạm vi một chứng chỉ là duy nhất giữa các file đề.
3. **Điều hướng & lịch sử trình duyệt**:
   - Khi nộp bài trong `quiz.js`, dùng `location.replace(resultUrl(...))` để thay thế `quiz.html` khỏi history stack; nhờ đó bấm **Back** từ `result.html` sẽ quay thẳng về `cert.html`.
   - Khi bấm **Back** từ `quiz.html` (chưa nộp), trình duyệt quay về `cert.html` và giữ nguyên phiên trong `localStorage` để **Forward** khôi phục lại được.
   - Dùng sự kiện `pageshow` (`e.persisted`) kết hợp `reloadStore()` ở `home.js`, `cert.js`, `quiz.js`, `result.js` để cập nhật số liệu mới nhất khi trình duyệt khôi phục trang từ bfcache.

## Chứng chỉ hiện có
- **`ccdv-f`**: Claude Certified Developer – Foundations (6 đề × 70 câu = 420 câu; 4 tag: `prompting-agents-tools`, `claude-code-mcp`, `prod-eng-evals-security`, `accelerators-ip`).
- **`ccar-f`**: Claude Certified Architect – Foundations (6 đề × 60 câu = 360 câu; 5 tag: `ai-fluency`, `claude-api`, `claude-code`, `claude-101`, `mcp`).

## Thêm chứng chỉ mới
1. Tạo thư mục `<cert>/` và chép các file đề JSON gốc vào.
2. Tạo `<cert>/config.json` với `files` và danh sách `tags` (tham khảo `ccdv-f/config.json`).
3. Thêm tên thư mục vào `certs.json`.
4. Tạo `<cert>/tags.json` phân loại từng câu hỏi theo `id` (đọc nội dung câu hỏi và đáp án, không dùng script match từ khoá đơn thuần).
5. Chạy `node build-index.js <cert>` (hoặc `node build-index.js`) để sinh `<cert>/index.json`.

## Kiểm thử nhanh
- Kiểm tra cú pháp ES modules:
  ```bash
  node --check js/common.js js/resizer.js js/home.js js/cert.js js/quiz.js js/result.js
  ```
- Chạy thử cục bộ:
  ```bash
  python3 -m http.server 8000 --bind 127.0.0.1
  ```
  Sau đó mở `http://127.0.0.1:8000/index.html` trên trình duyệt.
