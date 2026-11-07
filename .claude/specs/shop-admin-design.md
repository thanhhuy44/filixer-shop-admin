# Shop Admin UI/UX Specification: Precision Commerce Control Plane

> **Specification Authority**: Designer (UI/UX)  
> **Status**: Ready for Engineering Review / Implementation  
> **Date**: October 2026  
> **Target Stack**: TanStack Start / Router / Query, React 19, Tailwind CSS v4, shadcn/ui (`base-nova`, Base UI), Geist Variable Font, Lucide Icons  
> **Repository Target**: `/home/spotless/Repositories/filixer-shop-admin`  
> **Domain Alignment**: Business Requirements Document (`.claude/specs/shop-admin-brd.md`), `PLAN.md`, `TASK.md`

---

## 1. Direction & Core Philosophy

### 1.1 Aesthetic Positioning: "Precision Commerce Control Plane"

Shop Admin is an operational workbench engineered for high-velocity store management, inventory orchestration, and fulfillment execution. It avoids generic SaaS "AI slop" (overused purple gradient headers, floaty decorative blob illustrations, excessive 16px border radiuses, and low-density spacing). Instead, it adopts the **Precision Commerce** aesthetic inspired by Shopify Polaris and Linear: high-density typographic scanning, razor-sharp tabular hierarchy, tactile tactile focus rings, and deterministic data density.

### 1.2 The Three Design Principles for High-Density Commerce

1. **Scannability Over Decoration (F-Pattern Optimized)**
   - Operators process hundreds of SKU combinations, inventory deltas, and fulfillment line items daily. Important indicators (status badges, SKU codes, monetary sums, stock health) are strictly front-loaded on the horizontal axis.
   - Secondary metadata sits in monospace typography (`font-mono`) with muted tonal values to eliminate eye strain during multi-hour data entry.

2. **Deterministic Speed & Zero Layout Shift (CLS < 0.05)**
   - Data tables, image cells, and variant option grids reserve fixed bounding boxes before data hydration.
   - Skeleton states match the exact structural geometry of loaded tables and cards (no generic indeterminate spinners).
   - Interaction latency targets <100ms for all hover/press states using pure CSS transitions instead of JS-heavy animation threads.

3. **Defensive Mutation & Contextual Safety (Fitts's Law & Friction By Design)**
   - Destructive operations (inventory write-offs, product archiving, order cancellations, refund disbursements, staff permission revocations) require explicit 2-step confirmations with distinct red accents and contextual impact summaries.
   - High-frequency bulk operations (batch status updates, multi-location inventory adjustments) feature floating contextual action bars pinned to the viewport bottom within immediate thumb/mouse reach.

---

## 2. Design Tokens & Styling Architecture (Tailwind v4)

The application utilizes Tailwind CSS v4's native `@theme inline` mapping with semantic CSS variables defined in `:root` and `.dark`.

### 2.1 Color Palette & WCAG 2.1 AA Contrast Ratios

All color combinations have been rigorously tested and mathematically verified against WCAG 2.1 AA standards:

- **Normal Body Text**: Contrast $\ge$ 4.5:1
- **Large Text ($\ge$ 18pt or 14pt bold)**: Contrast $\ge$ 3.0:1
- **Non-Text UI Elements & Interactive Borders**: Contrast $\ge$ 3.0:1

| Token Name                          | Light Mode (Hex)      | Dark Mode (Hex)        | Contrast Ratio (Light)       | Contrast Ratio (Dark)  | WCAG AA Status              |
| ----------------------------------- | --------------------- | ---------------------- | ---------------------------- | ---------------------- | --------------------------- |
| `--background`                      | `#F9FAFB` (gray-50)   | `#090D14` (deep-slate) | N/A (Canvas)                 | N/A (Canvas)           | Base Canvas                 |
| `--surface` (`--card`)              | `#FFFFFF`             | `#111827` (gray-900)   | N/A (Surface)                | N/A (Surface)          | Card/Table Surface          |
| `--surface-raised`                  | `#F3F4F6` (gray-100)  | `#1F2937` (gray-800)   | N/A (Raised)                 | N/A (Raised)           | Popover/Dropdown/Modal      |
| `--foreground` (Text Primary)       | `#111827` (gray-900)  | `#F9FAFB` (gray-50)    | **17.74:1** on surface       | **16.98:1** on surface | **PASS** (AAA)              |
| `--text-secondary`                  | `#4B5563` (gray-600)  | `#D1D5DB` (gray-300)   | **7.56:1** on surface        | **12.04:1** on surface | **PASS** (AAA)              |
| `--muted-foreground`                | `#6B7280` (gray-500)  | `#9CA3AF` (gray-400)   | **4.83:1** on surface        | **6.99:1** on surface  | **PASS** (AA)               |
| `--primary` (Actions/CTA)           | `#0F172A` (slate-900) | `#F3F4F6` (gray-100)   | Base Fill                    | Base Fill              | Component Base              |
| `--primary-foreground`              | `#FFFFFF`             | `#111827`              | **17.85:1** on primary       | **16.12:1** on primary | **PASS** (AAA)              |
| `--accent` (Interactive/Active)     | `#2563EB` (blue-600)  | `#60A5FA` (blue-400)   | **5.17:1** on surface        | **6.98:1** on surface  | **PASS** (AA)               |
| `--accent-soft`                     | `#EFF6FF` (blue-50)   | `#1E3A8A` (blue-900)   | Table row hover / Active nav | Active nav background  | Semantic Background         |
| `--border` (Dividers)               | `#E5E7EB` (gray-200)  | `#374151` (gray-700)   | Structural line              | Structural line        | Subtle dividers             |
| `--border-strong` (Inputs/Controls) | `#8E95A2` (custom)    | `#6B7280` (gray-500)   | **3.01:1** on surface        | **3.67:1** on surface  | **PASS** (UI Component 3:1) |
| `--ring` (Focus indicator)          | `#2563EB` (blue-600)  | `#60A5FA` (blue-400)   | **5.17:1** on surface        | **6.98:1** on surface  | **PASS** (UI Component 3:1) |
| `--success` (Paid/Fulfilled/Stock)  | `#15803D` (green-700) | `#4ADE80` (green-400)  | **4.57:1** on soft bg        | **5.58:1** on soft bg  | **PASS** (AA)               |
| `--success-soft`                    | `#DCFCE7` (green-100) | `#064E3B` (green-900)  | Badge background             | Badge background       | Semantic Pill Fill          |
| `--warning` (Pending/Low Stock)     | `#B45309` (amber-700) | `#FBBF24` (amber-400)  | **4.51:1** on soft bg        | **5.43:1** on soft bg  | **PASS** (AA)               |
| `--warning-soft`                    | `#FEF3C7` (amber-100) | `#78350F` (amber-900)  | Badge background             | Badge background       | Semantic Pill Fill          |
| `--destructive` (Error/Cancelled)   | `#B91C1C` (red-700)   | `#F87171` (red-400)    | **5.30:1** on soft bg        | **4.85:1** on soft bg  | **PASS** (AA)               |
| `--destructive-soft`                | `#FEE2E2` (red-100)   | `#450A0A` (red-950)    | Badge background             | Badge background       | Semantic Pill Fill          |

### 2.2 Typography Scale & Rhythm

Base Font: **Geist Variable** (`@fontsource-variable/geist`)  
Monospace Font (SKUs, Currencies, Dates, IDs): **Geist Mono / UI Monospace**

| Step        | Size                   | Line Height | Tracking   | Weight                         | Semantic Role                                               |
| ----------- | ---------------------- | ----------- | ---------- | ------------------------------ | ----------------------------------------------------------- |
| `text-2xs`  | 11px (0.6875rem)       | 14px (1.27) | `+0.02em`  | Medium (500)                   | Micro table headers, badge counts, uppercase section labels |
| `text-xs`   | 12px (0.75rem)         | 16px (1.33) | `+0.01em`  | Regular (400) / Medium (500)   | Secondary table metadata, helper text, breadcrumbs          |
| `text-sm`   | 13px / 14px (0.875rem) | 20px (1.43) | `0`        | Regular (400) / SemiBold (600) | Default body, data table rows, input field values, buttons  |
| `text-base` | 16px (1rem)            | 24px (1.50) | `-0.01em`  | Regular (400) / Medium (500)   | Modal headings, primary card titles, summary highlights     |
| `text-lg`   | 18px (1.125rem)        | 26px (1.44) | `-0.015em` | SemiBold (600)                 | Section group headers, drawer titles                        |
| `text-xl`   | 20px (1.25rem)         | 28px (1.40) | `-0.02em`  | SemiBold (600)                 | Metric values, sub-page titles                              |
| `text-2xl`  | 24px (1.5rem)          | 32px (1.33) | `-0.025em` | Bold (700)                     | Primary page titles (H1), Dashboard KPI totals              |

### 2.3 Spacing, Density & Border Radiuses

- **Spacing Scale (Dashboard High Density)**:
  - Micro: `2px`, `4px`, `6px`, `8px`
  - Control Padding: `8px 12px` (standard input/button `h-9` / 36px)
  - Compact Table Row: `h-10` (40px) or `h-11` (44px touch targets)
  - Card Internal Padding: `p-4` (16px) or `p-5` (20px)
  - Page Layout Gutter: `gap-4` (16px) mobile $\rightarrow$ `gap-6` (24px) desktop
- **Radius Scale (Crisp Geometry)**:
  - Input, Button, Badge: `rounded-md` (`6px`)
  - Table Containers & Cards: `rounded-lg` (`8px`)
  - Modals & Floating Drawers: `rounded-xl` (`12px`)
  - Badges/Pills: `rounded-full` (for status pills)
- **Shadow Tokens**:
  - `shadow-xs`: `0 1px 2px 0 rgb(0 0 0 / 0.05)` (Cards, input fields)
  - `shadow-sm`: `0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)` (Dropdowns, popovers)
  - `shadow-md`: `0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)` (Modals, command palette)

### 2.4 Motion & Transition Specifications

- **Durations**:
  - Micro-interactions (hover, focus ring, checkbox tick): `120ms`
  - Expansion / Accordion / Dropdown enter: `180ms`
  - Dialog / Drawer / Mobile Sidebar enter: `220ms`
  - Modal / Drawer exit: `150ms` (exits must always be 20-30% faster than enters)
- **Easing**: `cubic-bezier(0.16, 1, 0.3, 1)` (snappy ease-out, no bounce)
- **A11y Constraint**: `@media (prefers-reduced-motion: reduce) { * { transition-duration: 0.01ms !important; animation-duration: 0.01ms !important; } }`

---

## 3. Global Layout Shell & Information Architecture

### 3.1 Sidebar IA (11 Core Modules)

The sidebar operates on a 240px fixed width desktop shell (`lg:w-60`), collapsible to 64px icon-rail, and converts to a sheet drawer (`<Sheet>`) on tablet/mobile (<1024px).

```
+-----------------------------------------------------------+
| [Store Logo] Shop Admin                  [Store: Flagship]|
+-----------------------------------------------------------+
| OVERVIEW                                                  |
|   [*] Dashboard               /admin/                     |
|                                                           |
| COMMERCE & CATALOG                                        |
|   [*] Orders                  /admin/orders               |
|       - All Orders                                        |
|       - Drafts                                            |
|   [*] Products                /admin/products             |
|       - All Products                                      |
|       - Collections           /admin/collections          |
|       - Inventory             /admin/inventory            |
|   [*] Customers               /admin/customers            |
|                                                           |
| MARKETING & GROWTH                                        |
|   [*] Discounts & Vouchers    /admin/discounts            |
|   [*] Campaigns & Banners     /admin/campaigns            |
|                                                           |
| SYSTEM & GOVERNANCE                                       |
|   [*] Settings                /admin/settings             |
|       - General (Store Info)                              |
|       - Locations & Warehouses                            |
|       - Shipping & Delivery                               |
|       - Payments & Taxes                                  |
|       - Staff & Permissions (RBAC)                        |
|   [*] Audit Logs              /admin/audit-logs           |
+-----------------------------------------------------------+
| [Avatar] John Doe (Store Owner)               [Log Out ->]|
+-----------------------------------------------------------+
```

### 3.2 Topbar Pattern & Command Palette (`header.tsx`)

- **Left**:
  - Mobile menu toggle (`md:hidden` / `<768px`): hamburger icon triggering shadcn `<Sheet>` drawer containing the full navigation rail.
  - Dynamic Breadcrumb trail (`md:flex`): automatically resolved from route matching (e.g. `Trang chủ > Cài đặt > Nhân sự`).
- **Center / Right Actions**:
  - **Quick Search / Command Palette**: `Cmd+K` / `Ctrl+K` trigger button (`max-w-xs w-full justify-between text-muted-foreground text-xs h-9 px-3 border rounded-md bg-muted/30 hover:bg-muted/60`) displaying "Tìm nhanh sản phẩm, đơn hàng..." with a tactile `⌘K` kbd badge.
  - **Language Switcher**: Segmented pill button (`VI` / `EN`, height 28px, text-xs, active item `bg-background shadow-xs font-semibold`).
  - **Theme Toggle**: Light / Dark mode switcher button with smooth rotation icon.
  - **Staff Profile & Session Menu**:
    - Trigger: Avatar (32px circular, high-contrast border) showing user image or two-letter uppercase initials.
    - Dropdown Header: Name (`text-sm font-semibold`), Email (`text-xs text-muted-foreground font-mono`), and Role Badge with semantic color tokens:
      - `Owner`: Slate (`bg-primary text-primary-foreground border-transparent font-semibold`).
      - `Manager`: Accent (`border-accent/40 bg-accent-soft text-accent`).
      - `Fulfillment`: Warning (`border-warning/40 bg-warning-soft text-warning`).
      - `Marketing`: Success (`border-success/40 bg-success-soft text-success`).
    - Menu Items: "Hồ sơ của tôi", "Cài đặt cửa hàng" (chỉ hiện khi có quyền `settings`), Separator, "Đăng xuất" (`text-destructive focus:bg-destructive/10 focus:text-destructive`).

---

## 4. Screen Specifications (8 Priority Surfaces)

> **Lưu ý quy chuẩn wireframe vector**: Các file wireframe vector trong thư mục `.claude/specs/shop-admin-design/*.svg` sử dụng mã màu hex cố định theo convention chuẩn của tài liệu đồ hoạ SVG độc lập (standalone rendering). Quy tắc **100% Pure Semantic Tokens** (không raw palette class) là yêu cầu kỹ thuật bắt buộc áp dụng cho toàn bộ mã nguồn code giao diện thực tế (`src/`).

### 4.1 Screen 1: Executive Operations Dashboard (`/admin`)

- **Purpose**: Bảng tổng hành dinh vận hành thời gian thực (Executive Operational Cockpit), theo dõi nhịp đập doanh thu, lượng đơn hàng, điểm nghẽn giao hàng và cảnh báo nguy cơ hết hàng kho bãi.
- **Wireframe Reference**: `.claude/specs/shop-admin-design/02-dashboard.svg`
- **URL Search Params & Filter Schema (`dashboardSearchSchema`)**:
  - `period`: `today` | `7d` (mặc định) | `30d` | `custom`
  - `from`: `YYYY-MM-DD` (bắt buộc khi `period === 'custom'`)
  - `to`: `YYYY-MM-DD` (bắt buộc khi `period === 'custom'`)
  - **Quy tắc chuẩn hoá & Kiểm tra hợp lệ (Contract Rules)**:
    - Khi `period === 'custom'`: Bắt buộc cung cấp đủ cả cặp `from` và `to`. Thiếu một trong hai ném lỗi 400 (`zod refine`, mã lỗi `"period_range_required"`).
    - Khi `period !== 'custom'`: Tham số `from`/`to` bị **loại bỏ hoàn toàn khỏi output query** (transform trong schema), không chuyển tiếp xuống backend để tránh phân mảnh cache key của TanStack Query cho cùng một khoảng thời gian.
    - Điều kiện thời gian: Bắt buộc `from <= to`, nếu `from > to` ném lỗi 400 (mã lỗi `"period_range_invalid"`).
    - Giới hạn khoảng truy vấn: Khoảng cách giữa `from` và `to` tối đa 366 ngày, nếu vượt quá ném lỗi 400 (mã lỗi `"period_range_too_wide"`), chặn đứng các query quét toàn bảng tốn kém trực tiếp từ contract.
    - **Quy đổi mốc thời gian (Timezone Alignment)**: `from` và `to` là ngày dạng chuỗi (`YYYY-MM-DD`). Biểu thức SQL chuẩn trên PostgreSQL: `created_at >= (${from}::date::timestamp AT TIME ZONE ${tz})` và `created_at < ((${to}::date + 1)::timestamp AT TIME ZONE ${tz})`. Trong đó `${tz}` đọc động từ `store.timezone` trong context (giá trị thực tế trong DB là `Asia/Ho_Chi_Minh`), tuyệt đối không hardcode; dùng chung **một helper duy nhất** để quy đổi khoảng thời gian giữa `dashboard.summary` và `audit.listAuditLogs` nhằm loại bỏ hoàn toàn nguy cơ lệch một ngày giữa hai màn hình. Cận trên `< to + 1 day` đảm bảo quét trọn vẹn 23:59:59 của ngày kết thúc thay vì tạo khoảng rỗng khi chọn trong cùng ngày.
  - **Anti-useState**: Đồng bộ trạng thái cửa sổ thời gian trực tiếp qua TanStack Router search params (`navigate({ search: ... })`), không giữ state trong bộ nhớ component cục bộ. Khi thay đổi preset, router tự động refetch qua TanStack Query options.
- **Component Hierarchy & Layout Architecture**:
  - **Header Section**:
    - Title: "Bảng điều khiển hoạt động" (`Operational Dashboard`).
    - Subtitle: "Số liệu bán hàng thời gian thực, cảnh báo rủi ro tồn kho, và điều phối đơn hàng đang chờ xử lý."
    - Action / Filter Controls (Góc trên phải):
      - Cụm nút chuyển khoảng thời gian (Date Preset Pill): Segmented control hoặc Popover hiển thị `Hôm nay` | `7 ngày qua` | `30 ngày qua` | `Tuỳ chọn...`.
      - Badge trạng thái dữ liệu: Icon `Radio` nhấp nháy xanh `border-success/40 bg-success-soft text-success text-xs font-semibold px-2 py-0.5 rounded` ("Trực tiếp / Live").
  - **Row 1: 4 Thẻ chỉ số hoạt động cốt lõi (KPI Metric Stat Cards)** (`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4`):
    1. **Doanh thu gộp (Gross Sales)**:
       - Label: `text-xs font-medium text-muted-foreground` ("Doanh thu gộp (VNPay, COD & Chuyển khoản)").
       - Value: `font-mono text-2xl font-bold text-foreground` (e.g. `128.450.000 ₫`).
       - Comparison Badge: `border-success/40 bg-success-soft text-success text-2xs font-semibold` (`+14.2% so với kỳ trước`).
       - Subtitle: "Tổng giá trị đơn hàng hoàn tất & đã thanh toán".
    2. **Đơn hàng hoàn tất (Total Completed Orders)**:
       - Label: `text-xs font-medium text-muted-foreground` ("Tổng đơn hàng thành công").
       - Value: `font-mono text-2xl font-bold text-foreground` (e.g. `342`).
       - Comparison Badge: `border-success/40 bg-success-soft text-success text-2xs font-semibold` (`+8.1% lượng đơn`).
       - Subtitle: "318 đã thanh toán • 24 COD chờ thu".
    3. **Giá trị trung bình đơn (Average Order Value - AOV)**:
       - Label: `text-xs font-medium text-muted-foreground` ("Giá trị đơn trung bình (AOV)").
       - Value: `font-mono text-2xl font-bold text-foreground` (e.g. `375.500 ₫`).
       - Comparison Badge: `border-success/40 bg-success-soft text-success text-2xs font-semibold` (`+2.4% giá trị`).
       - Subtitle: "Doanh thu gộp / tổng đơn thành công".
    4. **Chờ xuất kho & Giao hàng (Action Alert - Pending Fulfillment)**:
       - Alert Styling: Thẻ viền cảnh báo nổi bật `border-warning/60 bg-warning-soft/20 shadow-xs`.
       - Label: `text-xs font-semibold text-warning` ("Đơn hàng chờ xuất kho khẩn cấp").
       - Value: `font-mono text-2xl font-bold text-destructive` (e.g. `18 Đơn`).
       - Action Button: Nút chuyển nhanh `Xem đơn cần giao ->` (`/admin/orders?fulfillmentStatus=unfulfilled`) kích thước nhỏ, bấm trực tiếp để xử lý đơn tồn đọng.
  - **Row 2: Telemetry Split 2:1 (Biểu đồ doanh thu 2/3 + Cảnh báo tồn kho 1/3)** (`grid grid-cols-1 lg:grid-cols-3 gap-4`):
    - **Cột trái (2/3): Biểu đồ xu hướng doanh thu (`SalesTrendChart`)**:
      - Card Header: Tiêu đề "Xu hướng doanh thu & Lượng đơn theo ngày" kèm Toggle hiển thị (`Doanh thu (₫)` và `Lượng đơn`).
      - Dữ liệu chuỗi thời gian: Phân nhóm thời gian theo ngày (`DATE_TRUNC('day', created_at)`) hoặc theo giờ nếu chọn preset `today`.
      - Visual Rendering: Biểu đồ kết hợp cột và đường, chiều cao cố định `h-[260px]`, đảm bảo **Zero Layout Shift (CLS < 0.05)**.
      - Hover Tooltip: Tooltip tương tác hiển thị rõ Ngày, Doanh thu trong ngày (`18.250.000 ₫`), và Số đơn phát sinh (`48 đơn`).
      - Skeleton Loading: Khung xương shimmer với 7 hoặc 30 thanh bar giữ chỗ chính xác trước khi dữ liệu tải xong.
    - **Cột phải (1/3): Danh sách mặt hàng chạm đáy tồn kho (`LowStockAlertList`)**:
      - Card Header: Tiêu đề "Cảnh báo hết hàng khẩn cấp" + Badge đếm tổng số mặt hàng nguy cơ (`font-mono text-xs`).
      - Danh sách danh mục sản phẩm có tồn kho khả dụng $\le 5$ hoặc $= 0$ (Stockout):
        - Mỗi item (chiều cao 54px):
          - Thumbnail nhỏ + Tên biến thể (e.g. "Áo Thun Basic - Trắng / M").
          - SKU + Tên kho lưu trữ (`font-mono text-xs text-muted-foreground`, e.g. `SKU: AT-WHT-M • Kho Quận 1`).
          - Badge trạng thái tồn kho semantic:
            - `0 left`: `border-destructive/40 bg-destructive-soft text-destructive text-2xs font-bold` ("0 chiếc - Hết sạch hàng").
            - `<= 5 left`: `border-warning/40 bg-warning-soft text-warning text-2xs font-bold` ("4 chiếc - Dưới mức tối thiểu 15").
        - Thao tác 1 chạm (`1-Click Fast Adjust`): Nút điều chỉnh mở trực tiếp sang `/admin/inventory` với filter vị trí kho và SKU tương ứng.
  - **Row 3: Hàng đợi đơn hàng mới cần xử lý (`IncomingOrdersQueue`)**:
    - Card Header: Tiêu đề "Đơn hàng gần đây cần điều phối" + Nút liên kết phụ `Xem toàn bộ đơn hàng ->` (`/admin/orders`).
    - Bảng danh sách đơn hàng mới nhất (Top 5 bản ghi, chuẩn 40px row `h-10 py-0`):
      - Col 1: Mã đơn hàng `#1005` (`font-mono text-xs font-bold text-accent hover:underline cursor-pointer`).
      - Col 2: Thời gian đặt (`Hôm nay, 14:20`).
      - Col 3: Khách hàng snapshot (`text-xs font-semibold text-foreground`).
      - Col 4: Badge Thanh toán (`Paid`: Green, `Pending`: Amber).
      - Col 5: Badge Giao hàng (`Partially Fulfilled`: Amber, `Unfulfilled`: Gray, `Fulfilled`: Green).
      - Col 6: Số lượng món (`3 món`, `text-xs text-fg-secondary text-right pr-4`).
      - Col 7: Tổng tiền (`font-mono text-xs font-bold text-foreground text-right pr-4`).
      - Col 8: Action `Pack ->` (`Button size-xs bg-primary text-primary-foreground`) chuyển thẳng vào màn chi tiết đơn để đóng gói giao hàng.
  - **Row 4: Top sản phẩm bán chạy nhất (`TopSellingProductsCard`)**:
    - Thống kê 5 sản phẩm/biến thể có số lượng tiêu thụ và doanh thu đóng góp cao nhất trong khoảng thời gian đã chọn:
      - Xếp hạng `#1` đến `#5`, Thumbnail, Tên sản phẩm, SKU, Lượng bán (`font-mono`), và Doanh thu tích luỹ.
- **Phân quyền RBAC & Kiến trúc hai Endpoint tách biệt trên Dashboard**:
  - `Owner` & `Manager`: Có quyền tài chính `canViewFinancials = (role === "owner" || role === "manager")` trong `rbac.ts`. Được phép gọi thủ tục `dashboard.summary` bảo vệ bởi guard `canViewFinancials`, nhận đầy đủ payload có số liệu tài chính (`grossSales`, `netSales`, `totalOrders`, `aov`, `salesTrend`, `topProducts`, `recentOrders`).
  - `Fulfillment` & `Marketing` (Tách biệt Endpoint bảo vệ an toàn dữ liệu tài chính):
    - Thủ tục `dashboard.summary` **bắt buộc chặn 403 Forbidden** đối với vai trò `fulfillment` và `marketing` qua guard `canViewFinancials` (chặn đứng mọi truy cập số liệu tài chính toàn cửa hàng ngay tại procedure, không dựa vào module visibility vì fulfillment cũng có module dashboard).
    - Vai trò `fulfillment` và `marketing` chỉ được phép gọi thủ tục riêng biệt **`dashboard.opsSummary`** bảo vệ bởi guard `requireModule("dashboard")` — response schema hoàn toàn không chứa bất kỳ trường hay mảng dữ liệu tài chính nào (`grossSales`, `netSales`, `aov`, `salesTrend`, `topProducts`, `recentOrders` không tồn tại trong type/payload), chỉ trả về các widget vận hành thuần túy: `{ pendingFulfillment, lowStockItems, totalOrders }`.
    - Trên UI route `/admin`, router tự động chọn procedure theo vai trò người dùng: `(role === "owner" || role === "manager") ? summary : opsSummary`. Với `fulfillment` và `marketing`, các thẻ tài chính hiển thị `•••••• ₫` theo trạng thái "không khả dụng", tuyệt đối không render số liệu thật vào DOM. Bộ test assert trực tiếp rằng response body của `opsSummary` hoàn toàn vắng bóng mọi key tài chính, và `dashboard.summary` trả về 403 khi gọi với session fulfillment hoặc marketing.

### 4.2 Screen 2: Product Catalog List (`/admin/products`)

- **Purpose**: Filterable, sortable merchandise table supporting high-volume catalog auditing.
- **Top Bar**: Search input (`title`, `SKU`, `barcode`), Status tabs (`All`, `Active`, `Draft`, `Archived`), Filter Popover (`Vendor`, `Product Type`, `Collection`), "Export CSV", "Import", "+ Add Product" primary button.
- **Table Structure**:
  - Col 1: Selection Checkbox (`aria-label="Select all products"`).
  - Col 2: Media Thumbnail (40x40px rounded with fallback image placeholder).
  - Col 3: Title & Vendor (Title semibold, vendor in `text-xs text-muted-foreground`).
  - Col 4: Status Badge (`Active`: Green, `Draft`: Slate, `Archived`: Amber).
  - Col 5: Total Inventory (e.g. `142 in stock across 3 locations`).
  - Col 6: Variant Matrix Count (`4 variants`).
  - Col 7: Price Range (`250,000 ₫ - 350,000 ₫`).
  - Col 8: Row Actions (`...` dropdown: Duplicate, Edit, View in Store, Archive).
- **Bulk Action Floating Dock**:
  - Triggered when $\ge 1$ item checked. Pops up at bottom center of viewport:
  - `[Selected 12 products] | [Change Status] | [Add to Collection] | [Delete] | [Cancel]`.

### 4.3 Screen 3: Product & Variant Matrix Editor (`/admin/products/new`, `/admin/products/:id`)

- **Layout Grid**: 2-Column Responsive Layout (Main Editor 2/3, Sidebar Meta 1/3).
- **Left Column (Primary Content)**:
  1. _Title & Description Card_: Form input, Markdown / Rich description editor.
  2. _Media Gallery Card_:
     - Drag-and-drop file upload target (AWS S3 Presigned direct upload).
     - Client-side pre-upload processing: Browser canvas automatically resizes and converts images to WebP (max dimension 2000px, 85% quality) before direct PUT upload to S3 presigned URL (Decision 3c + 3a). No Lambda/worker required.
     - Grid of uploaded thumbnails with drag re-order handle (`grip-vertical`), badge `Cover`, alt-text modal, and delete button.
  3. _Options & Variant Matrix Card_:
     - Interactive Option Generator: Tags for `Color` (`[Black]`, `[White]`), `Size` (`[S]`, `[M]`, `[L]`).
     - "Generate Combinations" button calculating Cartesian product ($2 \times 3 = 6$ variants).
     - Variant Hard Cap: Strict limit of **100 variants per product** (Decision 2a). UI displays helper counter (e.g. `6 / 100 variants`) and disables generation with a warning banner if Cartesian combinations exceed 100.
     - Variant Table: Thumbnail selector, Title (`Black / S`), SKU (auto-generated e.g. `HOODIE-BLK-S`), Barcode, Price (`290,000 ₫`), Cost Price (COGS), Initial Stock per warehouse location, and Edit modal trigger.
- **Right Column (Metadata & Organization)**:
  1. _Status Card_: Radio group (`Draft`, `Active`, `Archived`).
  2. _Organization Card_: Vendor select, Product Type autocomplete, Collections multi-select, Tags input.
  3. _SEO & URL Handle Preview_: Editable slug (`/products/oversized-hoodie`).

### 4.4 Screen 4: Multi-Location Inventory Adjustment (`/admin/inventory`)

- **Purpose**: Stock count adjustments, location transfers, and audit reconciliation.
- **Warehouse Selector**: Tabs or dropdown: `[All Locations]`, `[Warehouse District 1]`, `[Warehouse North]`.
- **Table Columns**:
  - Product & Variant Title (`Oversized Hoodie - Black / M`).
  - SKU (`HOODIE-BLK-M`, monospace).
  - Committed / Reserved Count (`2 units committed to pending orders`).
  - Available Stock Level: Quick adjustment input (`[ - ] [ 14 ] [ + ]`).
  - Status Indicator: Normal (`> 10`), Low Stock Alert (`<= 5`, warning badge), Out of Stock (`0`, destructive badge).
- **Quick Adjustment Drawer / Modal**:
  - Selecting an item opens the adjustment drawer:
  - Shows current available per location.
  - Adjustment mode: `Add stock (+)` or `Set exact (=)`.
  - Reason Code Select (**Mandatory**): `Received from supplier`, `Damaged goods`, `Inventory count audit`, `Customer return`, `Promotion reservation`.
  - Internal Notes (optional textarea).
  - Audit stamp: Displays "Adjustment by Staff: John Doe at 14:22 29/10/2026".

### 4.5 Screen 5: Order Detail & Split-Location Fulfillment (`/admin/orders/:id`)

- **Purpose**: Trung tâm điều phối chi tiết đơn hàng, xử lý đóng gói đa kho (split-fulfillment), kiểm tra dòng tiền/thanh toán, và thực hiện hoàn tiền (refund) hoặc huỷ đơn (cancellation) có bảo vệ an toàn giao dịch.
- **Header**:
  - Breadcrumbs: `Trang chủ > Đơn hàng > #{order_number}` (e.g. `#1005`).
  - Order Number: Mã đơn hàng tự sinh từ sequence `font-mono text-xl font-bold text-foreground` (`#1005`).
  - Date Stamp: Thời gian tạo đơn định dạng `font-mono text-xs text-muted-foreground` (e.g. `01/11/2026, 14:22`).
  - **Ba trục trạng thái độc lập (Decoupled 3-Axis Status Badges - Hiển thị riêng biệt, tuyệt đối không gộp)**:
    1. **Trục trạng thái vòng đời (`status`)**:
       - `open`: Badge Neutral `border-border bg-surface-raised text-foreground font-semibold text-xs` ("Đang mở").
       - `archived`: Badge Muted `border-border bg-muted text-muted-foreground font-medium text-xs` ("Đã lưu trữ").
       - `cancelled`: Badge Destructive `border-destructive/40 bg-destructive-soft text-destructive font-semibold text-xs` ("Đã huỷ").
    2. **Trục trạng thái tài chính (`financial_status`)**:
       - `pending`: Badge Warning `border-warning/40 bg-warning-soft text-warning font-semibold text-xs` ("Chờ thanh toán").
       - `paid`: Badge Success `border-success/40 bg-success-soft text-success font-semibold text-xs` ("Đã thanh toán").
       - `partially_refunded`: Badge Warning-soft `border-warning/40 bg-warning-soft text-warning font-medium text-xs` ("Hoàn tiền một phần").
       - `refunded`: Badge Muted `border-border bg-muted text-muted-foreground font-medium text-xs` ("Đã hoàn tiền").
    3. **Trục trạng thái giao hàng (`fulfillment_status`)**:
       - `unfulfilled`: Badge Surface Raised `border-border bg-surface-raised text-fg-secondary font-medium text-xs` ("Chưa giao hàng").
       - `partially_fulfilled`: Badge Accent `border-accent/40 bg-accent-soft text-accent font-medium text-xs` ("Giao một phần").
       - `fulfilled`: Badge Success `border-success/40 bg-success-soft text-success font-semibold text-xs` ("Đã giao hàng").
  - Action Buttons:
    - Primary: `[ Giao hàng (Fulfill items) ]` (chỉ hiển thị khi `fulfillment_status != 'fulfilled'` và `status == 'open'`).
    - Secondary: `[ Hoàn tiền (Refund) ]` (chỉ hiển thị khi `financial_status` là `paid` hoặc `partially_refunded`).
    - Destructive: `[ Huỷ đơn (Cancel order) ]` (chỉ cho phép khi `fulfillment_status == 'unfulfilled'`).
    - Action Menu `...`: In hóa đơn/phiếu giao hàng, Lưu trữ/Mở lại đơn hàng.
- **Cột chính (Trái - 2/3):**
  - **Card 1: Quản lý đóng gói & Kiện hàng (Fulfillment Packages Management)**:
    - Hiển thị danh sách các kiện hàng đã xuất kho (`order_fulfillments`):
      - Kiện 1: Kho xuất (`location_name`), Nhà vận chuyển (manual entry MVP: `VNPost`, `GHTK`, `GHN`, `Viettel Post`), Mã vận đơn (`tracking_number`), Trạng thái (`success`), Ngày đóng gói.
      - Danh sách mặt hàng trong kiện kèm số lượng đã giao.
    - Danh sách mặt hàng chưa đóng gói (`unfulfilled_items`):
      - Hiển thị các sản phẩm còn lại cần xuất kho (`quantity - fulfilled_quantity > 0`).
      - Nút `[ Giao hàng ]` kích hoạt `FulfillmentModal`.
  - **Modal Giao hàng tách kiện (Split-Shipment Fulfillment Modal)**:
    - Chọn kho xuất hàng (`location_id` - hiển thị số tồn khả dụng tại từng kho).
    - Danh sách các item với ô nhập số lượng xuất kho (`quantity` validate không vượt quá số lượng chưa giao).
    - Đơn vị vận chuyển (Dropdown chọn hoặc nhập tay) và Mã vận đơn (`tracking_number`).
    - Bấm xác nhận tạo `order_fulfillments` và cập nhật `fulfilled_quantity` trên từng dòng sản phẩm.
  - **Card 2: Danh sách mặt hàng trong đơn (Order Items Table - Snapshot)**:
    - Bảng hiển thị thông tin snapshot bất biến (không join `products` để tránh lệch dữ liệu lịch sử):
      - Col 1: Tên sản phẩm snapshot (`product_title`) + Tên biến thể (`variant_title`).
      - Col 2: Mã SKU snapshot (`sku`, `font-mono text-xs`).
      - Col 3: Đơn giá snapshot (`unit_price`, `font-mono text-xs text-foreground`).
      - Col 4: Số lượng đặt & Đã giao: `{fulfilled_quantity} / {quantity}` (`font-mono text-xs`).
      - Col 5: Giảm giá dòng (`total_discount`).
      - Col 6: Thành tiền: `unit_price * quantity - total_discount` (`font-mono text-xs font-semibold text-right pr-4`).
  - **Card 3: Bảng kê tài chính & Dòng tiền (Financial Breakdown Card)**:
    - Tạm tính mặt hàng (`subtotal_price`), Giảm giá voucher (`total_discounts`), Phí vận chuyển (`total_shipping`), Thuế VAT (`total_tax`), và Tổng tiền thanh toán (`total_price`, `font-mono text-base font-bold text-foreground`).
    - Phương thức thanh toán: Badge phương thức (`VNPay`, `COD`, `Chuyển khoản`).
    - Lịch sử hoàn tiền: Danh sách các bản ghi hoàn tiền từ bảng `order_refunds` (Số tiền hoàn, Lý do, Nhân viên thực hiện, Ngày giờ, Có hoàn kho hay không).
- **Sidebar (Phải - 1/3):**
  - **Card 1: Thông tin khách hàng Snapshot (Customer Snapshot Card)**:
    - Tên khách hàng snapshot: `customer_name` (Bắt buộc NOT NULL, không bị đổi khi profile khách hàng thay đổi).
    - Email liên hệ: `customer_email` (`font-mono text-xs text-muted-foreground`).
    - Số điện thoại: `customer_phone` (`font-mono text-xs text-foreground`).
    - Link điều hướng sang hồ sơ danh bạ `/admin/customers/$customerId` (nếu khách hàng còn trong hệ thống).
  - **Card 2: Địa chỉ giao hàng (Shipping Address Card)**:
    - Địa chỉ giao hàng snapshot: `shipping_address` (Bắt buộc NOT NULL và check `length(btrim) > 0`). Hiển thị chi tiết địa chỉ để in nhãn đóng gói.
  - **Card 3: Ghi chú đơn hàng (Order Notes)**:
    - Ghi chú từ khách hàng lúc đặt đơn hoặc ghi chú nội bộ của nhân viên.
- **Các Dialog thao tác đặc biệt có bảo vệ an toàn (Critical Mutation Dialogs)**:
  1. **Dialog Hoàn tiền (`Refund Dialog` - 2-step confirmation)**:
     - Header: "Hoàn tiền cho đơn hàng #{order_number}".
     - Tóm tắt tài chính: Tổng tiền đơn (`total_price`), Số tiền đã hoàn luỹ kế, Số tiền tối đa có thể hoàn còn lại (`total_price - sum(refunds)`).
     - Ô nhập số tiền hoàn (`amount`): Input số tiền VNĐ $> 0$, validate nghiêm ngặt không vượt quá số dư tối đa có thể hoàn. Khi hoàn đủ 100%, hệ thống tự động chuyển `financial_status -> 'refunded'`.
     - Checkbox hoàn kho (`Restock items`): Bật/Tắt hoàn lại số lượng tồn kho (khi bật, tự động ghi nhận vào Sổ cái `inventory_adjustments` với `reason = "received"` và `reference_id = refund.id`).
     - Lý do hoàn tiền (`reason`): Bắt buộc (Khách đổi ý, Hàng lỗi/hư hỏng, Hoàn tiền cước...).
     - Xác nhận 2 bước: Bước 1 xem xét tổng hợp tác động -> Bước 2 bấm nút xác nhận `Xác nhận hoàn {amount} ₫`.
  2. **Dialog Huỷ đơn hàng (`Cancel Order Dialog` - 2-step confirmation)**:
     - Header: "Huỷ đơn hàng #{order_number}".
     - _Điều kiện chặn an toàn_: Chỉ cho phép huỷ khi `fulfillment_status == 'unfulfilled'`. Nếu đã giao hàng một phần hoặc toàn bộ, hệ thống chặn huỷ đơn.
     - _Ràng buộc hoàn tiền bắt buộc_: Nếu đơn đã thanh toán (`paid` hoặc `partially_refunded`), hệ thống bắt buộc kích hoạt `refundRemaining: true` để hoàn trả toàn bộ số tiền còn lại trong cùng một transaction, tự động chuyển `financial_status -> 'refunded'` và `status -> 'cancelled'`.
     - Checkbox Restock: Hoàn trả số lượng các mặt hàng chưa giao về kho hàng.
     - Lý do huỷ đơn: Dropdown (Khách hàng yêu cầu, Nghi ngờ gian lận, Hết hàng trong kho, Khác).
     - Xác nhận 2 bước: Cảnh báo "Hành động này sẽ vô hiệu hoá đơn hàng và không thể hoàn tác" kèm nút đỏ `Huỷ đơn hàng`.

### 4.6 Screen 6: Discount & Voucher Editor (`/admin/discounts/new`, `/admin/discounts/:discountId`)

- **Purpose**: Tạo mới hoặc chỉnh sửa mã giảm giá / voucher khuyến mãi (Promotional Coupons & Automatic Discounts).
- **Layout Shell**: 2 cột bất đối xứng (2/3 Cột chính bên trái, 1/3 Sidebar bên phải), theo đúng wireframe `07-discount-editor.svg` và chuẩn form editor của hệ thống.
- **Header**:
  - Breadcrumbs: `Trang chủ > Khuyến mãi > {Tạo mã giảm giá | Mã giảm giá}`.
  - Back Button: Mũi tên quay lại `/admin/discounts`.
  - Status Indicator: Badge trạng thái suy ra (`discountStatusOf`): `Active` (Success), `Scheduled` (Warning), `Expired` (Muted), `Disabled` (Surface Raised).
- **Cột chính (Trái - 2/3):**
  - **Card 1: Mã voucher & Tên chương trình (Voucher Code & Title)**:
    - Tiêu đề chương trình (`Title`): Ô nhập bắt buộc (e.g. "Ưu đãi Flash Sale Tháng 11").
    - Mã giảm giá (`Code`): Ô nhập chữ in hoa monospace (`font-mono uppercase`).
      - Nút `Tạo mã ngẫu nhiên (Generate Random Code ↺)`: Sinh mã ngẫu nhiên dạng chữ và số viết hoa (e.g. `PROMO-8X9K2`, `SALE-4921`).
      - Validation: Tự động chuẩn hoá `trim().toUpperCase()`. Backend kiểm tra unique case-insensitive `lower(code)` và map lỗi duplicate `23505` thành `CONFLICT` `data.field = "code"`.
  - **Card 2: Loại & Giá trị giảm giá (Discount Type & Value)**:
    - **Loại chiết khấu (Type Segmented Control)**:
      1. `Phần trăm (%)` (`percentage`): Nhập số từ 1 - 100%.
      2. `Số tiền cố định (₫)` (`fixed_amount`): Nhập số tiền VNĐ $> 0$.
      3. `Miễn phí vận chuyển` (`free_shipping`): Miễn phí vận chuyển cho đơn hàng đạt điều kiện.
    - **Phạm vi áp dụng (Applies to - RadioGroup)**:
      - `all_products`: Toàn bộ sản phẩm trong cửa hàng.
      - `specific_collections`: Áp dụng cho các danh mục được chọn (mở modal chọn danh mục).
      - `specific_products`: Áp dụng cho các sản phẩm/biến thể cụ thể.
  - **Card 3: Điều kiện áp dụng tối thiểu (Minimum Requirements)**:
    - Radio options:
      1. `Không có điều kiện tối thiểu` (`none`)
      2. `Giá trị đơn hàng tối thiểu (₫)` (`minimum_amount`): Input số tiền (validate đơn hàng subtotal, nếu không đạt ném mã lỗi `MIN_SPEND_NOT_MET`).
      3. `Số lượng sản phẩm tối thiểu` (`minimum_quantity`): Input số lượng item tối thiểu trong giỏ hàng.
  - **Card 4: Giới hạn lượt sử dụng (Usage Limits & Restrictions)**:
    - Checkbox 1: `Giới hạn tổng số lượt sử dụng mã này` (e.g. `100` lượt).
      - _Kiểm soát sự thật_: Khi số lượt dùng đã ghi nhận trong bảng `discount_usage_records` đạt ngưỡng, hệ thống ném mã lỗi chính xác `VOUCHER_EXHAUSTED`.
    - Checkbox 2: `Giới hạn 1 lượt dùng cho mỗi khách hàng` (`usage_limit_per_customer: 1`).
- **Sidebar (Phải - 1/3):**
  - **Card 1: Thời gian hiệu lực (Active Time Window)**:
    - Ngày & Giờ bắt đầu (`start_date`): Bắt buộc (mặc định thời điểm hiện tại).
    - Checkbox `Đặt ngày kết thúc (Set end date)`: Khi bật, hiển thị ô chọn Ngày & Giờ kết thúc (`end_date`). Validate bắt buộc `end_date > start_date`.
  - **Card 2: Trạng thái kích hoạt (Active Toggle)**:
    - `Switch` component: Bật / Tắt `is_active`.
    - _Lưu ý kiến trúc cốt lõi_: Cơ sở dữ liệu chỉ lưu cờ `is_active` (boolean). Các trạng thái `Scheduled` (chưa đến `start_date`) và `Expired` (quá `end_date`) là **trạng thái được suy ra động** thông qua helper thuần `discountStatusOf({isActive, startDate, endDate}, now)` dùng chung giữa backend và frontend, tuyệt đối không lưu trạng thái tĩnh vào DB để tránh sai lệch thời gian.
  - **Card 3: Tóm tắt hành vi thời gian thực (Real-time Summary Prose Card)**:
    - Khối widget xem trước mô tả chi tiết bằng văn bản tự nhiên theo thời gian thực (giống `07-discount-editor.svg`):
      `"Giảm 50.000 ₫ cho toàn bộ đơn hàng • Đơn tối thiểu từ 200.000 ₫ • Giới hạn 100 lượt dùng (1 lượt/khách) • Hiệu lực ngay khi lưu"`
- **Thanh thao tác gắn đáy (Sticky Bottom Form Footer)**:
  - Cố định ở đáy màn hình khi form có thay đổi chưa lưu (`dirty state`):
    `[Có thay đổi chưa lưu] ---------------------- [ Huỷ bỏ ] [ Lưu khuyến mãi ]`
- **Xoá khuyến mãi**: Nút "Xoá khuyến mãi này" mở `AlertDialog` xác nhận 2 bước.

### 4.7 Screen 7: Marketing Campaign & Promotional Banners (`/admin/campaigns`)

- **Tabs**: `Campaigns` | `Banners`.
- **Campaign Table**: Title, Status (`Scheduled`, `Active`, `Ended`), Date Range, Budget, Attributed Orders, Revenue Generated.
- **Banner Placement Manager**:
  - Visual layout picker: `Homepage Hero Carousel`, `Category Top Banner`, `Cart Drawer Announcement`.
  - Media Upload: High-res desktop asset (1920x600) + mobile asset (750x600).
  - Target URL link with automatic UTM parameters (`?utm_source=shop_admin&utm_campaign=flash_sale`).
  - Active time window scheduler.

### 4.8 Screen 8: Store Settings & Staff RBAC (`/admin/settings`)

- **Sub-navigation Tabs**: `General` (`settings.tab_general`) | `Locations` (`settings.tab_locations`) | `Shipping & Delivery` (`settings.tab_shipping`) | `Taxes` (`settings.tab_tax`) | `Payments` (`settings.tab_payments`) | `Staff & Permissions (RBAC)` (`settings.tab_staff`).
- **Staff & Permissions (RBAC)**:
  - Table of active staff members (40px standard row height):
    - Col 1: Avatar + Tên + Email (`font-mono text-xs text-muted-foreground`).
    - Col 2: Role Badge (`Owner`: Slate, `Manager`: Blue, `Fulfillment`: Amber, `Marketing`: Emerald).
    - Col 3: Status Badge (`Active`: `border-success/40 bg-success-soft text-success`, `Invited`: `border-warning/40 bg-warning-soft text-warning`, `Suspended`: `border-border bg-muted text-muted-foreground`).
    - Col 4: Two-Factor (2FA) status indicator.
    - Col 5: Last active timestamp.
    - Col 6: Thao tác dropdown `...` ("Chỉnh sửa vai trò", "Tạm khoá tài khoản", "Xoá nhân sự" - mở AlertDialog xác nhận 2 bước).
  - Action: `+ Invite Staff Member` dialog:
    - Form inputs: Email (`Input type="email"`), Role (`Select` với các options kèm chú thích tóm tắt quyền hạn từng role ngay bên dưới ô chọn).
  - Role Permission Matrix Visualizer:
    - _Owner_: Full system control, financial statements, billing, audit deletion (denied).
    - _Manager_: Catalog edit, order cancellations, manual discount creation, settings (partial).
    - _Fulfillment_: View orders, create shipments, adjust inventory stock, products (read-only), customers (order context only), no settings.
    - _Marketing_: Create discounts, edit campaigns, view customer segments, no stock adjustments, no settings/audit logs.
- **Locations Tab**:
  - Multi-location warehouse registry.
  - Add Location dialog (Name, Physical Address, Fulfillment Origin toggle, Default Location flag).

### 4.9 Screen 9: Collection Catalog List (`/admin/collections`)

- **Purpose**: Manage merchandise collections (Manual curation & Smart automated rule-based groups).
- **Header**:
  - Title: "Danh mục sản phẩm" (`Collections`).
  - Subtitle: "Nhóm sản phẩm để tối ưu hoá điều hướng khách hàng và chiến dịch khuyến mãi."
  - Primary Action: `+ Tạo danh mục` (`+ Create Collection`) button (`/admin/collections/new`).
    - _RBAC Guard_: Chỉ hiển thị/kích hoạt với vai trò có quyền `collections:write` (`Owner`, `Manager`). Ẩn hoặc disable với `Marketing` (Read Only) và `Fulfillment` (Hidden).
- **Search & Filter Bar (URL Search Params driven: `?q=&type=&status=`):**
  - Search Input: Tìm kiếm theo tiêu đề (`title`) hoặc đường dẫn (`slug`).
  - Collection Type Filter: Tabs hoặc Select (`All` | `Manual` / `Thủ công` | `Smart` / `Tự động`).
  - Status Filter: `All` | `Published` | `Draft`.
- **Table Structure (Standard 40px row height: `h-10 py-0`):**
  - Col 1 (Thumbnail): Ảnh đại diện 32x32px (`rounded-md object-cover bg-muted border border-border/40` hoặc icon `FolderTree` khi chưa có ảnh).
  - Col 2 (Tiêu đề & Slug):
    - Tên danh mục: `text-sm font-semibold text-foreground hover:underline`.
    - Slug: `text-xs text-muted-foreground font-mono` (`/collections/{slug}`).
  - Col 3 (Loại danh mục):
    - `Smart`: Badge token chuẩn Accent (`border-accent/40 bg-accent-soft text-accent font-medium text-xs`) kèm icon `Sparkles` 12px.
    - `Manual`: Badge token chuẩn Muted (`border-border bg-muted text-fg-secondary font-medium text-xs`) kèm icon `Layers` 12px.
  - Col 4 (Số lượng sản phẩm):
    - Badge/Text đếm số sản phẩm gán vào danh mục (`font-mono text-xs text-foreground font-medium`, ví dụ `24 sản phẩm`).
  - Col 5 (Trạng thái phát hành):
    - `Published`: Badge token Success (`border-success/40 bg-success-soft text-success`).
    - `Draft`: Badge token Draft (`border-border bg-surface-raised text-fg-secondary`).
  - Col 6 (Cập nhật lần cuối): Timestamp định dạng ngày giờ (`text-xs text-muted-foreground font-mono`).
  - Col 7 (Thao tác): Nút `...` (DropdownMenu):
    - `Chỉnh sửa` -> điều hướng đến `/admin/collections/$collectionId`.
    - `Xoá danh mục` -> Kích hoạt `AlertDialog` xác nhận 2 bước:
      - Cảnh báo: "Xoá danh mục {title} sẽ không xoá các sản phẩm bên trong cửa hàng. Thao tác này không thể hoàn tác."
      - Nút huỷ và nút xác nhận màu đỏ: `Xoá danh mục`.
- **Empty States**:
  - Khi chưa có danh mục: Biểu tượng `FolderTree` tinh gọn trong vòng tròn `bg-muted/60`, tiêu đề "Chưa có danh mục nào", dòng phụ "Tạo danh mục để phân loại sản phẩm và áp dụng mã giảm giá.", nút `+ Tạo danh mục đầu tiên`.
  - Khi không khớp bộ lọc: "Không tìm thấy danh mục phù hợp" kèm nút "Xoá bộ lọc".

### 4.10 Screen 10: Collection Detail & Rule Editor (`/admin/collections/new`, `/admin/collections/:collectionId`)

- **Purpose**: Tạo mới hoặc chỉnh sửa danh mục sản phẩm, cấu hình bộ quy tắc tự động (Smart Rule Engine) hoặc gán sản phẩm thủ công (Manual Picker).
- **Layout Shell**: 2 cột bất đối xứng (2/3 Cột chính bên trái, 1/3 Sidebar bên phải), tuân thủ chặt chẽ pattern của Product Editor.
- **Header**:
  - Breadcrumbs: `Trang chủ > Danh mục > {Tạo danh mục mới | Tên danh mục}`.
  - Back Button: Mũi tên quay lại `/admin/collections`.
  - Status Indicator: Badge `Đang hiển thị (Published)` hoặc `Bản nháp (Draft)`.
- **Cột chính (Trái - 2/3):**
  - **Card 1: Thông tin chung (General Information)**:
    - Tiêu đề (`Title`): Ô nhập liệu bắt buộc. Tự động sinh `slug` khi người dùng nhập tiêu đề (nếu slug chưa bị ghi đè thủ công).
    - Đường dẫn (`Slug`): Input có tiền tố `/collections/`, validate định dạng slug chuẩn (`^[a-z0-9]+(?:-[a-z0-9]+)*$`).
    - Mô tả (`Description`): `Textarea` tối thiểu 3 dòng, hỗ trợ nhập mô tả danh mục phục vụ SEO và hiển thị trang storefront.
  - **Card 2: Loại danh mục (Collection Type)**:
    - Điều khiển `RadioGroup`:
      1. `Thủ công (Manual)`: "Chọn và thêm từng sản phẩm vào danh mục này theo nhu cầu."
      2. `Tự động (Smart)`: "Tự động gom các sản phẩm thoả mãn tập quy tắc điều kiện."
  - **Card 3A (Nếu chọn Tự động - Smart Collection): Bộ dựng quy tắc (Rule Builder Card)**:
    - **Điều kiện khớp (Match Policy)**:
      - `RadioGroup` hoặc `Segmented`:
        - `all`: "Tất cả điều kiện (AND - sản phẩm phải thoả mãn toàn bộ quy tắc)"
        - `any`: "Bất kỳ điều kiện nào (OR - sản phẩm chỉ cần thoả mãn ít nhất một quy tắc)"
    - **Danh sách dòng quy tắc (Rule Rows List)**:
      - Mỗi dòng quy tắc gồm:
        - `Cột (Field)` Select:
          - `Tiêu đề sản phẩm` (`title`)
          - `Giá bán` (`price`)
          - `Thẻ (Tag)` (`tag`)
          - `Nhà cung cấp` (`vendor`)
        - `Toán tử (Relation)` Select:
          - Nếu `title`: `chứa` (`contains`), `bằng` (`equals`)
          - Nếu `price`: `lớn hơn` (`greater_than`), `nhỏ hơn` (`less_than`), `bằng` (`equals`)
          - Nếu `tag`: `bằng` (`equals`)
          - Nếu `vendor`: `bằng` (`equals`), `chứa` (`contains`)
        - `Giá trị (Condition)` Input: Text hoặc Number tùy theo trường được chọn.
        - `Nút xoá dòng` (Icon thùng rác, disable nếu chỉ còn đúng 1 dòng quy tắc).
      - Action: `+ Thêm điều kiện` (Nút phụ viền nét đứt hoặc outline).
    - **Thanh xem trước kết quả trực tiếp (Live Match Preview)**:
      - Callout box nhỏ hiển thị số sản phẩm khớp:
        - "Ước tính: **{count} sản phẩm đang hoạt động (Active)** khớp với tập quy tắc này." (Gọi procedure `previewCollectionRule`).
        - Chú thích: Quy tắc chỉ áp dụng cho sản phẩm ở trạng thái Active.
  - **Card 3B (Nếu chọn Thủ công - Manual Collection): Danh sách sản phẩm được chọn**:
    - Action bar: `+ Chọn sản phẩm` (Nút kích hoạt `ProductPickerModal`).
    - Bảng sản phẩm đã chọn (Thumbnail, Tên sản phẩm, Giá, Trạng thái, Thao tác gỡ bỏ `Remove`).
    - Hỗ trợ sắp xếp vị trí hiển thị sản phẩm (`position`).
- **Sidebar (Phải - 1/3):**
  - **Card 1: Trạng thái phát hành (Publishing Status)**:
    - `Switch` component: Bật / Tắt `is_published`.
    - Chú thích rõ: "Khi bật, danh mục này sẽ xuất hiện trên thanh điều hướng và bộ lọc của cửa hàng."
  - **Card 2: Ảnh đại diện danh mục (Featured Image)**:
    - Khung tải ảnh đơn (Single image dropzone) tương tự Media Manager.
    - Nút `Thay ảnh` hoặc `Gỡ bỏ`.
- **Thanh thao tác gắn đáy (Sticky Bottom Form Footer):**
  - Cố định ở đáy màn hình khi có thay đổi chưa lưu (`dirty state`):
    `[Có thay đổi chưa lưu] ---------------------- [ Huỷ bỏ ] [ Lưu danh mục ]`
- **Khu vực thao tác nguy hiểm (Destructive Zone - chỉ khi chỉnh sửa danh mục đã có):**
  - Nút "Xoá danh mục này" mở `AlertDialog` xác nhận 2 bước để đảm bảo tính an toàn thao tác.

### 4.11 Screen 11: Multi-Location Inventory Overview (`/admin/inventory`)

- **Purpose**: Lưới tác vụ quản lý và điều phối tồn kho đa điểm (Multi-Location Inventory Grid) theo từng biến thể sản phẩm (SKU) và từng kho hàng vật lý. Hỗ trợ tra cứu nhanh, kiểm soát số lượng khả dụng / cam kết, cảnh báo kho thấp / hết hàng / âm tồn kho, và kích hoạt điều chỉnh số lượng.
- **Header**:
  - Title: "Quản lý tồn kho" (`Inventory`).
  - Subtitle: "Theo dõi và điều chỉnh mức tồn kho theo từng kho hàng và biến thể sản phẩm."
  - Action Buttons:
    - Secondary: "Chuyển kho" (`Transfer Stock` - kích hoạt modal chuyển kho giữa 2 chi nhánh).
    - Primary: "+ Điều chỉnh tồn kho" (`+ Adjust Stock` - mở dialog điều chỉnh nhanh).
    - _RBAC Guard_: Quyền `inventory:read` và `inventory:write` cấp cho `Owner`, `Manager`, và `Fulfillment`. Vai trò `Marketing` bị ẩn khỏi navigation và chặn 403 nếu truy cập trực tiếp.
- **Location Selector & Filter Bar (URL Search Params driven: `?locationId=&q=&stockStatus=&page=&pageSize=`):**
  - **Location Tabs / Selector**:
    - Danh sách kho hàng vật lý lấy động từ query `locations`: `Tất cả kho (All Locations)` | `Kho Quận 1 (Mặc định)` | `Kho Miền Bắc`...
    - Đồng bộ `locationId` lên search params. Khi chọn 1 kho cụ thể, bảng hiển thị tồn kho thực tế tại kho đó; khi chọn "Tất cả kho", bảng hiển thị tổng khả dụng (`Total Available`) trên toàn hệ thống.
  - **Search Input (`q`)**:
    - Ô tìm kiếm với icon Search: Lọc theo Tên sản phẩm, Tên biến thể (e.g. `Đen / L`), Mã SKU (`font-mono`), hoặc Mã vạch Barcode.
  - **Stock Status Filter Tabs**:
    - `All` (`Tất cả`): Hiển thị toàn bộ biến thể đang theo dõi tồn kho.
    - `Low Stock` (`Sắp hết hàng`): Các biến thể có số tồn khả dụng $\le$ ngưỡng cảnh báo (`low_stock_threshold`, mặc định $\le 5$).
    - `Out of Stock` (`Hết hàng`): Các biến thể có số tồn khả dụng $= 0$.
    - `In Stock` (`Còn hàng`): Các biến thể có số tồn khả dụng $> 5$.
- **Table Structure (Standard 40px row height: `h-10 py-0`):**
  - **Col 1 (Sản phẩm & Biến thể)**:
    - Thumbnail: 32x32px (`rounded-md object-cover bg-muted border border-border/40` hoặc icon `Package` fallback).
    - Tên sản phẩm: `text-sm font-semibold text-foreground truncate max-w-[240px]`.
    - Tên biến thể (nếu có option): Badge `bg-muted text-fg-secondary text-xs px-1.5 py-0.5 rounded font-normal` (e.g. `Đen / L`).
  - **Col 2 (Mã SKU & Barcode)**:
    - SKU: `font-mono text-xs font-medium text-foreground` (e.g. `HOODIE-BLK-L`).
    - Barcode (nếu có): `font-mono text-xs text-muted-foreground`.
  - **Col 3 (Kho hàng - Location)**:
    - Badge tên kho: `text-xs text-fg-secondary bg-surface-raised border border-border rounded px-2 py-0.5 font-medium` (hoặc badge "Đa kho" khi xem All Locations).
  - **Col 4 (Đã cam kết - Committed)**:
    - Số lượng sản phẩm nằm trong đơn hàng đã đặt nhưng chưa hoàn tất đóng gói: `font-mono text-xs text-fg-secondary text-right pr-4` (e.g. `2`).
  - **Col 5 (Tồn khả dụng - Available Stock)**:
    - Cột số liệu quan trọng nhất (F-pattern scan): căn phải, font monospace, cỡ chữ `text-sm font-semibold`.
    - Phân cấp Semantic Tokens theo mức tồn:
      - Tồn bình thường ($> 5$): `text-foreground`.
      - Tồn kho thấp ($1 \le \text{qty} \le 5$): Badge Warning chuẩn token (`border-warning/40 bg-warning-soft text-warning font-mono text-xs px-2 py-0.5 rounded-full font-semibold`) kèm icon `AlertTriangle` 12px.
      - Hết hàng ($= 0$): Badge Destructive chuẩn token (`border-destructive/40 bg-destructive-soft text-destructive font-mono text-xs px-2 py-0.5 rounded-full font-semibold`).
      - Âm tồn kho ($< 0$ - lỗi lệch kho hoặc xuất âm): Badge khẩn cấp (`bg-destructive text-destructive-foreground font-mono text-xs px-2 py-0.5 rounded-full font-bold`).
  - **Col 6 (Thao tác nhanh Inline)**:
    - Ô nhập số tồn kho trực tiếp có nút +/- stepper hoặc click vào số tồn để kích hoạt Popover/Dialog điều chỉnh nhanh.
    - _Nguyên tắc kiểm soát_: Bất kỳ thay đổi tồn kho nào đều phải ghi nhận Sổ cái (Ledger) kèm mã lý do (Reason code), không cho phép cập nhật ngầm mà không có audit trail.
  - **Col 7 (Thao tác - Actions)**:
    - DropdownMenu `...`:
      - `Điều chỉnh tồn kho` -> Mở Dialog điều chỉnh chi tiết cho biến thể này.
      - `Xem lịch sử thẻ kho (Ledger)` -> Mở Sheet xem nhật ký biến động kho của SKU tại kho đã chọn.
      - `Chuyển kho` -> Mở Modal chuyển kho với SKU này được điền sẵn.
- **Empty States**:
  - Khi chưa có dữ liệu tồn kho: Biểu tượng `Boxes` / `Warehouse` trong vòng tròn `bg-muted/60`, tiêu đề "Chưa có dữ liệu tồn kho", phụ đề "Thiết lập sản phẩm và vị trí kho hàng để bắt đầu theo dõi tồn kho.", nút CTA `+ Tạo sản phẩm` hoặc `Cấu hình kho hàng`.
  - Khi tìm kiếm/lọc không có kết quả: "Không tìm thấy mặt hàng phù hợp" kèm nút "Xoá bộ lọc".

### 4.12 Screen 12: Inventory Adjustment Dialog (`Adjustment Dialog & Transfer Modal`)

- **Purpose**: Cửa sổ thao tác ghi nhận biến động tồn kho (Inventory Ledger Transactions) tuân thủ bảo toàn dữ liệu (ACID transaction với `SELECT ... FOR UPDATE`), bắt buộc gắn mã lý do kiểm kê, và ghi nhận audit stamp nhân viên thực hiện.
- **1. Single Variant Adjustment Dialog (`<Dialog>` modal)**:
  - **Kích hoạt (Trigger)**: Nhấp nút "+ Điều chỉnh tồn kho" tại Header hoặc "Điều chỉnh" tại từng dòng trong bảng.
  - **Header Dialog**:
    - Tiêu đề: "Điều chỉnh số lượng tồn kho" (`Adjust Inventory Stock`).
    - Phụ đề ngữ cảnh: Hiển thị rõ mặt hàng và kho đang thao tác (e.g. `Oversized Hoodie - Đen / L` · SKU: `HOODIE-BLK-L` · Kho: `Kho Quận 1`).
  - **Form cấu hình (React Hook Form + Zod)**:
    - **Kho hàng áp dụng (Location Select)**:
      - Dropdown chọn kho hàng vật lý (nếu chưa cố định từ dòng đang chọn).
    - **Chế độ điều chỉnh (Adjustment Mode - RadioGroup Segmented)**:
      1. `Cộng / Trừ số lượng (Delta ±)`: Nhập số lượng tăng (+) hoặc giảm (-). Thích hợp khi nhập hàng lẻ hoặc xuất huỷ.
      2. `Đặt số lượng chính xác (= Set Exact)`: Nhập số lượng thực tế đếm được sau khi kiểm kê.
    - **Khung tính toán tồn kho động (Dynamic Calculation Preview)**:
      - Tồn hiện tại (`Current Available`): Hiển thị số tĩnh, e.g. `15` (`font-mono text-muted-foreground text-sm`).
      - Ô nhập liệu: `Input type="number"` (`font-mono text-base font-semibold w-full text-center h-10`).
      - Tồn mới dự kiến (`New Resulting Stock`):
        - Hiển thị công thức trực quan: `15 + (-3) = 12` (`font-mono text-sm font-semibold text-foreground`).
        - _Validation bảo vệ_: Nếu số tồn mới dự kiến $< 0$, báo lỗi trực tiếp `text-destructive text-xs mt-1`: "Số lượng tồn kho không thể âm. Vui lòng kiểm tra lại số liệu." và disable nút Lưu.
    - **Mã lý do điều chỉnh (Reason Code Select - Bắt buộc / Mandatory)**:
      - Select dropdown chuẩn hoá theo enum hệ thống (`INVENTORY_REASONS`):
        - `received`: Nhập hàng từ nhà cung cấp (`Received from supplier`)
        - `inventory_count`: Kiểm kê định kỳ / Cân đối kho (`Inventory count audit`)
        - `damaged`: Hàng hư hỏng / Tiêu huỷ (`Damaged goods write-off`)
        - `correction`: Điều chỉnh thủ công / Sai lệch (`Manual stock correction`)
        - `fulfillment`: Xuất kho giao hàng (`Order fulfillment` - hệ thống tự động gán khi hoàn tất đóng gói đơn)
        - `transfer`: Điều chuyển kho nội bộ (`Location transfer` - tự động gán cho 2 dòng ledger khi chuyển kho)
    - **Ghi chú nội bộ (Internal Note)**:
      - `Textarea` tùy chọn (tối đa 255 ký tự): Điền số hoá đơn nhập hàng, mã biên bản kiểm kê, hoặc giải trình nguyên nhân.
  - **Thông tin dấu vết kiểm toán (Audit Stamp Banner)**:
    - Thanh thông báo nhỏ `bg-muted/50 border border-border/60 rounded p-2 text-xs text-muted-foreground flex items-center gap-2`:
      - Icon `ShieldCheck` 14px.
      - Nội dung: "Biến động sẽ được ghi vào Sổ cái tồn kho bởi: **{staff_name} ({role})**."
  - **Footer Actions**:
    - Nút `Huỷ bỏ` (`variant="outline"`).
    - Nút `Lưu điều chỉnh` (`variant="default"`): Gọi procedure oRPC `inventory.adjustLevel` có concurrency lock (`FOR UPDATE`). Nút hiển thị trạng thái loading spinner khi mutation đang thực thi.
- **2. Location Transfer Modal (`Modal Chuyển kho`)**:
  - **Mục đích**: Điều chuyển số lượng biến thể giữa 2 kho hàng trong cùng 1 transaction nguyên tử (atomic transaction).
  - **Trường nhập liệu**:
    - Biến thể sản phẩm (SKU): Combobox tìm kiếm và chọn biến thể.
    - Kho xuất (`Source Location`): Dropdown chọn kho xuất hàng (hiển thị số tồn khả dụng hiện tại: `Kho Quận 1 (Còn 15)`).
    - Kho nhập (`Destination Location`): Dropdown chọn kho nhận hàng (tự động loại bỏ kho xuất khỏi danh sách options).
    - Số lượng chuyển (`Transfer Quantity`): Input số nguyên dương $> 0$, validate $\le$ số tồn khả dụng tại kho xuất.
    - Ghi chú điều chuyển (`Transfer Note`): Nhập mã phiếu vận chuyển nội bộ hoặc lý do.
  - **Thực thi**:
    - Procedure xử lý tự động tạo 2 dòng nhật ký Sổ cái đối ứng: 1 dòng trừ ở kho xuất (`reason: "transfer"`) và 1 dòng cộng ở kho nhập (`reason: "transfer"`), cùng mã `reference_id` đảm bảo tổng tồn toàn hệ thống không bị thất thoát.

### 4.13 Screen 13: Customer Directory & List (`/admin/customers`)

- **Purpose**: Danh bạ khách hàng tập trung (Customer Directory), phục vụ tra cứu thông tin liên hệ, phân loại bằng nhãn (tags), quản lý sổ địa chỉ, và theo dõi giá trị vòng đời khách hàng (Customer Lifetime Value).
- **Header**:
  - Title: "Khách hàng" (`Customers`).
  - Subtitle: "Quản lý hồ sơ khách hàng, địa chỉ giao nhận và dòng thời gian ghi chú chăm sóc khách hàng."
  - Action Buttons:
    - Primary: `+ Thêm khách hàng` (`+ Add customer`) -> điều hướng đến `/admin/customers/new`.
    - _RBAC Guard_:
      - `Owner`, `Manager`, `Marketing`: Có quyền xem và chỉnh sửa khách hàng (`customers:read`, `customers:write`).
      - `Fulfillment`: **Không có quyền truy cập Danh bạ** (BRD dòng 525: nhân viên đóng gói chỉ xem thông tin khách hàng trong ngữ cảnh đơn hàng - Order Context Only). Ẩn mục Khách hàng khỏi thanh điều hướng; nếu truy cập trực tiếp `/admin/customers`, chặn bằng view `403 Forbidden`.
- **Search & Filter Bar (URL Search Params driven: `?q=&tag=&page=&pageSize=`):**
  - **Search Input (`q`)**: Ô tìm kiếm nhanh với debounce: Tìm kiếm theo Tên (`firstName`, `lastName`), Email, hoặc Số điện thoại (`phone`).
  - **Tag Filter (`tag`)**: Lọc theo nhãn phân khúc khách hàng (e.g. `VIP`, `Khách sỉ`, `Thân thiết`).
  - **Phân trang (`page`, `pageSize`)**: Các mức 20/50/100 bản ghi mỗi trang, mặc định 50 bản ghi.
- **Table Structure (Standard 40px row height: `h-10 py-0`):**
  - **Col 1 (Họ tên & Avatar Initials)**:
    - Avatar tròn 28px (`rounded-full bg-muted border border-border/40 font-semibold text-xs flex items-center justify-center text-foreground`), hiển thị 2 ký tự đầu của tên.
    - Tên đầy đủ: `text-sm font-semibold text-foreground hover:underline cursor-pointer` (ghép `firstName` + `lastName`, hoặc "Chưa đặt tên" nếu để trống).
  - **Col 2 (Email)**:
    - Email liên hệ: `font-mono text-xs text-muted-foreground` (hoặc `—` nếu không có email).
  - **Col 3 (Số điện thoại - Phone)**:
    - Số điện thoại: `font-mono text-xs text-foreground` (hoặc `—` nếu không có).
  - **Col 4 (Địa chỉ chính - Default Location)**:
    - Tỉnh / Thành phố từ `defaultAddress`: `text-xs text-fg-secondary truncate max-w-[140px]` (e.g. `Hà Nội`, `Hồ Chí Minh`).
  - **Col 5 (Nhãn phân loại - Tags)**:
    - Hiển thị tối đa 2 tag đầu tiên: Badge nhỏ `text-xs bg-muted text-fg-secondary border border-border px-1.5 py-0.5 rounded font-normal` kèm badge đếm `+N` nếu có nhiều tag.
  - **Col 6 (Số đơn hàng - Orders)**:
    - Cột số liệu căn phải: `font-mono text-xs text-fg-secondary text-right pr-4`.
    - Trong MVP (Phase 5): Hiển thị `0` (Chức năng đơn hàng và đồng bộ số đơn sẽ kích hoạt ở Phase 7).
  - **Col 7 (Tổng chi tiêu - Total Spent)**:
    - Cột tiền tệ căn phải: `font-mono text-xs font-semibold text-foreground text-right pr-4`.
    - Trong MVP: Hiển thị `0 ₫` (Tính toán tự động từ đơn hàng hoàn tất ở Phase 7).
  - **Col 8 (Thao tác - Actions)**:
    - DropdownMenu `...`:
      - `Xem chi tiết hồ sơ` -> Điều hướng đến `/admin/customers/$customerId`.
      - `Thêm địa chỉ giao hàng` -> Mở dialog thêm địa chỉ.
      - `Ghi chú nội bộ` -> Mở form ghi chú.
- **Empty States**:
  - Khi chưa có khách hàng: Icon `Users` trong vòng tròn `bg-muted/60`, tiêu đề "Chưa có khách hàng nào", phụ đề "Khách hàng sẽ xuất hiện ở đây khi họ tạo tài khoản hoặc được thêm thủ công.", nút CTA `+ Thêm khách hàng đầu tiên`.
  - Khi tìm kiếm/lọc không có kết quả: "Không tìm thấy khách hàng phù hợp" kèm nút "Xoá bộ lọc".

### 4.14 Screen 14: Customer Detail, Address Book & Activity Timeline (`/admin/customers/$customerId`, `/admin/customers/new`)

- **Purpose**: Hồ sơ khách hàng chi tiết 360 độ (Customer 360 View), quản lý danh sách địa chỉ giao nhận (Address Book), và dòng thời gian ghi chú nội bộ (Staff Notes Timeline).
- **Layout Shell**: 2 cột bất đối xứng (2/3 Cột chính bên trái, 1/3 Sidebar bên phải), tuân thủ chặt chẽ pattern của Product & Collection Editor.
- **Header**:
  - Breadcrumbs: `Trang chủ > Khách hàng > {Tên khách hàng | Thêm khách hàng mới}`.
  - Back Button: Mũi tên quay lại `/admin/customers`.
  - Header Title: Tên đầy đủ của khách hàng kèm ID rút gọn monospace (`#cust-...`).
- **Cột chính (Trái - 2/3):**
  - **Card 1: Thông tin liên hệ cơ bản (General Contact Information)**:
    - Họ & Tên đệm (`firstName`) và Tên (`lastName`): 2 ô input song song (`grid grid-cols-2 gap-4`).
    - Email liên hệ (`email`): `Input type="email"` (validate định dạng, partial unique không trùng lặp khi có giá trị).
    - Số điện thoại (`phone`): `Input type="tel"` (hỗ trợ định dạng số điện thoại Việt Nam).
    - Thẻ phân loại (`tags`): Ô nhập nhãn với phím Enter để thêm tag (lưu dưới dạng mảng JSON).
  - **Card 2: Sổ địa chỉ giao hàng (Address Book Card)**:
    - Header Card: Tiêu đề "Sổ địa chỉ giao hàng" kèm nút `+ Thêm địa chỉ mới` (`variant="outline" size="sm"`).
    - Danh sách địa chỉ (`addresses`):
      - Mỗi địa chỉ là một khối thẻ con (`border rounded-md p-3.5 space-y-1.5 bg-surface`):
        - Hàng trên: Họ tên người nhận, Công ty (nếu có), Badge `Mặc định` bằng token Accent (`border-accent/40 bg-accent-soft text-accent text-xs font-semibold px-2 py-0.5 rounded`).
        - Dòng địa chỉ chi tiết: `addressLine1` (Địa chỉ nhà, số đường), `addressLine2` (Toà nhà, tầng nếu có).
        - Khu vực hành chính: `city` (Tỉnh / Thành phố), `province` (Quận / Huyện), `country` (mặc định `VN`), mã bưu chính `postalCode`.
        - Số điện thoại nhận hàng: `font-mono text-xs text-fg-secondary`.
    - **Dialog thêm địa chỉ mới (`Add Address Dialog`)**:
      - Form gồm: Họ tên người nhận, Tên công ty (tùy chọn), Địa chỉ dòng 1 (bắt buộc), Dòng 2, Tỉnh/Thành phố (bắt buộc), Quận/Huyện, Quốc gia (mặc định VN), Số điện thoại.
      - Checkbox `Đặt làm địa chỉ mặc định (isDefault)` (Hệ thống tự động hoán đổi cờ mặc định thông qua partial unique index).
  - **Card 3: Dòng thời gian ghi chú & Chăm sóc khách hàng (Notes Activity Timeline)**:
    - Header Card: Tiêu đề "Ghi chú nội bộ & Chăm sóc khách hàng" (`Staff Notes Timeline`).
    - **Khung tạo ghi chú mới (`New Note Input`)**:
      - `Textarea` nhập nội dung (tối đa 2.000 ký tự), placeholder: "Để lại ghi chú nội bộ về khách hàng (thói quen mua sắm, lưu ý vận chuyển, phản hồi CSKH)...".
      - Nút `Lưu ghi chú` (`variant="default" size="sm"`): Gọi procedure `customers.addNote`.
    - **Dòng thời gian dọc (Vertical Activity Timeline)**:
      - Đường line dọc nối các ghi chú `border-l-2 border-border ml-3 space-y-4 pl-4 mt-4`:
      - Mỗi mục ghi chú gồm:
        - Điểm mốc tròn nhỏ trên đường kẻ (`size-2.5 rounded-full bg-primary -left-[21px] relative`).
        - Header: Tên nhân viên tạo ghi chú `font-semibold text-xs text-foreground` (`staffName`), kèm timestamp ngày giờ (`text-xs text-muted-foreground font-mono`).
        - Nội dung ghi chú (`body`): `text-sm text-foreground whitespace-pre-wrap leading-relaxed bg-muted/40 p-3 rounded-md border border-border/50 mt-1`.
- **Sidebar (Phải - 1/3):**
  - **Card 1: Tổng quan chỉ số khách hàng (Customer Metrics Card)**:
    - Số đơn hàng đã đặt: Hiển thị `0` (`font-mono text-base font-semibold`).
    - Tổng chi tiêu tích luỹ: Hiển thị `0 ₫` (`font-mono text-base font-semibold text-foreground`).
    - Ngày tạo tài khoản / Tham gia: Định dạng ngày tháng (`text-xs font-mono text-muted-foreground`).
  - **Card 2: Ghi chú ban đầu (Initial Note - chỉ hiển thị ở màn `/new`)**:
    - Trường `note` cho phép nhập ngay ghi chú đầu tiên khi tạo mới khách hàng trong cùng transaction nguyên tử (`createCustomer`).
- **Thanh thao tác gắn đáy (Sticky Bottom Form Footer)**:
  - Cố định ở đáy màn hình khi form khách hàng có thay đổi chưa lưu (`dirty state`):
    `[Có thay đổi chưa lưu] ---------------------- [ Huỷ bỏ ] [ Lưu hồ sơ khách hàng ]`
- **Màn hình tạo mới khách hàng (`/admin/customers/new`)**:
  - Dùng chung layout form, cho phép nhập kết hợp: Thông tin liên hệ + Địa chỉ ban đầu + Ghi chú đầu tiên để tạo hồ sơ trọn vẹn trong một lượt submit.

### 4.15 Screen 15: Discount & Promotion Catalog List (`/admin/discounts`)

- **Purpose**: Bảng điều khiển quản lý toàn bộ mã giảm giá và chương trình khuyến mãi của cửa hàng.
- **Header**:
  - Title: "Khuyến mãi & Mã giảm giá" (`Discounts & Vouchers`).
  - Subtitle: "Tạo và quản lý các mã giảm giá, phiếu mua hàng và ưu đãi vận chuyển."
  - Action Button:
    - Primary: `+ Tạo mã giảm giá` (`+ Create discount`) -> điều hướng đến `/admin/discounts/new`.
    - _RBAC Guard_: Quyền `discounts:read` và `discounts:write` cấp cho `Owner`, `Manager`, và `Marketing`. Nhân viên đóng gói `Fulfillment` bị ẩn mục này và chặn 403 Forbidden.
- **Search & Filter Bar (URL Search Params driven: `?q=&type=&status=&page=&pageSize=`):**
  - **Search Input (`q`)**: Lọc theo Mã giảm giá (`code`, case-insensitive) hoặc Tiêu đề chương trình (`title`).
  - **Discount Type Tabs**: `All` | `Percentage` (`Phần trăm`) | `Fixed Amount` (`Số tiền`) | `Free Shipping` (`Miễn phí vận chuyển`).
  - **Status Tabs**:
    - `All` (`Tất cả`)
    - `Active` (`Đang áp dụng`): Khuyến mãi đang bật và trong thời gian hiệu lực.
    - `Scheduled` (`Đã lên lịch`): Khuyến mãi đang bật nhưng `now < start_date`.
    - `Expired` (`Đã hết hạn`): `now > end_date`.
    - `Disabled` (`Tạm tắt`): `is_active = false`.
      _(Tất cả trạng thái được tính toán bằng helper thuần `discountStatusOf`, không đọc từ cột DB)_.
- **Table Structure (Standard 40px row height: `h-10 py-0`):**
  - **Col 1 (Mã giảm giá & Tiêu đề)**:
    - Mã Code: `font-mono text-xs font-bold text-foreground bg-muted border border-border/60 px-2 py-0.5 rounded tracking-wider`.
    - Tiêu đề: `text-sm font-semibold text-foreground hover:underline cursor-pointer truncate max-w-[200px]`.
  - **Col 2 (Trạng thái - Status Badge)**:
    - `Active`: Badge Success (`border-success/40 bg-success-soft text-success font-medium text-xs`).
    - `Scheduled`: Badge Warning (`border-warning/40 bg-warning-soft text-warning font-medium text-xs`).
    - `Expired`: Badge Muted (`border-border bg-muted text-muted-foreground font-medium text-xs`).
    - `Disabled`: Badge Surface Raised (`border-border bg-surface-raised text-fg-secondary font-medium text-xs`).
  - **Col 3 (Loại & Mức giảm)**:
    - Hiển thị giá trị chiết khấu: `font-mono text-xs font-semibold text-foreground` (e.g. `15%`, `50.000 ₫`, `Free Shipping`).
  - **Col 4 (Điều kiện tối thiểu)**:
    - `text-xs text-fg-secondary`: "Đơn từ 200.000 ₫" hoặc "Từ 2 sản phẩm" hoặc "Không yêu cầu".
  - **Col 5 (Số lượt đã dùng - Redemptions / Usage)**:
    - Cột số liệu căn phải: `font-mono text-xs font-medium text-foreground text-right pr-4`.
    - Hiển thị: `{timesUsed} / {usageLimit}` (e.g. `24 / 100` hoặc `24 / ∞` nếu không giới hạn).
    - _Nguồn dữ liệu_: `timesUsed` là kết quả đếm trực tiếp (`count(*)`) từ bảng `discount_usage_records` qua index, không lưu bộ đếm độc lập để loại bỏ hoàn toàn rủi ro lệch số liệu.
  - **Col 6 (Thời gian hiệu lực - Date Range)**:
    - Khoảng thời gian: `font-mono text-xs text-muted-foreground` (e.g. `29/10/2026 - 15/11/2026` hoặc `Từ 29/10/2026`).
  - **Col 7 (Thao tác - Actions)**:
    - DropdownMenu `...`:
      - `Chỉnh sửa` -> `/admin/discounts/$discountId`.
      - `Bật / Tắt kích hoạt` (`Toggle Active`).
      - `Xoá khuyến mãi` -> Mở `AlertDialog` xác nhận 2 bước.
- **Empty States**:
  - Khi chưa có khuyến mãi: Icon `TicketPercent` / `Tag` trong vòng tròn `bg-muted/60`, tiêu đề "Chưa có mã giảm giá nào", phụ đề "Tạo mã giảm giá để thúc đẩy doanh số và giữ chân khách hàng.", nút CTA `+ Tạo mã đầu tiên`.
  - Khi tìm kiếm/lọc không có kết quả: "Không tìm thấy mã giảm giá phù hợp" kèm nút "Xoá bộ lọc".

### 4.16 Screen 16: Order Management & Dispatch List (`/admin/orders`)

- **Purpose**: Bảng tổng hành dinh điều phối đơn hàng (Order Dispatch & Management Table), theo dõi trạng thái dòng tiền và tiến độ giao hàng trên toàn hệ thống.
- **Header**:
  - Title: "Đơn hàng" (`Orders`).
  - Subtitle: "Theo dõi, xử lý và phân phối đơn hàng trên toàn bộ các kênh bán lẻ."
  - Action Buttons:
    - Primary: `+ Tạo đơn hàng` (`+ Create order`) -> điều hướng đến form tạo đơn.
    - Secondary: "Xuất danh sách" (`Export CSV`).
    - _RBAC Guard_: Quyền `orders:read` và `orders:write` cấp cho `Owner`, `Manager`. Vai trò `Fulfillment` có quyền xem và xử lý đơn (`orders:read`, `orders.fulfill`). Vai trò `Marketing` bị ẩn/chặn danh mục này.
- **Search & Filter Bar (URL Search Params driven: `?q=&financialStatus=&fulfillmentStatus=&status=&page=&pageSize=`):**
  - **Search Input (`q`)**: Ô tìm kiếm nhanh debounced: Lọc theo Mã đơn hàng (`#1001`), Tên khách hàng, SĐT, hoặc Email.
  - **Status Filter Tabs (Trục vòng đời `status`)**: `All` | `Open` (`Đang mở`) | `Archived` (`Đã lưu trữ`) | `Cancelled` (`Đã huỷ`).
  - **Financial Status Dropdown (`financialStatus`)**: `Tất cả thanh toán` | `Chờ thanh toán (Pending)` | `Đã thanh toán (Paid)` | `Hoàn tiền một phần` | `Đã hoàn tiền`.
  - **Fulfillment Status Dropdown (`fulfillmentStatus`)**: `Tất cả giao hàng` | `Chưa giao (Unfulfilled)` | `Giao một phần` | `Đã giao (Fulfilled)`.
  - **Phân trang (`page`, `pageSize`)**: Chuẩn 20/50/100 bản ghi mỗi trang, mặc định 20 hoặc 50.
- **Table Structure (Standard 40px row height: `h-10 py-0`):**
  - **Col 1 (Mã đơn hàng - Order Number)**:
    - Mã đơn: `font-mono text-xs font-bold text-foreground hover:underline cursor-pointer` (e.g. `#1001`, `#1002`).
  - **Col 2 (Ngày đặt hàng - Date)**:
    - Định dạng ngày giờ: `font-mono text-xs text-muted-foreground` (e.g. `01/11/2026, 14:30`).
  - **Col 3 (Khách hàng - Customer Snapshot)**:
    - Tên khách hàng: `text-sm font-semibold text-foreground truncate max-w-[160px]`.
    - SĐT / Email: `font-mono text-xs text-muted-foreground` hiển thị bên dưới hoặc tooltip.
  - **Col 4 (Thanh toán - Financial Status Badge)**:
    - Badge riêng biệt hiển thị chuẩn token:
      - `paid`: `border-success/40 bg-success-soft text-success font-semibold text-xs` ("Đã thanh toán").
      - `pending`: `border-warning/40 bg-warning-soft text-warning font-semibold text-xs` ("Chờ thanh toán").
      - `partially_refunded`: `border-warning/40 bg-warning-soft text-warning text-xs` ("Hoàn một phần").
      - `refunded`: `border-border bg-muted text-muted-foreground text-xs` ("Đã hoàn tiền").
  - **Col 5 (Giao hàng - Fulfillment Status Badge)**:
    - Badge riêng biệt hiển thị chuẩn token:
      - `unfulfilled`: `border-border bg-surface-raised text-fg-secondary font-medium text-xs` ("Chưa giao").
      - `partially_fulfilled`: `border-accent/40 bg-accent-soft text-accent font-medium text-xs` ("Giao một phần").
      - `fulfilled`: `border-success/40 bg-success-soft text-success font-semibold text-xs` ("Đã giao").
  - **Col 6 (Số lượng món - Items Count)**:
    - Cột số liệu căn phải: `font-mono text-xs text-fg-secondary text-right pr-4` (e.g. `3 món`).
  - **Col 7 (Tổng tiền - Total Price)**:
    - Cột tiền tệ căn phải: `font-mono text-xs font-semibold text-foreground text-right pr-4` (e.g. `420.000 ₫`).
  - **Col 8 (Thao tác - Actions)**:
    - DropdownMenu `...`:
      - `Xem chi tiết đơn hàng` -> `/admin/orders/$orderId`.
      - `In phiếu giao nhận / Hóa đơn`.
      - `Huỷ đơn hàng` (nếu đủ điều kiện `unfulfilled`).
- **Empty States**:
  - Khi chưa có đơn hàng: Icon `ShoppingBag` / `Receipt` trong vòng tròn `bg-muted/60`, tiêu đề "Chưa có đơn hàng nào", phụ đề "Đơn hàng mới từ các kênh bán hàng sẽ tự động xuất hiện tại đây.", nút CTA `+ Tạo đơn hàng đầu tiên`.
  - Khi tìm kiếm/lọc không có kết quả: "Không tìm thấy đơn hàng phù hợp" kèm nút "Xoá bộ lọc".

### 4.17 Screen 17: Store Logistics, Fiscal & Payment Configuration (`/admin/settings?tab=shipping|tax|payments`)

- **Purpose**: Cấu hình toàn diện hạ tầng vận hành hậu cần (Logistics Zones & Tiered Rates), chính sách thuế quan địa phương (Regional VAT & Inclusivity Rules), và cổng thanh toán giao dịch (COD, VietQR Bank Transfer, VNPay Gateway).
- **Wireframe Reference**: `.claude/specs/shop-admin-design/10-settings-logistics.svg`
- **Navigation & URL Contract (`settingsTabSchema`)**:
  - Tích hợp trực tiếp vào hệ thống sub-navigation tabs ngang tại `/admin/settings` (không dựng thanh tab riêng biệt):
    - `general`: Thông tin chung cửa hàng (`settings.tab_general`).
    - `locations`: Hệ thống kho bãi & địa điểm (`settings.tab_locations`).
    - `shipping`: Vận chuyển & Giao nhận (`settings.tab_shipping`).
    - `tax`: Thuế quan khu vực (`settings.tab_tax`).
    - `payments`: Phương thức thanh toán (`settings.tab_payments`).
    - `staff`: Nhân sự & Phân quyền RBAC (`settings.tab_staff`).
  - **Đồng bộ URL Search Params (Anti-useState)**:
    - Tham số `?tab=shipping`, `?tab=tax`, `?tab=payments` điều khiển active tab qua router search params. Mặc định giữ nguyên tab mặc định (`staff` hoặc `general`) nếu không có query param.
    - Chuyển tab cập nhật URL không gây tải lại trang: `navigate({ search: (prev) => ({ ...prev, tab: nextTab }) })`.
    - Khi các tab có nội dung thật, gỡ bỏ chúng khỏi vòng lặp placeholder `SETTINGS_TABS.filter(value !== "staff")` để tránh Base UI render đúp hai `TabsContent` cùng value.
  - **RBAC Enforcement**:
    - `Owner`: Toàn quyền xem và chỉnh sửa tất cả các tab Shipping, Tax, Payments, Staff.
    - `Manager`: Được xem cấu hình Shipping/Tax/Payments; quyền chỉnh sửa bị giới hạn hoặc yêu cầu uỷ quyền.
    - `Fulfillment`: Bị chặn hoàn toàn menu Cài đặt (`403 Forbidden` - chỉ thao tác xem/giao đơn hàng và điều chuyển kho).
    - `Marketing`: Bị chặn hoàn toàn menu Cài đặt (`403 Forbidden`).

---

#### 1. Tab Vận chuyển & Giao nhận (`settings.tab_shipping` - `?tab=shipping`)

- **Bố cục**: Dạng Card danh sách phân khu vực địa lý (Shipping Zones) kèm bảng biểu phí đa tầng (Tiered Rates Table) chuẩn 40px row (`h-10 py-0`).
- **Header Section**:
  - Title: "Khu vực & Biểu phí vận chuyển" (`Shipping Zones & Delivery Rates`).
  - Subtitle: "Quản lý các khu vực địa lý áp dụng giao hàng và bảng giá cước theo trọng lượng hoặc giá trị đơn hàng."
  - Primary Action: `+ Thêm khu vực vận chuyển` (`+ Add shipping zone`) -> Mở Dialog tạo khu vực mới (`name`, danh sách quốc gia/tỉnh thành `countries`).
- **Shipping Zone Card Container (`shipping_zones`)**:
  - Mỗi Zone đại diện cho 1 phạm vi giao hàng (e.g. "Toàn quốc (Nội địa Việt Nam)", "Nội thành Hà Nội & TP.HCM", "Quốc tế - Đông Nam Á").
  - Zone Header:
    - Tên khu vực: `text-sm font-semibold text-foreground`.
    - Badge phạm vi: Danh sách cờ/mã quốc gia (`VN`) hoặc số lượng vùng áp dụng (`font-mono text-xs text-muted-foreground`).
    - Action Menu: `+ Thêm biểu phí` (Outline button nhỏ) | `Sửa khu vực` | `Xoá khu vực` (Mở `AlertDialog` xác nhận 2 bước).
  - **Shipping Rates Table (`shipping_rates`)** - Chuẩn dòng 40px (`h-10 py-0`):
    - **Col 1 (Tên biểu phí - Rate Name)**:
      - `text-sm font-medium text-foreground` (e.g. "Giao hàng tiêu chuẩn", "Chuyển phát hoả tốc 2H", "Miễn phí vận chuyển đơn VIP").
    - **Col 2 (Loại biểu phí & Điều kiện - Rate Type & Bracket Conditions)**:
      - Badge loại biểu phí semantic:
        - `flat`: `border-border bg-surface-raised text-fg-secondary font-medium text-xs` ("Đồng giá").
        - `price_based`: `border-accent/40 bg-accent-soft text-accent font-medium text-xs` ("Theo giá trị đơn").
        - `weight_based`: `border-warning/40 bg-warning-soft text-warning font-medium text-xs` ("Theo trọng lượng").
      - Điều kiện ngưỡng (`min_value` – `max_value`):
        - Nếu `flat`: Hiển thị "Áp dụng cho mọi đơn hàng".
        - Nếu `price_based`: `font-mono text-xs text-muted-foreground` (e.g. `0 ₫ – 500.000 ₫` hoặc `≥ 500.000 ₫ (Không giới hạn)`).
        - Nếu `weight_based`: `font-mono text-xs text-muted-foreground` (e.g. `0.00 kg – 5.00 kg` hoặc `> 5.00 kg`).
    - **Col 3 (Cước phí - Rate Price)**:
      - Cột căn phải: `font-mono text-xs font-semibold text-foreground text-right pr-4` (e.g. `30.000 ₫`, `50.000 ₫` hoặc `0 ₫` kèm badge `Miễn phí` `border-success/40 bg-success-soft text-success text-2xs`).
    - **Col 4 (Thao tác - Actions)**:
      - Căn phải: Nút `Sửa` (kích hoạt chế độ **Inline Edit Row**) và Nút icon thùng rác `Xoá` (mở `AlertDialog` 2 bước).
- **Cơ chế Inline Edit Shipping Rate**:
  - Khi bấm `Sửa`, hàng hiện tại chuyển trạng thái tại chỗ thành form chỉnh sửa trực tiếp không điều hướng (Inline editing row):
    - Input `name`: `h-8 text-xs font-medium`.
    - Select `type`: `h-8 text-xs` (`flat`, `price_based`, `weight_based`).
    - Dual Input `min_value` / `max_value`: Disable khi chọn `flat`; hiện ô nhập số khi chọn `price_based` (₫) hoặc `weight_based` (kg). Ô `max_value` có thể để trống (tương đương vô cực).
    - Input `price`: `h-8 text-xs font-mono text-right` (đơn vị ₫).
    - Action Buttons: Nút `✓ Lưu` (`size-8 p-0 bg-primary text-primary-foreground`) và Nút `✕ Huỷ` (`size-8 p-0 variant-ghost`).
- **Trạng thái lỗi từng trường (Field Error Validation States)**:
  - `name`:
    - Trống: `border-destructive`, hiện `Tên biểu phí không được để trống` (`text-destructive text-xs mt-1`).
    - Quá dài: `Tên biểu phí tối đa 100 ký tự`.
  - `price`:
    - Giá trị âm: `Mức phí vận chuyển phải lớn hơn hoặc bằng 0 ₫`.
    - Sai định dạng: `Cước phí phải là số nguyên dương`.
  - `min_value`:
    - Giá trị âm: `Ngưỡng tối thiểu phải lớn hơn hoặc bằng 0`.
  - `max_value`:
    - Nhỏ hơn hoặc bằng `min_value`: `Ngưỡng tối đa phải lớn hơn ngưỡng tối thiểu ({min_value})`.
- **Empty States**:
  - Chưa có Zone nào: Icon `Truck` / `MapPin` trong vòng tròn `bg-muted/60`, tiêu đề "Chưa có khu vực vận chuyển nào", phụ đề "Thiết lập các khu vực và mức phí để khách hàng có thể chọn phương thức giao hàng khi thanh toán.", CTA `+ Thêm khu vực đầu tiên`.
  - Zone chưa có biểu phí: Callout cảnh báo nhỏ trong card: "Khu vực này chưa có cước phí. Khách hàng tại vùng này sẽ không thể đặt hàng cho đến khi có ít nhất một biểu phí hợp lệ." kèm nút `+ Thêm mức cước`.

---

#### 2. Tab Thuế quan khu vực (`settings.tab_tax` - `?tab=tax`)

- **Bố cục**: Bảng quản lý thuế suất vùng lãnh thổ (`tax_rates`) chuẩn dòng 40px (`h-10 py-0`), với cơ chế gộp thuế trực tiếp theo từng sắc thuế (Single source of truth: `tax_rates.is_inclusive`, không dùng switch cấu hình ảo cấp cửa hàng; `is_compound` lưu default `false` ở DB, không đưa lên UI).
- **Header Section**:
  - Title: "Thuế suất theo vùng lãnh thổ" (`Regional Tax Rates`).
  - Subtitle: "Quản lý thuế suất GTGT/VAT và thuế tiêu thụ đặc biệt theo quốc gia và vùng lãnh thổ. Hỗ trợ thuế gộp (inclusive) hoặc thuế tính thêm (exclusive)."
  - Primary Action: `+ Thêm thuế suất` (`+ Add Tax Rate`) -> Thêm dòng mới hoặc mở Dialog.
- **Bảng thuế suất vùng lãnh thổ (`tax_rates`)** - Chuẩn dòng 40px (`h-10 py-0`):
  - Cột bảng:
    - **Col 1 (Tên sắc thuế - Tax Name)**: `text-sm font-medium text-foreground` (e.g. "VAT Tiêu chuẩn (10%)", "VAT Ưu đãi công nghệ (8%)", "Thuế tiêu thụ đặc biệt").
    - **Col 2 (Vùng lãnh thổ áp dụng - Country / Region)**:
      - `text-xs font-semibold text-foreground` (e.g. "Việt Nam (VN) - Toàn quốc" hoặc tỉnh thành cụ thể như "Hà Nội", "TP. Hồ Chí Minh" từ `province`).
    - **Col 3 (Thuế suất - Tax Rate %)**:
      - Căn phải: `font-mono text-xs font-bold text-foreground text-right pr-4` (e.g. `10.00%`, `8.00%`, `5.00%`). Lưu trữ dưới dạng phân số thập phân `numeric(5,4)` (e.g. `0.1000` = 10%). Ô nhập giới hạn tối đa 2 chữ số thập phân (`8.33%` -> `0.0833`), chặn nhập quá 2 số lẻ.
    - **Col 4 (Cơ chế tính thuế - Inclusivity Badge)**:
      - Badge phân loại semantic theo `is_inclusive`:
        - `is_inclusive = true`: `border-accent/40 bg-accent-soft text-accent text-xs font-medium` ("Gồm thuế / Inclusive" - thuế đã nằm trong giá bán, tính theo công thức `tax = price - price / (1 + rate)`).
        - `is_inclusive = false`: `border-border bg-surface-raised text-fg-secondary text-xs` ("Cộng thêm / Exclusive" - thuế cộng thêm vào tổng đơn, tính theo công thức `tax = price * rate`).
    - **Col 5 (Thao tác - Actions)**:
      - Nút `Sửa` (Inline Edit) và Nút `Xoá` (AlertDialog 2 bước).
- **Cơ chế Inline Edit Tax Rate**:
  - Dòng thuế suất chuyển thành các ô nhập liệu tại chỗ:
    - Input `name`: `h-8 text-xs`.
    - Select `country` & `province`: Chọn quốc gia (`VN`) và tỉnh thành (hoặc "Toàn quốc").
    - Input `rate`: `h-8 text-xs font-mono text-right` (Nhập số phần trăm, e.g. `10` -> lưu `0.1000`, tối đa 2 chữ số thập phân).
    - Checkbox `is_inclusive`: "Đã bao gồm trong giá bán niêm yết (VAT inclusive)".
    - Action: `✓ Lưu` & `✕ Huỷ`.
- **Trạng thái lỗi từng trường (Field Error Validation States)**:
  - `name`:
    - Trống: `Tên loại thuế không được để trống`.
  - `country`:
    - Trống: `Vui lòng chọn quốc gia áp dụng thuế`.
  - `rate`:
    - Giá trị âm: `Thuế suất phải lớn hơn hoặc bằng 0%`.
    - Vượt ngưỡng: `Thuế suất không được vượt quá 100% (nhập từ 0 đến 100)`.
    - Định dạng: `Thuế suất tối đa 2 chữ số thập phân`.
- **Empty States**:
  - Khi chưa có dòng thuế suất nào: Icon `Percent` / `FileSpreadsheet` trong vòng tròn `bg-muted/60`, tiêu đề "Chưa cấu hình thuế suất", phụ đề "Thêm các mức thuế suất theo khu vực để hệ thống tự động bóc tách hoặc tính thuế cho đơn hàng.", nút CTA `+ Thêm thuế suất đầu tiên`.

---

#### 3. Tab Phương thức thanh toán (`settings.tab_payments` - `?tab=payments`)

- **Bố cục**: 3 Card cấu hình độc lập tương ứng với 3 nhà cung cấp thanh toán được hỗ trợ trong MVP: (1) COD, (2) Chuyển khoản VietQR, (3) Cổng VNPay.
- **Card 1: Thanh toán khi giao hàng (COD - Cash on Delivery)**:
  - Header: Icon `Banknote` + Title "Thanh toán tiền mặt khi giao hàng (COD)" + Switch `is_enabled`.
  - Trạng thái kích hoạt:
    - Khi Bật: Badge `Đang kích hoạt` (`border-success/40 bg-success-soft text-success`).
    - Khi Tắt: Badge `Tạm dừng` (`border-border bg-muted text-muted-foreground`).
  - Form Fields:
    - Textarea `instructions`: "Hướng dẫn thanh toán cho khách hàng" (Placeholder: "Khách hàng kiểm tra hàng và thanh toán tiền mặt trực tiếp cho nhân viên giao hàng khi nhận bưu kiện.").
    - Helper text: "Đoạn hướng dẫn này sẽ hiển thị trên trang thanh toán và trong email xác nhận đơn hàng."
  - Lỗi field:
    - `instructions` vượt quá 500 ký tự -> `text-destructive text-xs`: "Hướng dẫn thanh toán tối đa 500 ký tự".
- **Card 2: Chuyển khoản ngân hàng trực tiếp & VietQR (Bank Transfer)**:
  - Header: Icon `Building2` / `QrCode` + Title "Chuyển khoản qua tài khoản ngân hàng & Mã VietQR" + Switch `is_enabled`.
  - Trạng thái kích hoạt:
    - Khi Bật: Form cấu hình chi tiết tài khoản thụ hưởng hiển thị dạng lưới 2 cột.
  - Form Fields (`settings_json`):
    - `bank_name` (Select ngân hàng theo danh sách chuẩn NAPAS, e.g. Vietcombank, Techcombank, MB Bank, ACB, VPBank, etc.).
    - `account_number` (Input `font-mono`, chỉ chứa chữ số, e.g. `19036789999999`).
    - `account_holder` (Input uppercase font-mono, e.g. `NGUYEN VAN A`).
    - `branch` (Input text, tuỳ chọn, e.g. "Chi nhánh Hội Sở - Hà Nội").
    - `transfer_syntax` (Input `font-mono`, e.g. `DH{order_number}` - với chú thích: "Sử dụng token `{order_number}` để tự động điền mã đơn hàng vào nội dung chuyển khoản.").
  - **VietQR Interactive Live Mockup**:
    - Khung xem trước thẻ VietQR động bên cạnh form:
      - Hiển thị logo ngân hàng được chọn, khung QR chuẩn thanh toán nhanh 247, số tài khoản, chủ tài khoản và cú pháp mẫu (`DH1001`).
      - Cung cấp cái nhìn trực quan chính xác như khách hàng sẽ thấy tại trang checkout.
  - Lỗi field:
    - `bank_name`: "Vui lòng chọn ngân hàng thụ hưởng".
    - `account_number`:
      - Trống: "Số tài khoản không được để trống khi bật phương thức".
      - Chứa ký tự không phải số: "Số tài khoản chỉ bao gồm các chữ số".
      - Độ dài: "Số tài khoản từ 6 đến 20 chữ số".
    - `account_holder`: "Tên chủ tài khoản không được để trống (viết hoa không dấu)".
    - `transfer_syntax`: "Cú pháp chuyển khoản phải chứa token {order_number}".
- **Card 3: Cổng thanh toán điện tử VNPay (VNPay Payment Gateway)**:
  - Header: Icon `CreditCard` + Title "Cổng thanh toán điện tử VNPay (Thẻ ATM, QR, Visa/Mastercard)" + Switch `is_enabled`.
  - **Security Callout (Bất biến bảo mật)**:
    - Callout an ninh màu xanh Accent (`border-accent/40 bg-accent-soft text-accent`):
      - Icon `ShieldCheck`.
      - Nội dung: "Bảo mật thông tin thanh toán: Mã khóa bí mật (`VNPAY_HASH_SECRET`) được lưu trữ an toàn trong biến môi trường máy chủ và **không bao giờ được xuất ra giao diện hoặc API phía client**. Giao diện chỉ quản lý các thông số công khai của đơn vị kết nối."
  - Form Fields (`settings_json`):
    - Input `vnp_TmnCode` (Mã định danh website/Terminal ID do VNPay cấp, e.g. `FILIXER01`).
    - Switch `is_sandbox` ("Chế độ kiểm thử Sandbox"):
      - Khi bật: Endpoint trỏ về `https://sandbox.vnpayment.vn/paymentv2/vpcpay.html`.
      - Khi tắt: Endpoint trỏ về cổng thanh toán chính thức của VNPay.
    - **IPN Webhook URL Clipboard Box**:
      - Ô hiển thị URL cố định dạng `font-mono text-xs bg-muted border p-2.5 rounded-md flex items-center justify-between`:
        `https://<domain>/api/payments/vnpay/ipn` kèm Nút `[ Sao chép ]` (Copy to clipboard với Toast feedback).
      - Hướng dẫn kỹ thuật: "Cung cấp URL này cho kỹ thuật viên VNPay để nhận tín hiệu IPN tự động cập nhật trạng thái đơn hàng khi giao dịch thành công."
  - Lỗi field:
    - `vnp_TmnCode`:
      - Trống khi bật: "Mã website (vnp_TmnCode) là bắt buộc khi kích hoạt cổng VNPay".
      - Độ dài / Định dạng sai: "Mã TmnCode gồm đúng 8 ký tự chữ và số do VNPay cấp".

---

#### 4. Thanh thao tác gắn đáy (Sticky Bottom Settings Footer)

- Tương tự form Product Editor và Discount Editor, khi có bất kỳ thay đổi nào chưa lưu ở các trường input (`formState.isDirty`):
  - Thanh footer trượt lên từ đáy màn hình (`fixed bottom-0 inset-x-0 bg-background/95 backdrop-blur border-t border-border z-40 p-4`):
    - Trái: "Có thay đổi cấu hình chưa được lưu." (`text-sm text-muted-foreground font-medium`).
    - Phải: Nút `Huỷ bỏ` (`variant-outline`) và Nút `Lưu thay đổi` (`variant-default`, hiển thị spinner loading khi đang mutate).

---

### 4.18 Screen 18: Administrative Audit Trail & Forensic Activity Log (`/admin/audit-logs`)

- **Purpose**: Bảng nhật ký kiểm toán quản trị bất biến (Administrative Audit Trail & Forensic Activity Log), giám sát mọi biến động dữ liệu nhạy cảm trên hệ thống (giá bán sản phẩm, điều chỉnh sổ cái tồn kho, tạo/huỷ/hoàn tiền đơn hàng, cấp quyền nhân sự, và cấu hình thanh toán/thuế).
- **Wireframe Reference**: `.claude/specs/shop-admin-design/11-audit-trail.svg`
- **Core Security & Governance Invariant (Non-negotiable Guard)**:
  - **Bất biến tuyệt đối (NFR-DATA-01, REQ-AUD-01)**: Bảng `audit_logs` **hoàn toàn append-only: DB có trigger `BEFORE UPDATE OR DELETE ON audit_logs` raise exception; router chỉ có `audit.listAuditLogs`; test chứng minh `UPDATE audit_logs` bằng SQL thẳng bị chặn.**
  - Tuyệt đối không cung cấp bất kỳ nút "Xoá nhật ký", "Sửa bản ghi", hay chức năng "Dọn dẹp lịch sử (Purge logs)" trên toàn bộ ứng dụng và API.
  - **Nguyên tắc ACID**: Ghi nhận dòng nhật ký audit bắt buộc nằm **bên trong cùng database transaction (`db.transaction`) với hành động biến động dữ liệu chính** (tuyệt đối không ghi sau khi commit để loại trừ hoàn toàn rủi ro mất dấu kiểm toán nếu tiến trình bị gián đoạn giữa chừng).
  - **Định danh Actor (Cột `staff_id`)**: Cột lưu trữ trong DB bắt buộc đặt tên là **`staff_id`** (FK liên kết tới `staff_members.id`, không dùng `user_id` và không đặt tên `actor_id` trong DDL) — thống nhất với sổ cái kho hàng (`inventory_adjustments.staff_id`). Tên trường trên URL search param và API input schema giữ nguyên là **`actorId`** (nhận UUID của staff member).
- **URL Search Params & Filter Schema (`auditLogsSearchSchema`)**:
  - `q`: Search string debounced (tìm theo tên nhân sự, email, mã đối tượng UUID/SKU/Order#, địa chỉ IP).
  - `action`: Filter nhóm hành động (`all` | `product.create` | `product.update_price` | `inventory.adjust` | `order.refund` | `order.cancel` | `staff.change_role` | `settings.update_payment`).
  - `entityType`: Filter loại thực thể (`all` | `product` | `inventory_level` | `order` | `customer` | `discount` | `campaign` | `staff_member` | `setting`).
  - `actorId`: UUID nhân sự thực hiện (tham số URL/API, lọc theo cột `staff_id` trong DB).
  - `from`: `YYYY-MM-DD` (ngày bắt đầu, chuẩn hoá múi giờ cùng helper với dashboard).
  - `to`: `YYYY-MM-DD` (ngày kết thúc, chuẩn hoá `< to + 1 day`).
  - `page`: Integer (default `1`).
  - `pageSize`: Integer (default `50`, options: `20`, `50`, `100`).
  - **Anti-useState**: Mọi bộ lọc đồng bộ qua TanStack Router search params (`navigate({ search: ... })`), không dùng state cục bộ.
- **Top Header & Security Notice**:
  - Title: "Nhật ký hệ thống & Kiểm toán an trị" (`Administrative Audit Trail`).
  - Subtitle: "Ghi nhận dòng thời gian bất biến về các biến động thực thể, thay đổi giá, điều chuyển kho và phân quyền nhân sự."
  - Security Badge: `border-success/40 bg-success-soft text-success text-xs font-semibold px-2.5 py-1 rounded-md` kèm icon `ShieldCheck` ("IMMUTABLE LEDGER - SỔ KIỂM TOÁN BẤT BIẾN").
  - **Chức năng Export CSV**: Tách thành task riêng ở Phase 11; nếu triển khai bắt buộc tuân thủ 2 điều kiện: cùng phân quyền RBAC và cùng server-side masking với màn hình giao diện (không cấp phép cho fulfillment xem/xuất số liệu tài chính); MVP không dựng nút này trên UI để ngăn chặn mọi rủi ro rò rỉ dữ liệu.
- **Table Structure (Standard 40px row height: `h-10 py-0`)**:
  - **Col 1 (Thời gian - Timestamp)**:
    - `font-mono text-xs text-muted-foreground whitespace-nowrap` (e.g. `05/11/2026 10:45:12`).
  - **Col 2 (Nhân sự thực hiện - Staff Actor)**:
    - Avatar tròn 24px (chữ cái đầu) + Tên nhân sự (`text-xs font-semibold text-foreground`) + Role badge mini (`Owner`: Slate, `Manager`: Blue, `Fulfillment`: Amber, `Marketing`: Emerald) + Email `font-mono text-2xs text-muted-foreground`.
  - **Col 3 (Hành động - Action Badge)**:
    - Badge semantic chuẩn token:
      - `product.create`: `border-success/40 bg-success-soft text-success text-2xs font-semibold`
      - `product.update_price`: `border-warning/40 bg-warning-soft text-warning text-2xs font-semibold`
      - `product.archive`: `border-destructive/40 bg-destructive-soft text-destructive text-2xs font-semibold`
      - `inventory.adjust`: `border-accent/40 bg-accent-soft text-accent text-2xs font-semibold`
      - `inventory.transfer`: `border-accent/40 bg-accent-soft text-accent text-2xs font-semibold`
      - `order.mark_paid`: `border-success/40 bg-success-soft text-success text-2xs font-semibold`
      - `order.fulfill`: `border-success/40 bg-success-soft text-success text-2xs font-semibold`
      - `order.refund`: `border-warning/40 bg-warning-soft text-warning text-2xs font-semibold`
      - `order.cancel`: `border-destructive/40 bg-destructive-soft text-destructive text-2xs font-semibold`
      - `staff.invite`: `border-accent/40 bg-accent-soft text-accent text-2xs font-semibold`
      - `staff.change_role`: `border-warning/40 bg-warning-soft text-warning text-2xs font-semibold`
      - `staff.remove`: `border-destructive/40 bg-destructive-soft text-destructive text-2xs font-semibold`
      - `settings.update`: `border-border bg-surface-raised text-fg-secondary text-2xs font-semibold`
  - **Col 4 (Đối tượng tác động - Target Entity)**:
    - Loại thực thể + Định danh rõ ràng:
      - Order: `#1005` (`font-mono text-xs font-bold text-accent`).
      - Product: `Áo Thun Basic (White/M)` (`SKU: AT-WHT-M`).
      - Staff: `john.doe@filixer.shop`.
      - Location / Inventory: `Kho Quận 1 (Central)`.
  - **Col 5 (Tóm tắt thay đổi - Change Summary)**:
    - Dòng mô tả ngắn gọn, dễ quét mắt (F-pattern scannability):
      - Thay đổi giá: `Price: 250.000 ₫ → 290.000 ₫ (+16%)`
      - Biến động kho: `Stock: 46 → 66 (+20, Received)`
      - Hoàn tiền: `Refund: 320.000 ₫ (Restock: 1 item)`
      - Phân quyền: `Role: fulfillment → manager`
      - Chiến dịch: `Created: Budget 15.000.000 ₫`
  - **Col 6 (Địa chỉ IP & Môi trường - IP & Client)**:
    - `font-mono text-xs text-muted-foreground whitespace-nowrap` (e.g. `113.161.45.12 • macOS/Chrome`).
  - **Col 7 (Thao tác kiểm tra - Inspection Action)**:
    - Nút icon `Xem diff` (`Eye` icon button `variant-ghost size-8 p-0 rounded`) -> Kích hoạt `AuditDiffDialog`.
- **JSON Diff Inspector Dialog (`AuditDiffDialog`)**:
  - Modal kích thước `max-w-2xl w-full`:
    - Header:
      - Tiêu đề: "Chi tiết biến động dữ liệu (JSON Diff Inspector)".
      - Phụ đề: `{action}` thực hiện bởi `{actorName} ({actorEmail})` lúc `{timestamp}`.
    - Metadata Box:
      - Thẻ tóm tắt thông tin: Mã thực thể (Entity ID), Bảng cơ sở dữ liệu (Entity Type), Địa chỉ IP, Vai trò nhân sự.
    - Diff Container (Side-by-side Layout):
      - Cột trái: **Dữ liệu cũ (Old Values - Trước khi sửa)**:
        - Khung nền đỏ nhạt `bg-destructive-soft/50 border border-destructive/30 p-3 rounded-md font-mono text-xs text-destructive overflow-x-auto`.
        - Đánh dấu `-` ở các trường bị xoá hoặc giá trị trước khi sửa.
        - Hiển thị `null / (Không có)` nếu là hành động tạo mới (`create`).
      - Cột phải: **Dữ liệu mới (New Values - Sau khi sửa)**:
        - Khung nền xanh nhạt `bg-success-soft/50 border border-success/30 p-3 rounded-md font-mono text-xs text-success overflow-x-auto`.
        - Đánh dấu `+` ở các trường được thêm mới hoặc giá trị sau khi sửa.
    - Footer:
      - Thông báo bảo vệ: "Sổ kiểm toán ghi nhận dạng append-only. Không hỗ trợ chỉnh sửa hay thu hồi theo tiêu chuẩn an ninh NFR-DATA-01."
      - Nút `Đóng` (`variant-default`).
- **Phân quyền RBAC**:
  - `Owner`: Toàn quyền xem và tra cứu toàn bộ lịch sử kiểm toán của mọi nhân sự và đối tượng.
  - `Manager`: Quyền xem nhật ký hệ thống (Read Only).
  - `Fulfillment` & `Marketing`: Bị chặn hoàn toàn menu Nhật ký hệ thống (`403 Forbidden` - ẩn liên kết trên sidebar, nếu truy cập trực tiếp route `/admin/audit-logs` sẽ trả về `ForbiddenCard`).

---

## 5. Interaction Patterns & Reusable UI Specs

### 5.1 Data Table Standard (URL Search Params Driven)

In strict accordance with the project's **Anti-useState** rule, data tables must not hold filter/page state in component local memory. All parameters are synchronized with TanStack Router search params:

- `page`: Integer (default `1`)
- `pageSize`: Integer (default `20`, options: `20`, `50`, `100`)
- `sort`: Field and direction (`sort=price.desc`, `sort=created_at.desc`)
- `q`: Search query string (`q=hoodie`)
- `status`: Multi-select filters (`status=active,draft`)
- `locationId`: Location filter UUID

```typescript
// TanStack Router search validation pattern
export const productSearchSchema = z.object({
  page: z.number().int().positive().catch(1),
  pageSize: z.number().int().positive().catch(20),
  sort: z.string().optional(),
  q: z.string().optional(),
  status: z.enum(["all", "active", "draft", "archived"]).catch("all"),
  locationId: z.string().uuid().optional(),
});
```

### 5.2 Form & Validation Pattern

- **Architecture**: `react-hook-form` + `@hookform/resolvers/zod`.
- **Error Placement**: Validation errors display directly below the offending input field with red error text (`text-destructive text-xs mt-1.5`) and `aria-invalid="true"`.
- **Dirty State Guard**: When navigating away from a dirty form with unsaved changes, prompt a browser navigation confirmation modal.
- **Sticky Form Footer**: On long editor pages (Product Editor, Settings), the form action bar sticks to the bottom of the viewport with subtle blur background:
  `[Unsaved changes] ---------------------------- [ Discard ] [ Save Changes ]`.

### 5.3 States: Empty, Loading, Skeleton, Error & 403 Forbidden

1. **Skeleton Loading**:
   - Matches exact row counts and column layouts.
   - Animated shimmer effect with CSS `@keyframes shimmer` (1.5s loop).
2. **Empty State**:
   - Clean illustration / Lucide icon in subtle slate ring (`size-12 p-2.5 rounded-full bg-muted/60`).
   - Clear headline (`No products found`), 1-line guidance text, and a primary CTA (`Add your first product` or `Clear all filters`).
3. **Phase Stub / Route Empty State**:
   - Standard container for early-phase routes (`/admin/*` stubs):
   - Lucide `Construction` or `FolderClock` icon in a 48px muted container.
   - Title: "Tính năng đang hoàn thiện (Phase X)".
   - Subtitle: "Mô-đun này đã được định tuyến sẵn và sẽ khả dụng trong phiên bản tiếp theo."
4. **403 Forbidden View (`_authed.tsx` guard fallback)**:
   - Centered card (`max-w-md w-full mx-auto my-16 p-8 border rounded-lg bg-card text-center shadow-xs`).
   - Icon: `ShieldAlert` or `Lock` (`size-12 mx-auto text-warning bg-warning-soft p-2.5 rounded-full border border-warning/40`).
   - Headline: "Không có quyền truy cập" (`text-lg font-bold tracking-tight text-foreground mt-4`).
   - Explanation: "Tài khoản của bạn thuộc vai trò **{role}** và không có quyền truy cập vào mô-đun này. Vui lòng liên hệ Chủ cửa hàng (Owner) nếu cần cấp thêm quyền."
   - Action: Primary button `<Button asChild variant="default"><Link to="/admin">Quay về Bảng điều khiển</Link></Button>`.
5. **Error State**:
   - In-context alert box with `AlertCircle` icon, human-readable error explanation, and a "Try Again" retry button hooked to query invalidation.

### 5.4 Destruction & Critical Confirmation Dialog

- Every destructive mutation (archiving product, deleting variant, voiding order, revoking staff) uses shadcn `<AlertDialog>` with:
  - Destructive red header/icon.
  - Concrete consequence statement: _"This will permanently remove SKU `HOODIE-BLK-S` and unlink all 12 historic inventory logs. This action cannot be undone."_
  - Explicit confirmation button labeled with the concrete action (`Delete Variant`, not just `Confirm`).

---

## 6. Accessibility (WCAG 2.1 AA) & Responsive Strategy

### 6.1 Accessibility Standards

- **Keyboard Navigation**:
  - Full Tab order across table rows, forms, and dialogs.
  - Table rows respond to `Enter` or `Space` to navigate or check rows.
  - Modals and drawers trap focus via Base UI / Radix primitives and dismiss on `Escape`.
- **Focus Indicators**:
  - All interactive elements render a distinct 2px focus ring with 2px offset: `focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2`.
- **Touch Target Floor**:
  - All buttons, icon triggers, and checkbox hitboxes maintain a minimum bounding box of **$44 \times 44\text{px}$** on mobile viewports.

### 6.2 Responsive Viewport Strategy (390px to 1440px)

| Breakpoint                         | Layout Shell                                                        | Data Table Behavior                                                                         | Editor Forms                                                       |
| ---------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| **Mobile (<640px / 390px)**        | Sidebar hidden; accessed via bottom sheet drawer. Topbar condensed. | Table transforms into **Stacked Card List**; horizontal scroll avoided.                     | 1-Column full width. Sticky action bar pinned to bottom safe area. |
| **Tablet (640px - 1023px)**        | Sidebar collapses to 64px icon rail or sheet drawer.                | Table renders with horizontal overflow scroll (`overflow-x-auto`) with sticky title column. | 1-Column stacked with sidebar cards moving below main cards.       |
| **Desktop ($\ge$1024px / 1440px)** | Full 240px persistent sidebar. Quick search prominent.              | Full dense tabular view with all columns and hover action menus.                            | 2-Column asymmetric layout (Main 2/3, Sidebar Meta 1/3).           |

---

## 7. Component Inventory & Mapping

Mapped strictly against existing repository dependencies (`package.json`, `@base-ui/react`, `lucide-react`, Tailwind v4):

| UI Pattern / Requirement    | shadcn / Base UI Primitive                    | Existing in Repo? | CLI Command / Source Path                     |
| --------------------------- | --------------------------------------------- | ----------------- | --------------------------------------------- |
| Admin Navigation Sidebar    | `<Sidebar>`, `<SidebarMenu>`, `<SidebarItem>` | To Install        | `bunx shadcn@latest add sidebar`              |
| Primary / Secondary Buttons | `<Button>`                                    | To Install        | `bunx shadcn@latest add button`               |
| Form Controls & Text Inputs | `<Input>`, `<Textarea>`, `<Label>`            | To Install        | `bunx shadcn@latest add input textarea label` |
| Select / Dropdown Menus     | `<Select>`, `<DropdownMenu>`                  | To Install        | `bunx shadcn@latest add select dropdown-menu` |
| Checkboxes & Switches       | `<Checkbox>`, `<Switch>`                      | To Install        | `bunx shadcn@latest add checkbox switch`      |
| Data Tables & Headers       | `<Table>`, `<TableHeader>`, `<TableRow>`      | To Install        | `bunx shadcn@latest add table`                |
| Status Pills & Tags         | `<Badge>`                                     | To Install        | `bunx shadcn@latest add badge`                |
| Modals & Confirmation       | `<Dialog>`, `<AlertDialog>`                   | To Install        | `bunx shadcn@latest add dialog alert-dialog`  |
| Mobile Navigation / Drawers | `<Sheet>`                                     | To Install        | `bunx shadcn@latest add sheet`                |
| Command Palette (`Ctrl+K`)  | `<Command>`, `<Popover>`                      | To Install        | `bunx shadcn@latest add command popover`      |
| Toast Notifications         | `<Sonner>` / `<Toast>`                        | To Install        | `bunx shadcn@latest add sonner`               |
| Tab Navigation              | `<Tabs>`, `<TabsList>`, `<TabsTrigger>`       | To Install        | `bunx shadcn@latest add tabs`                 |
| Metric & Content Containers | `<Card>`, `<CardContent>`, `<CardHeader>`     | To Install        | `bunx shadcn@latest add card`                 |
| Loading Skeletons           | `<Skeleton>`                                  | To Install        | `bunx shadcn@latest add skeleton`             |

---

## 8. Internationalization (i18n) Key Matrix (English & Vietnamese)

Every user-facing label is symmetrically mapped between `en` and `vi`:

```json
{
  "nav": {
    "dashboard": { "en": "Dashboard", "vi": "Bảng điều khiển" },
    "orders": { "en": "Orders", "vi": "Đơn hàng" },
    "products": { "en": "Products", "vi": "Sản phẩm" },
    "collections": { "en": "Collections", "vi": "Danh mục" },
    "inventory": { "en": "Inventory", "vi": "Tồn kho" },
    "customers": { "en": "Customers", "vi": "Khách hàng" },
    "discounts": { "en": "Discounts", "vi": "Khuyến mãi" },
    "campaigns": { "en": "Campaigns", "vi": "Chiến dịch" },
    "settings": { "en": "Settings", "vi": "Cài đặt" },
    "audit_logs": { "en": "Audit Logs", "vi": "Nhật ký hệ thống" }
  },
  "actions": {
    "save": { "en": "Save changes", "vi": "Lưu thay đổi" },
    "cancel": { "en": "Cancel", "vi": "Hủy" },
    "delete": { "en": "Delete", "vi": "Xóa" },
    "edit": { "en": "Edit", "vi": "Chỉnh sửa" },
    "create_product": { "en": "Add product", "vi": "Thêm sản phẩm" },
    "create_order": { "en": "Create order", "vi": "Tạo đơn hàng" },
    "fulfill_items": { "en": "Fulfill items", "vi": "Giao hàng" },
    "adjust_inventory": { "en": "Adjust stock", "vi": "Điều chỉnh tồn kho" },
    "export": { "en": "Export", "vi": "Xuất dữ liệu" },
    "import": { "en": "Import", "vi": "Nhập dữ liệu" }
  },
  "status": {
    "active": { "en": "Active", "vi": "Đang hoạt động" },
    "draft": { "en": "Draft", "vi": "Bản nháp" },
    "archived": { "en": "Archived", "vi": "Đã lưu trữ" },
    "paid": { "en": "Paid", "vi": "Đã thanh toán" },
    "pending": { "en": "Pending", "vi": "Chờ thanh toán" },
    "fulfilled": { "en": "Fulfilled", "vi": "Đã giao hàng" },
    "partially_fulfilled": {
      "en": "Partially Fulfilled",
      "vi": "Đã giao một phần"
    },
    "unfulfilled": { "en": "Unfulfilled", "vi": "Chưa giao hàng" },
    "cancelled": { "en": "Cancelled", "vi": "Đã hủy" }
  },
  "inventory_reasons": {
    "received": {
      "en": "Received from supplier",
      "vi": "Nhập kho từ nhà cung cấp"
    },
    "damaged": {
      "en": "Damaged goods write-off",
      "vi": "Hàng hư hỏng / tiêu hủy"
    },
    "inventory_count": {
      "en": "Inventory count audit",
      "vi": "Kiểm kê định kỳ"
    },
    "fulfillment": { "en": "Order fulfillment", "vi": "Xuất kho giao hàng" },
    "correction": {
      "en": "Manual stock correction",
      "vi": "Điều chỉnh thủ công / sai lệch"
    },
    "transfer": {
      "en": "Location transfer",
      "vi": "Điều chuyển kho nội bộ"
    }
  }
}
```

---

## 9. References & Benchmarks

1. **Shopify Polaris Design System**:  
   _URL_: https://polaris.shopify.com/ (Accessed October 2026)  
   _Insights applied_: Multi-location inventory adjustment drawers, variant matrix generation tables, order split-fulfillment workflows.
2. **Nielsen Norman Group - Complex Data Tables & Left-Side Attention**:  
   _URL_: https://www.nngroup.com/articles/horizontal-attention-leans-left/ (2024 update)  
   _Insights applied_: Fixed left column for product thumbnail + title, primary status badges left-aligned, right-aligned monetary numbers.
3. **WCAG 2.2 / 2.1 Guidelines on Touch Target Size (SC 2.5.8 & SC 2.5.5)**:  
   _URL_: https://www.w3.org/WAI/WCAG21/Understanding/target-size.html  
   _Insights applied_: Strict minimum 44x44px bounding hitboxes for mobile touch devices.
4. **Tailwind CSS v4 `@theme` Specification**:  
   _URL_: https://tailwindcss.com/docs/theme (Official Tailwind CSS Documentation)  
   _Insights applied_: CSS variable mappings via `@theme inline` without circular lookups.

---

## 10. Design Decisions & Constraints (RESOLVED for MVP)

_All 3 architectural design questions have been officially resolved and approved by User & Chief (2026-10-29):_

1. **Shipping & Carrier Tracking — Option 1a (Manual Entry for MVP)**:
   - _Status_: **RESOLVED**
   - _Rule_: No 3PL carrier API integrations (GHN, GHTK, Viettel Post, VNPost) in MVP. In the fulfillment drawer (`06-order-detail-fulfillment.svg`), staff select or enter the carrier name and type the tracking number manually. Automatic label generation and webhook sync are deferred to post-MVP.
2. **Variant Matrix Upper Bound — Option 2a (Hard Cap = 100 Variants/Product)**:
   - _Status_: **RESOLVED**
   - _Rule_: Hard limit of **100 variants per product** (benchmarked against Shopify). Enforced consistently across all layers:
     - Frontend UI guard: Disables combination generation and displays a warning badge when Cartesian product > 100.
     - API & Zod validation: Schema applies `.max(100)` to the variants array.
     - Database guard: Prevents variant explosion and protects browser DOM rendering performance.
3. **Media Storage & Image Optimization — Option 3c + 3a (S3 Presigned URL + Client-Side Canvas Compression)**:
   - _Status_: **RESOLVED**
   - _Rule_: No serverless/Lambda image processing worker in MVP.
     - Frontend uses in-browser HTML5 Canvas to resize and compress images (WebP format, maximum dimension 2000px, 85% quality) _before_ issuing direct HTTP PUT to the S3 presigned URL.
     - Keeps backend architecture lean, avoids server CPU spikes, and eliminates worker infrastructure complexity while guaranteeing fast CDN delivery.
