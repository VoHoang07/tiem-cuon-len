---
name: full-sync-responsive
description: >-
  Đồng bộ toàn diện giữa Client (Khách hàng) và Admin (Quản trị), tối ưu
  responsive Desktop/Mobile, đồng bộ Goship/đánh giá thật và quy trình tách/gộp
  Git Worktree UI trên HuyIDE cho Tiệm Cuộn Len.
---

# Quy trình Đồng bộ Client ↔ Admin, Desktop ↔ Mobile & Multi-Worktree UI

Khi thêm tính năng, sửa giao diện hoặc sửa lỗi trên Tiệm Cuộn Len, LUÔN thực hiện đồng loạt trên cả 4 chiều:

## 1. Đồng bộ Client (Khách hàng) & Admin (Chủ tiệm)
- Mọi thay đổi về dữ liệu sản phẩm (giá, phân loại màu, ảnh từng màu, phụ kiện kèm giá, trạng thái `Sản phẩm Order` / `Có sẵn`), đơn hàng, giỏ hàng và tin nhắn phải cập nhật tức thời trên cả giao diện Admin lẫn Client qua Supabase & Context.
- Giao diện Admin cần có bố cục tương đồng trực quan với trang hiển thị của Client (WYSIWYG), tránh form nhập liệu rời rạc.
- **Đồng bộ Đánh giá & Lượt bán thật (`src/utils/productMetrics.ts`):** Số sao (`getRealProductReviewStats`) và lượt đã bán (`getRealProductSoldCount`) phải khớp nhau giữa thẻ sản phẩm (`ProductCard.tsx`), trang Chi tiết (`/product/[id].tsx`) và trang Đơn hàng (`/orders/[id].tsx`), kèm đầy đủ thao tác **Phản hồi / Xoá đánh giá** cho Admin.
- **Đồng bộ Vận đơn Goship (`api/shipping-tracker.js`, `src/utils/shippingTracker.ts`, `src/app/orders/[id].tsx`):**
  - Mặc định kiện hàng `200g`, kích thước `10×10×8 cm` (cân quy đổi `134g ≤ 200g`, tránh bị Goship đội cước lên `375g` như hộp `15×15×10 cm`).
  - Luôn cho Admin chỉnh `Khối lượng (g)` + `D×R×C (cm)` kèm dòng tính cân quy đổi realtime, tự xóa bảng giá cũ (`setGoshipRates(null)`) ngay khi đổi số liệu.
  - Truyền đủ `parcel.length`/`width`/`height`/`quantity` (tổng SL sản phẩm + quà tặng kèm) và `shipment.note`/`metadata` ở cả `/api/v2/rates`, `/api/v2/shipments`, lẫn xuất CSV / nhãn mẫu.

## 2. Đồng bộ Web Máy tính (Desktop >= 768px) & Điện thoại (Mobile < 640px)
- **Căn lề & Rail chuẩn:**
  - Desktop dùng rail thống nhất `1152px` (`paddingHorizontal: 24`); hỗ trợ prop `containerPadding` trên `ProductCard` khi nhúng trong bố cục hẹp hơn (ví dụ trang Chi tiết sản phẩm).
  - Container ngoài trên điện thoại dùng `paddingHorizontal: 12` (không dùng lề kép `20px + 20px` gây hẹp nội dung) và `paddingBottom: 110` để không bao giờ bị thanh `BottomNav` hoặc nút Chat nổi che khuất.
- **Chống tràn ngang & chống Auto-Zoom iOS:**
  - Mọi hàng nút thao tác hoặc nhóm ô nhập nhỏ (`actionsRow`, `headerActions`, `pillWrap`, `priceRow`, hàng nhập `Khối lượng` + `D×R×C`) phải có `flexWrap: 'wrap'` để không bị cắt mất ở mép phải.
  - Ô nhập liệu (`TextInput`) nằm trong `flexDirection: 'row'` phải có `flex: 1, minWidth: 0`, và mọi `TextInput` trên Mobile bắt buộc đặt `fontSize: 16` để iOS Safari không tự động phóng to trang.
  - Tiêu đề trang (`headerTitle`) trên điện thoại dùng cỡ chữ gọn (`15px–17px`), `numberOfLines={1}` để không bị rớt dòng làm lệch thanh điều hướng.

## 3. Quy trình Chạy Song Song UI/UX Với Git Worktree (HuyIDE trên macOS)
- **Khởi tạo Worktree không đụng Metro bundler:**
  - Đặt thư mục worktree ngang hàng ngoài repo gốc (ví dụ `/Users/vohoang/Documents/tiem-cuon-len-ui-home`) và nhân bản `node_modules` bằng APFS Copy-on-Write (`cp -Rc`, tốn 0 MB ổ cứng, tránh symlink trỏ ngoài `watchFolders` của Expo Metro); copy kèm `.kiro` & `.env*`.
  - Mở cửa sổ HuyIDE mới cho từng worktree bằng `open -n -a "/Applications/HuyIDE.app" --args "<wt_dir>"` (tận dụng `requestSingleInstanceLock` / `second-instance` để dùng chung 1 backend HuyIDE).
- **Gộp nhánh & kiểm chứng an toàn:**
  - Khi gộp nhiều nhánh UI (`ui/home`, `ui/detail`, `ui/profile`) vào `main`, kiểm tra gộp thành duy nhất 1 thẻ `<link>` Google Fonts trong `src/app/+html.tsx`, bảo toàn đủ props + metrics trên các file dùng chung (`ProductCard.tsx`, `src/app/product/[id].tsx`).
  - Luôn chạy `node --check api/*.js`, `npm run security:check` và `npm run build:web` đạt 100% Pass trước khi push `main`, sau đó chạy `git merge --ff-only main` cho các worktree còn giữ lại để lần chỉnh sửa kế tiếp không lặp lại xung đột.
