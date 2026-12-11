# udemy-filtered-quiz

Trang web tĩnh (triển khai trên GitHub Pages) để ôn các đề Udemy theo chứng chỉ, theo đề, và theo **loại kiến thức (tag)**. UI tiếng Việt.

## Cấu trúc
Trang đọc **trực tiếp file JSON gốc** bằng `fetch()` (không còn `build.py`/`data.js`). Dùng được trên GitHub Pages hoặc server http bất kỳ; mở bằng `file://` sẽ bị trình duyệt chặn.
- `certs.json`: danh sách thư mục chứng chỉ, vd `["ccdv-f"]`.
- `<cert>/` (vd `ccdv-f/`):
  - `1.json`, `2.json`, ...: file JSON gốc của Udemy (`results[]`), mỗi file là một đề.
  - `config.json`: `name`, `title`, `description`, `files` (danh sách file đề, theo thứ tự), `tags[]` (`key`, `name`, `description`, `color`), tuỳ chọn `exams` (đổi tên đề, vd `{"1": "Practice 1"}`).
  - `tags.json`: `{"<id câu hỏi>": "<tag key>"}` hoặc giá trị là mảng nhiều key. Câu không có tag vào nhóm "Chưa phân loại".
  - `index.json`: chỉ mục nhẹ `{"<stem đề>": [<id câu>, ...]}` do `build-index.js` sinh ra, giúp `cert.html` chỉ tải metadata và `quiz.html`/`result.html` chỉ tải các file đề cần dùng.
- `build-index.js`: script Node.js sinh `<cert>/index.json` (`node build-index.js` hoặc `node build-index.js <cert>`).
- `index.html`, `cert.html`, `quiz.html`, `result.html`, `style.css`, `js/` (`common.js`, `resizer.js`, `home.js`, `cert.js`, `quiz.js`, `result.js`): giao diện đa trang HTML tĩnh. Đề của một chứng chỉ chỉ được tải khi mở chứng chỉ đó.

## Thêm chứng chỉ mới
1. Tạo thư mục mới, bỏ các file đề vào.
2. Viết `config.json` với `files` và các mục kiến thức do người dùng chỉ định (mẫu: `ccdv-f/config.json`).
3. Thêm tên thư mục vào `certs.json`.
4. Tạo `tags.json`: phân loại từng câu vào đúng một tag (đọc nội dung câu hỏi và đáp án, không dùng keyword script). Có thể dùng sub-agent chạy song song, mỗi agent một đề.
5. Chạy `node build-index.js <cert>` (hoặc `node build-index.js`) để sinh `<cert>/index.json`.

## ccdv-f
CCDV-F là chứng chỉ của Claude. 6 đề, 70 câu mỗi đề, tổng 420 câu (343 chọn 1, 77 chọn 2). Bốn tag lấy từ các mục của prep course:
- `prompting-agents-tools`: Production-Grade Prompting, Agents & Tool Use (214 câu)
- `claude-code-mcp`: Claude Code, MCP & Integration (81)
- `prod-eng-evals-security`: Production Engineering, Evals & Security (107)
- `accelerators-ip`: Accelerators & IP Contribution (18)

Tag do sub-agent gán tự động, chưa được người duyệt từng câu. Trường `section` gốc của Udemy (8 domain thi) khác với 4 tag này; `section` vẫn được hiển thị ở đầu mỗi câu.

## ccar-f
CCAR-F là chứng chỉ Claude Certified Architect – Foundations. 6 đề, 60 câu mỗi đề, tổng 360 câu (324 chọn 1, 36 chọn nhiều). Năm tag lấy từ các khoá học do người dùng chỉ định (2 khoá GCP và Amazon Bedrock không có câu hỏi tương ứng nên đã bỏ):
- `ai-fluency`: AI Fluency: Framework & Foundations (48 câu)
- `claude-api`: Building with the Claude API (169 câu)
- `claude-code`: Claude Code in Action (94 câu)
- `claude-101`: Claude 101 (23 câu)
- `mcp`: Introduction to Model Context Protocol (26 câu)

Tag do 6 sub-agent song song (mỗi agent 1 đề) đọc toàn bộ câu hỏi, đáp án và giải thích để phân loại, sau đó đối soát chéo giữa các đề; chưa được người duyệt từng câu. Trường `section` gốc của Udemy (5 domain thi) khác với 5 tag này; `section` vẫn được hiển thị ở đầu mỗi câu.

## Ghi chú kỹ thuật
- Lịch sử làm bài và tuỳ chọn lưu trong `localStorage` (khoá `udemy-quiz-v1`).
- Phiên làm bài và kết quả từng lượt lưu gọn trong `localStorage` theo khoá `udemy-quiz-s:<sid>` (chỉ lưu danh sách ID câu hỏi, tự dọn còn tối đa 20 phiên gần nhất) để giữ trạng thái khi chuyển giữa các file HTML, tải lại trang, hoặc bấm Back/Forward.
- Ảnh trong câu hỏi là URL từ xa của Udemy, cần mạng.
- Chưa test được bằng công cụ tự động (pane xem trước chặn file local, không chạy được server cục bộ); nên kiểm tra tay sau khi sửa `js/`.
