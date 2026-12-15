🍎 Fruit Store Management System (SOA Architecture)

Dự án cuối kỳ môn Kiến trúc Hướng Dịch vụ (SOA - Service-Oriented Architecture) xây dựng hệ thống quản lý và bán hàng trực tuyến cho cửa hàng trái cây tươi sống.

Trạng thái hiện tại: Đang hoàn thiện Frontend (Angular Standalone Components) chạy bằng dữ liệu tĩnh giả lập (mocks/ + RxJS of()), thiết kế theo hướng Contract-First để sẵn sàng ghép nối với các Backend Services (Express.js) thông qua API Gateway.

1. Kiến trúc SOA & Phân rã Dịch vụ (Domain Decomposition)

Hệ thống được thiết kế tách biệt theo miền nghiệp vụ (Loose Coupling). Khi triển khai Backend hoặc tạo API giả lập, mỗi dịch vụ sở hữu database/schema riêng:

Tên Service

Cổng (Port)

Trách nhiệm & Nghiệp vụ cốt lõi

Mapping trên Frontend (src/app/core/)

API Gateway

3000

Điểm truy cập duy nhất (Single Entry Point), định tuyến (Routing), xử lý CORS & JWT Auth.

environment.ts (sẽ trỏ về cổng 3000)

Catalog & Pricing Service

3001

Quản lý danh mục trái cây, nguồn gốc (VietGAP/Nhập khẩu), đơn vị tính (kg, hộp), lọc & phân trang sản phẩm.

models/fruit.model.ts, mocks/catalog.mock.ts, services/catalog.service.ts

Inventory & Batch Service

3002

Quản lý nhập kho theo Lô (Batch), theo dõi hạn sử dụng, cảnh báo xả hàng & trừ kho theo quy tắc FEFO (Hết hạn trước xuất trước).

(Đang phát triển ở phân hệ Admin)

Order Management Service

3003

Điều phối quy trình đặt hàng, tính tiền, quản lý lịch sử đơn hàng & chi tiết vận đơn.

models/order.model.ts, models/cart.model.ts, services/order.service.ts, services/cart.service.ts

Customer & Auth Service

3004

Quản lý hồ sơ khách hàng, phân quyền (role: 0 Khách hàng, role: 1 Admin), điểm thưởng.

models/customer.model.ts, services/customer.service.ts, services/auth-state.service.ts

2. Cấu trúc thư mục Frontend (frontend/)

Dự án sử dụng Angular (Standalone Components), TypeScript, Bootstrap 5.3 và FontAwesome 6.5.

FruitManagement/
└── frontend/
    └── src/
        ├── index.html                  # Nhúng CDN Bootstrap 5, FontAwesome 6, Google Font 'Quicksand'
        ├── styles.scss                 # Biến CSS toàn cục (--primary-color: #28a745, --secondary-color: #ffc107)
        └── app/
            ├── app.routes.ts           # Cấu hình định tuyến chính (Nested Routes theo Layout)
            ├── core/                   # Lớp lõi giao tiếp dữ liệu (Tách biệt hoàn toàn khỏi UI)
            │   ├── models/             # TypeScript Interfaces (Service Contracts / DTOs)
            │   │   ├── fruit.model.ts
            │   │   ├── cart.model.ts
            │   │   ├── order.model.ts
            │   │   └── customer.model.ts
            │   ├── mocks/              # Dữ liệu tĩnh giả lập bám sát DTO
            │   │   ├── catalog.mock.ts
            │   │   └── customer-order.mock.ts
            │   └── services/           # Angular Services (Hiện trả về RxJS of(), sau này đổi thành HttpClient)
            │       ├── catalog.service.ts
            │       ├── cart.service.ts
            │       ├── order.service.ts
            │       ├── customer.service.ts
            │       └── auth-state.service.ts
            ├── layouts/                # Khung giao diện bao bọc (Header, Footer, Sidebar)
            │   └── customer-layout/    # Layout cho khách mua hàng (Sticky Navbar, Search, Cart Badge, User Dropdown)
            └── features/               # Các phân hệ chức năng theo vai trò
                ├── storefront/pages/   # [Luồng Khách hàng]
                │   ├── home-page/                  # Trang chủ (Hero Banner, Sản phẩm nổi bật)
                │   ├── product-list-page/          # Danh sách trái cây (Lọc đa tiêu chí, Phân trang)
                │   ├── product-detail-page/        # Chi tiết sản phẩm (Tăng/giảm SL theo tồn kho)
                │   ├── cart-page/                  # Giỏ hàng (Cập nhật SL, tính tổng tiền)
                │   ├── auth-page/                  # Đăng nhập / Đăng ký (Chuyển thẳng về trang chủ)
                │   ├── customer-profile-page/      # Hồ sơ cá nhân
                │   ├── customer-orders-page/       # Lịch sử đơn hàng
                │   └── customer-order-detail-page/ # Chi tiết đơn hàng
                └── admin/pages/        # [Luồng Quản trị & Thu ngân POS - Đang triển khai]


3. Hướng dẫn cài đặt & Chạy dự án

Yêu cầu môi trường

Node.js (v18+ hoặc v20+)

Angular CLI (npm install -g @angular/cli)

Các bước khởi chạy

# 1. Di chuyển vào thư mục frontend
cd frontend

# 2. Cài đặt dependencies
npm install

# 3. Khởi chạy server development
ng serve -o


Ứng dụng sẽ tự động mở tại địa chỉ: http://localhost:4200

4. Quy ước lập trình (Dành cho Team & GitHub Copilot)

Khi sử dụng GitHub Copilot để sinh code mới hoặc sửa đổi tính năng, hãy tuân thủ các quy ước sau để code đồng bộ với toàn dự án:

Angular Standalone & Control Flow mới:

Luôn dùng standalone: true cho mọi Component mới (không tạo NgModule).

Sử dụng cú pháp Control Flow hiện đại của Angular 17+ trong file .html: @if (...) { ... } @else { ... } và @for (item of items; track item.id) { ... } (không dùng *ngIf, *ngFor).

Tên file component tuân theo cấu trúc thư mục hiện tại: <ten-component>.ts, <ten-component>.html, <ten-component>.scss.

Giao diện (UI/UX):

Sử dụng các class của Bootstrap 5 kết hợp biến màu trong styles.scss (var(--primary-color) - #28a745).

Bo góc mềm mại (rounded-4, rounded-pill) và đổ bóng nhẹ (shadow-sm).

Không tự tạo thẻ <div class="container"> bọc ngoài cùng ở các trang thuộc storefront/pages/ vì CustomerLayoutComponent đã bọc sẵn <div class="container"><main>...</main></div>.

Nguyên tắc SOA trên Frontend (Mock-First):

Không hardcode dữ liệu mẫu trực tiếp trong .component.ts.

Mọi dữ liệu mới phải định nghĩa interface trong src/app/core/models/, tạo dữ liệu giả trong src/app/core/mocks/, và cung cấp qua @Injectable({ providedIn: 'root' }) trong src/app/core/services/ trả về Observable (of(...)).

Luồng xác thực tĩnh hiện tại:

AuthStateService mặc định khởi tạo isLoggedIn = true và customerRole = 1 để hiển thị sẵn menu tài khoản và nút Trang quản trị trên Header.

Khi nhấn Đăng xuất, hệ thống chuyển isLoggedIn = false và điều hướng về /. Khi nhấn Đăng nhập tại /login, hệ thống bật lại isLoggedIn = true và quay về /.

5. Lộ trình phát triển tiếp theo (Roadmap)

[x] Khởi tạo kiến trúc thư mục Angular chuẩn SOA.

[x] Hoàn thiện giao diện tĩnh phân hệ Khách hàng (Storefront): Trang chủ, Danh sách & Lọc sản phẩm, Chi tiết sản phẩm, Giỏ hàng, Đăng nhập/Đăng ký, Hồ sơ & Lịch sử đơn hàng.

[ ] Trang Thanh toán (CheckoutPageComponent): Form nhập địa chỉ giao hàng, chọn phương thức thanh toán (COD / Chuyển khoản QR), tạo đơn hàng mới đẩy vào OrderService.

[ ] Phân hệ Quản trị (AdminLayoutComponent & admin/pages/):

[ ] Quản lý danh mục trái cây & bảng giá giờ vàng.

[ ] Quản lý nhập kho theo Lô hàng (Batch) & cảnh báo hạn sử dụng (FEFO).

[ ] Màn hình bán hàng tại quầy (POS Screen) hỗ trợ nhập cân nặng số thập phân (kg).

[ ] Backend Services (Express.js + API Gateway): Thay thế of(MOCK_DATA) trong src/app/core/services/ bằng HttpClient gọi qua API Gateway (http://localhost:3000/api/v1/...).