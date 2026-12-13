# NOVA AI — Multi-model V1
Website HTML/CSS/JS, tối đa 12 model, Gemini + Groq + OpenRouter, tự động fallback và lưu lịch sử cục bộ.
## GitHub Pages
Settings → Pages → Deploy from a branch → main → /docs → Save. Website dự kiến https://mamaconma.github.io/NOVA-AI/ (chỉ hoạt động sau deploy).
## Backend
Tạo Cloudflare Worker tại https://dash.cloudflare.com/; Edit code, dán worker/index.mjs, Deploy. Settings → Variables and Secrets: APP_TOKEN (secret ngẫu nhiên ít nhất 32 ký tự), GEMINI_KEY (https://aistudio.google.com/apikey), GROQ_KEY (https://console.groq.com/keys), OPENROUTER_KEY (https://openrouter.ai/keys), ALLOWED_ORIGIN (text: https://mamaconma.github.io), GEMINI_MODELS (text: tối đa 2 ID Gemini có free tier, cách nhau dấu phẩy; xem https://ai.google.dev/gemini-api/docs/pricing). Chỉ cần ít nhất một key để dùng. Không đưa key lên GitHub; không bật billing nếu muốn chỉ dùng free. Nhập URL Worker HTTPS gốc và APP_TOKEN trong website.
## Hoạt động
12 lựa chọn không phải 12 quota độc lập. Gemini/Groq/OpenRouter có thể hết quota; chuyển sang nhà cung cấp khác, không đổi tài khoản để né giới hạn. OpenRouter chọn model :free có giá prompt/completion bằng 0, thêm free router. Quota và model thay đổi theo thời gian. Lịch sử nguyên văn lưu localStorage; tóm tắt AI và tin gần nhất bàn giao sang model khác. Tóm tắt có thể bỏ sót chi tiết. Sao lưu JSON thường xuyên. Chat được gửi sang nhà cung cấp khác khi fallback. Không gửi dữ liệu nhạy cảm nếu không chấp nhận chính sách của họ. Token chỉ lưu trong phiên trình duyệt. V1 chỉ text chat, chưa có web search hoặc upload file. Chưa xác thực API thật.
## Test
npm test
