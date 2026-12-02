# Tiệm Cuộn Len (`tiemcuonlen.shop`)

Ứng dụng thương mại điện tử đa nền tảng (**Web, iOS, Android**) dành cho cửa hàng quà tặng thủ công **Tiệm Cuộn Len** — chuyên sản phẩm **Len đan móc** & **Hoa / Phụ kiện Kẽm nhung** đặt làm theo yêu cầu.

- **Website đang hoạt động:** [https://www.tiemcuonlen.shop](https://www.tiemcuonlen.shop)
- **Kho media CDN (Cloudflare R2):** `https://media.tiemcuonlen.shop`
- **Nền tảng chính:** Expo SDK 54 (`React Native 0.81` + `React 19` + `TypeScript 5.9`), Expo Router v6, Vercel Serverless Functions, Supabase (`PostgreSQL` + `Auth` + `Realtime` + `RLS`), Cloudflare R2 & WAF, SePay VietQR và Goship / SPX Express.

---

## Tính năng nổi bật

### 1. Trải nghiệm mua sắm (Khách hàng)
- **Giao diện Editorial Boutique (Desktop & Mobile):** Phân tách trực quan 2 dòng sản phẩm **Đồ Len thủ công** và **Kẽm nhung**, bộ lọc danh mục động, tìm kiếm tức thời và sắp xếp thông minh.
- **Sản phẩm ghim nổi bật:** Các mẫu ưu tiên được chủ tiệm ghim hiển thị ngay đầu mục **Tất cả sản phẩm** kèm huy hiệu nhận diện.
- **Đánh giá & Lượt bán thực tế (`src/utils/productMetrics.ts`):** Đồng bộ chính xác số sao, danh sách đánh giá khách đã mua và lượt bán thật giữa Thẻ sản phẩm, Trang chi tiết và Trang đơn hàng.
- **Tự ghép Combo 2 mẫu (`ComboStudioLiveView`):** Chọn tự do 2 mẫu/phân loại trên cùng khung xem trước, tự động tính giá gói động theo đúng giá lẻ từng phân loại và chống áp chồng mã giảm giá.
- **Set Quà Tặng Đặc Biệt (`VintageGiftCardPreview`):** Tuỳ chọn hộp quà + thiệp viết tay có khung xem trước nội dung lời chúc ngay trên trang sản phẩm và giỏ hàng.
- **Freeship 0₫ & Hệ thống Voucher độc quyền:** Miễn phí vận chuyển toàn quốc cho mọi đơn hàng; hỗ trợ mã ưu đãi cá nhân hoá gắn cứng 1-1 theo tài khoản bằng chữ ký `HMAC-SHA256` (nhiệm vụ quay Video/Story khui hàng, Follow & Share Fanpage, mã tri ân tự động khi hoàn thành đơn).
- **Địa chỉ hành chính Việt Nam 3 cấp (`useAutoLocation.ts`):** Tự động gợi ý Tỉnh/Thành — Quận/Huyện — Phường/Xã qua GPS/IP với nhiều nguồn dự phòng (`api-bdc.io`, `photon.komoot.io`, `provinces.open-api.vn`, `ipwho.is`).
- **Thanh toán COD & VietQR tự động (SePay):** Sinh mã VietQR chuẩn số tiền & nội dung đơn; Webhook SePay tự động đối chiếu giao dịch và xác nhận thanh toán không cần duyệt tay.
- **Theo dõi đơn hàng & Lộ trình SPX (`ShopeeDeliveryRouteMap.tsx`):** Cập nhật tiến độ đan thủ công, đồng bộ hành trình bưu cục SPX theo thời gian thực và cho phép khách vãng lai tra cứu đơn bằng SĐT.
- **Chat trực tuyến gửi kèm sản phẩm & ảnh mẫu (`ShopChatWidget.tsx`):** Khách có thể đính kèm sản phẩm có sẵn (`+ SP`) hoặc **gửi tối đa 3 ảnh mẫu bên ngoài** (chọn ảnh/chụp ảnh trên điện thoại, dán `Ctrl+V` trên máy tính) để nhờ shop đan theo yêu cầu, kèm thông báo chuông & email khi shop trả lời.
- **Chia sẻ mạng xã hội chuẩn OpenGraph (`ShareModal.tsx`):** Tự động hiển thị đúng ảnh, tên và giá của từng sản phẩm/phân loại khi chia sẻ lên Facebook, Zalo, Messenger, Threads, TikTok.

### 2. Quản trị cửa hàng & Vận hành (Admin)
- **Product Studio (`ProductStudioForm.tsx`):** Tạo/chỉnh sửa sản phẩm nhiều màu sắc & phụ kiện, kiểm tra Magic Bytes 2 lớp, chuẩn hoá ảnh vuông Ultra-HD `1440×1440`, đẩy thẳng lên **Cloudflare R2** (chính sách *Zero-Base64* trong Supabase) và tự lưu nháp vào `IndexedDB`.
- **Quản lý kho, danh mục & ghim sản phẩm (`/manage-products`):** Ghim/bỏ ghim sản phẩm 1 chạm và sắp xếp thứ tự `#1, #2, #3...` ngay trên Trang chủ hoặc trong Kho sản phẩm; tuỳ biến thêm/xoá danh mục động; nhập CSV/JSON khôi phục dữ liệu.
- **Quản lý đơn hàng & Lên đơn Goship/SPX (`/orders`, `/orders/[id]`):**
  - Chuyển trạng thái đơn, khoá an toàn không cho lên đơn thu hộ `0₫` khi đơn chuyển khoản chưa nhận tiền (`pending_payment`).
  - Báo giá cước Goship theo khối lượng (`200g`) & kích thước kiện `D×R×C` (`10×10×8 cm`, tự tính cân quy đổi), tạo/huỷ/gỡ vận đơn 1 chạm, đồng bộ tự động mã SPX & xuất CSV/nhãn mẫu.
- **Hộp thư CSKH & Duyệt thưởng Voucher (`ShopChatWidget.tsx`):** Nhận tin nhắn & ảnh mẫu thời gian thực, trả lời kèm ảnh bảng màu/thành phẩm, xem phóng to HD và bấm duyệt cấp mã Voucher riêng 1 chạm ngay trong khung chat.
- **Phản hồi đánh giá thật:** Chủ tiệm phản hồi trực tiếp hoặc xoá đánh giá vi phạm trên từng sản phẩm và trang chủ.
- **Trung tâm Bảo mật & Hồ sơ khách truy cập (`/privacy`):** Ghép hành trình khách thật (sản phẩm đã xem, giỏ hàng, bước thanh toán), tự lọc lưu lượng Bot/Crawler & Admin, quản lý danh sách chặn IP đơn lẻ ký `HMAC-SHA256` và theo dõi cảnh báo SIEM.

---

## Kiến trúc hệ thống & Bảo mật

```mermaid
flowchart LR
    Client["Web / Mobile App\n(Expo Router)"] -->|Đơn hàng / Chat / Audit| API["Vercel Serverless API\n(api/*.js)"]
    Client -->|Ảnh SP / Ảnh Chat / Minh chứng| MediaAPI["api/media-upload.js\n(Magic Bytes + AWS SigV4)"]
    MediaAPI -->|PUT Object| R2[("Cloudflare R2\nmedia.tiemcuonlen.shop")]
    API -->|Tính lại giá & xác thực JWT| DB[("Supabase PostgreSQL\n(RLS + Realtime)")]
    Bank["Ngân hàng / SePay"] -->|POST Webhook| Sepay["api/sepay-webhook.js"]
    Sepay -->|Đối chiếu số tiền & Idempotency| DB
    API -->|Báo giá / Lên đơn / Tracking| Goship["Goship & SPX Express API"]
    API -->|Thông báo đơn / Chat / Tri ân| Mail["EmailJS (Server-side)"]
```

Các lớp bảo vệ mặc định trong dự án:
- **Authoritative Pricing (`api/orders-guard.js`):** Toàn bộ đơn giá biến thể, giá Combo 2 mẫu động, phụ kiện hộp quà, mã giảm giá cá nhân hoá và phí vận chuyển đều được tính lại 100% từ cơ sở dữ liệu trên Server trước khi lưu đơn.
- **SePay Webhook Integrity (`api/sepay-webhook.js`):** Xác thực `SEPAY_WEBHOOK_SECRET`, chỉ nhận giao dịch tiền vào (`transferType === 'in'`) vào đúng số tài khoản ngân hàng cấu hình, đối chiếu `transferAmount >= total` và chống xử lý lặp (Idempotency).
- **Zero-Base64 & Cloudflare R2 Media Split (`api/media-upload.js`, `src/utils/fileUploadGuard.ts`):** Mọi ảnh tải lên đều được kiểm tra Magic Bytes ở cả Client lẫn Server, chặn polyglot HTML/SVG/Script, đổi tên UUID v4 và đẩy thẳng lên Cloudflare R2 để giữ băng thông Supabase ở mức tối thiểu.
- **PostgreSQL Row Level Security (`supabase/migrations/`):** Tách bạch quyền `anon`, `authenticated` và `is_shop_admin()`, bảo vệ bảng đơn hàng, nhật ký SIEM và blocklist IP ngay ở tầng cơ sở dữ liệu.
- **WAF, CSP & Bot Guard (`api/_securityCore.js`, `vercel.json`, `src/utils/securityGuard.ts`):** Áp dụng `Content-Security-Policy`, `Strict-Transport-Security`, kiểm tra `Origin` chống CSRF, Sliding-Window Rate Limiter theo IP/vai trò, trường bẫy bot ẩn (`HiddenBotField`), lọc trường lạ (`stripUnknownFieldsServer`) và bọc `withGlobalErrorHandler` trên 100% API route.

---

## Cấu trúc thư mục

```text
tiem-cuon-len/
├── api/
│   ├── _securityCore.js            # Xác thực JWT/OAuth, tính giá đơn hàng, CSRF/Rate-limit, EmailJS, OG meta
│   ├── media-upload.js             # Upload ảnh (SP, chat, minh chứng) lên Cloudflare R2 & render OpenGraph động
│   ├── orders-guard.js             # API tạo, cập nhật trạng thái, khôi phục và xoá đơn hàng có kiểm tra quyền
│   ├── security-audit.js           # API nhật ký SIEM, thông báo chat offline, cấp tài khoản Auth & chặn IP HMAC
│   ├── sepay-webhook.js            # Webhook nhận biến động số dư ngân hàng tự động từ SePay
│   └── shipping-tracker.js         # Tích hợp Goship/SPX (báo giá, tạo/huỷ vận đơn, webhook, tra cứu SĐT)
├── public/
│   ├── catalog-media/              # Ảnh danh mục WebP đóng gói sẵn phục vụ tải tức thời 0ms qua CDN
│   ├── favicon.ico / icons         # Bộ icon chuẩn 48px/96px/192px/512px cho Google Search & PWA
│   ├── sitemap.xml & robots.txt    # Cấu hình lập chỉ mục SEO
│   └── sw-chat-notify.js           # Service Worker hiển thị thông báo OS cho tin nhắn mới
├── scripts/
│   └── security-check.js           # Script kiểm tra bảo mật tự động (secret leak, headers, API sanitizer, audit)
├── src/
│   ├── app/                        # Màn hình định tuyến Expo Router (index, product/[id], cart, checkout, orders, manage-products, privacy...)
│   ├── components/                 # Component dùng chung (ProductCard, ProductStudioForm, ShopChatWidget, ComboStudioLiveView, ShopeeDeliveryRouteMap...)
│   ├── constants/                  # Chủ đề màu sắc, chuỗi hiển thị
│   ├── data/                       # Danh mục sản phẩm tĩnh, cấu hình Combo
│   ├── hooks/                      # Custom hooks (useAutoLocation, useDebounce, useLogout)
│   ├── services/supabase.ts        # Khởi tạo Supabase client tương thích khoá mới sb_publishable_*
│   ├── store/                      # Contexts: Auth, Product, Shop, Cart, Favorites, Order, Address, PaymentMethods, Chat, Theme
│   ├── types/                      # Kiểu dữ liệu TypeScript (product, order, chat, address, auth)
│   └── utils/                      # Bảo mật, upload ảnh, tính giá Combo/Voucher, metrics thật, vận đơn Goship, thông báo chat
├── supabase/migrations/            # Migration tạo bảng, chỉ mục, chính sách RLS & cập nhật chính sách giá/ship
├── CLOUDFLARE_SECURITY_GUIDE.md    # Hướng dẫn cấu hình DNS, SSL/TLS Full Strict và WAF trên Cloudflare
└── vercel.json                     # Cấu hình Expo Web export, rewrite OpenGraph/API và HTTP Security Headers
```

---

## Công nghệ sử dụng

| Tầng | Công nghệ |
| :--- | :--- |
| **Giao diện & Ứng dụng** | React Native `0.81`, Expo SDK `54`, Expo Router `v6`, React `19`, TypeScript `5.9`, `lucide-react-native` |
| **Lưu trữ phía Client** | `IndexedDB` (cache danh mục, ảnh HD & bản nháp Admin), `localStorage` (giỏ hàng, danh sách ghim, phiên làm việc) |
| **Backend & Database** | Vercel Serverless Functions (Node.js), Supabase PostgreSQL + Realtime + Auth (Email, Google & Facebook OAuth) |
| **Lưu trữ Media (CDN)** | Cloudflare R2 (`media.tiemcuonlen.shop`, ký AWS Signature V4 không dùng SDK nặng, Egress 0₫) |
| **Thanh toán & Vận chuyển** | VietQR, SePay Bank Webhook, Goship API v2 & SPX Express Tracking |
| **Thông báo & Hạ tầng** | EmailJS REST API, Web Audio & Service Worker Push, Vercel CDN, Cloudflare WAF / Full (Strict) SSL |

---

## Cài đặt và chạy thử tại máy (Local)

### Yêu cầu môi trường
- **Node.js** `>= 18` và **npm**
- Project **Supabase** đang hoạt động và bucket **Cloudflare R2** (nếu kiểm thử tính năng upload ảnh)

### 1. Tải mã nguồn và cài đặt thư viện
```bash
git clone https://github.com/VoHoang07/tiem-cuon-len.git
cd tiem-cuon-len
npm install
```

### 2. Khởi tạo cơ sở dữ liệu Supabase
Mở **SQL Editor** trên Supabase Dashboard và chạy lần lượt:
1. `supabase/migrations/20261106_new_project_all_in_one.sql` (tạo đầy đủ bảng, chỉ mục và bật toàn bộ chính sách RLS).
2. `supabase/migrations/20261130_plus10k_freeship_all.sql` (đồng bộ cấu hình giá bán và Freeship 0₫ hiện hành).

### 3. Cấu hình biến môi trường
Sao chép `.env.example` sang `.env` cho tầng Client:
```bash
cp .env.example .env
```

```env
EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-or-publishable-key
# Tuỳ chọn đăng nhập mạng xã hội:
EXPO_PUBLIC_GOOGLE_CLIENT_ID=your-google-oauth-client-id
EXPO_PUBLIC_FACEBOOK_APP_ID=your-facebook-app-id
```

Khi triển khai lên **Vercel** (*Settings → Environment Variables*), cấu hình thêm các biến chỉ dùng ở tầng Server (`api/`):
```env
# Supabase Server Admin
SUPABASE_SERVICE_ROLE_KEY=your-service-role-or-secret-key

# Cloudflare R2 Media Storage (api/media-upload.js)
R2_ACCOUNT_ID=your-cloudflare-account-id
R2_ACCESS_KEY_ID=your-r2-access-key-id
R2_SECRET_ACCESS_KEY=your-r2-secret-access-key
R2_BUCKET_NAME=tiemcuonlen-media
R2_PUBLIC_BASE_URL=https://media.tiemcuonlen.shop

# SePay Webhook & Bảo mật HMAC
SEPAY_WEBHOOK_SECRET=your-sepay-webhook-secret
TCL_BLOCKLIST_HMAC_SECRET=your-random-hmac-secret

# Goship / SPX Express (api/shipping-tracker.js)
GOSHIP_ACCESS_TOKEN=your-goship-access-token
GOSHIP_CLIENT_SECRET=your-goship-client-secret
GOSHIP_WEBHOOK_SECRET=your-goship-webhook-secret

# Thông báo Email (EmailJS Server-side)
EMAILJS_SERVICE_ID=your-emailjs-service-id
EMAILJS_TEMPLATE_ID=your-emailjs-template-id
EMAILJS_PUBLIC_KEY=your-emailjs-public-key
OWNER_NOTIFY_EMAIL=owner@example.com
```

### 4. Khởi chạy và kiểm tra trước khi deploy
```bash
# Chạy môi trường phát triển trên trình duyệt
npm run web

# Mở bằng Expo Go trên điện thoại / máy ảo
npm run ios
npm run android

# Quét bảo mật tự động (kiểm tra lộ secret, HTTP headers, API schema sanitizer, npm audit)
npm run security:check

# Xuất bản bundle Web tĩnh ra thư mục dist/ giống môi trường Vercel
npm run build:web
```

---

## Giấy phép

Phát hành theo giấy phép [MIT](LICENSE).
