# NOVA AI

Website AI đa mô hình: Gemini, Groq, OpenRouter. Mã nguồn giao diện ở `docs/`, backend Cloudflare Worker ở `worker/`. Không commit API key hoặc dữ liệu chat.

Hướng dẫn: Settings → Pages → Deploy from a branch → main → /docs. Backend: tạo Cloudflare Worker từ `worker/index.mjs`; thêm secrets APP_TOKEN, GEMINI_KEY, GROQ_KEY, OPENROUTER_KEY; biến ALLOWED_ORIGIN=https://mamaconma.github.io, GEMINI_MODELS gồm tối đa 2 ID Gemini có free tier. Dùng ít nhất một key hợp lệ. Mở website, nhập URL Worker HTTPS và APP_TOKEN. Không bật billing nếu chỉ dùng miễn phí. Hạn mức không vô hạn; fallback sang nhà cung cấp khác, không đổi tài khoản để né quota. Lịch sử lưu trên thiết bị, xuất backup JSON; tóm tắt có thể bỏ sót chi tiết.
