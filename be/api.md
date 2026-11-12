# Media API — M1 contract (2026-11-11)

Hợp đồng cho `ImageSelect` / thư viện ảnh. Toàn bộ đi qua oRPC client có sẵn
(`src/orpc/client.ts`), không có endpoint REST riêng cần gọi tay.

```ts
import { client } from "@/orpc/client";

// server component / hook đều dùng cùng client isomorphic này
await client.media.listObjects({ scope: "product", limit: 60 });
await client.media.deleteObject({ url });
```

- HTTP: RPC tại `POST /api/rpc` (do oRPC sinh), OpenAPI tại `/api`.
- Không có migration. Không thêm bảng `media_assets`.
- `media.generatePresignedUrl` và `media.getStorageStatus` giữ nguyên.
- `useMediaUpload(scope, { entityId? })`: tham số thứ 2 optional, call site cũ
  không phải sửa; truyền `entityId` thì ảnh vào `<folder>/<entityId>/…`.

---

## 1. `media.listObjects`

Một trang thư viện ảnh của bucket, theo scope.

### Input

| Field    | Kiểu                                    | Mặc định    | Ghi chú                                                 |
| -------- | --------------------------------------- | ----------- | ------------------------------------------------------- |
| `scope`  | `"product" \| "collection" \| "banner"` | `"product"` | map sang prefix `products/`, `collections/`, `banners/` |
| `cursor` | `string` (1–2048)                       | —           | `nextCursor` của trang trước; opaque                    |
| `limit`  | `int` 1–200                             | `60`        | `MaxKeys` của S3                                        |

### Output

```ts
{
  items: Array<{
    key: string; // "products/<entityId>/<uuid>-<filename>.webp"
    url: string; // URL public, đúng thứ DB lưu
    name: string; // segment cuối của key (gồm cả tiền tố uuid)
    sizeBytes: number;
    lastModified: string | null; // ISO 8601
  }>;
  nextCursor: string | null; // null = hết trang
}
```

### Hành vi

- Chỉ trả object (bỏ key kết thúc bằng `/` — folder marker).
- **Sắp xếp**: S3 trả theo key, nên `items` chỉ được sort **mới nhất trước
  trong một trang**. Muốn xem ảnh cũ hơn phải đi tiếp `nextCursor`; đừng giả
  định thứ tự toàn cục (bucket lớn sẽ chuyển sang `media_assets` ở phase 2).
- Storage chưa cấu hình → `INTERNAL_SERVER_ERROR`, **không** trả mảng rỗng:
  UI phải phân biệt "chưa cấu hình" với "thư viện trống".

### Lỗi

| code                    | HTTP | Khi nào                                           |
| ----------------------- | ---- | ------------------------------------------------- |
| `FORBIDDEN`             | 403  | RBAC scope (bảng dưới)                            | RBAC, key ngoài 3 folder, hoặc sai hình dạng key |
| `INTERNAL_SERVER_ERROR` | 500  | thiếu env `S3_*`, hoặc S3 từ chối `ListObjectsV2` |
| `BAD_REQUEST`           | 400  | input sai (zod)                                   |

---

## 2. `media.deleteObject`

Xoá **một** object, chỉ khi không còn bản ghi nào dùng URL đó.

### Input

```ts
{
  url: string;
} // đúng URL public đang có trong form/DB — KHÔNG phải key
```

### Output

```ts
{
  key: string;
  deleted: true;
}
```

Idempotent: object không còn trên S3 vẫn trả `{ key, deleted: true }` (S3
`DeleteObject` vốn idempotent). Đừng dùng kết quả này để suy ra "vừa xoá
thành công một cái gì đó".

### Luồng kiểm tra (theo đúng thứ tự)

1. Role không ghi được media nào → `FORBIDDEN` (S3 chưa bị đụng).
2. Storage chưa cấu hình → `INTERNAL_SERVER_ERROR`.
3. Strip base bucket (`S3_ENDPOINT` + `S3_BUCKET`, hoặc virtual-host) → key.
   URL ngoài bucket / không parse được → `BAD_REQUEST`.
4. Key phải qua **validate hình dạng tuyệt đối**, sai → `FORBIDDEN`:
   đúng `^(products|collections|banners)/<uuid|general>/<uuid>-<safe-name>$`
   (đúng thứ `buildUploadPolicy` sinh ra); không key tuyệt đối, không `..`/`.`,
   không segment rỗng (`//`), không backslash, không traversal mã hoá
   (`%2e%2e`, `%2E%2E`); filename chỉ `[A-Za-z0-9._-]`.
5. RBAC theo scope của key (banner-only không xoá được `products/`).
6. Reference check **4 cột**: `product_media.url`, `collections.image_url`,
   `campaign_banners.desktop_image_url`, `campaign_banners.mobile_image_url`.
   Còn dùng → `409 MEDIA_IN_USE` kèm `data.usage`. (`products.image` **không
   tồn tại** — cột `image` đó là avatar của bảng `user`.)
7. `DeleteObject`.

> **Vì sao validate ở app là bắt buộc:** bucket Neon cấp key full-bucket, không
> scope IAM được (DevOps probe: list được cả bucket, xoá được key `private/`).
> Code là lưới duy nhất; `parseMediaKeyFromUrl` + `MEDIA_KEY_PATTERN` chặn trước
> khi `DeleteObjectCommand` được tạo. Có test khẳng định deleter **không được
> gọi** với mọi URL sai hình dạng.
>
> Hệ quả chấp nhận: object cũ (nếu có) không khớp shape này sẽ bị từ chối xoá —
> an toàn theo hướng không mất dữ liệu; xử lý thủ công ở bucket nếu thật sự cần.

Reference check so khớp **ba lớp** của cùng một object:

- **canonical** = `buildMediaUrl(key)` — bắt ca client gửi `?v=2`, `#frag`, host
  hoa/thường, ký tự percent-encoded (parser đã strip các phần này);
- **URL thô** client gửi — bắt ca record legacy đang lưu đúng dạng không chuẩn đó;
- **key parse từ URL trong DB** (`mediaKeyFromStoredUrl`) — bắt record lưu URL với
  base khác (CDN, endpoint cũ, proxy) nhưng cùng object key; bắt cả row lưu key
  trần (không scheme) hoặc `/products/...`.

Một trong ba khớp là `409`. Chỉ so chuỗi URL sẽ bỏ lọt record base khác; chỉ so
canonical sẽ bỏ lọt record legacy; chỉ so URL thô sẽ bỏ lọt biến thể client gửi
(QC blocker #185). Không nhận key tuỳ ý, không "gỡ hộ" khỏi record.

Nếu không dựng lại được canonical URL từ `S3_*` (thiếu bucket), delete trả
`INTERNAL_SERVER_ERROR` — không fallback sang so URL thô.

> Chi phí: lookup đọc cột URL của 3 bảng rồi lọc trong JS, **không prefilter bằng
> `LIKE %key%`** — prefilter đó không phải superset khi URL bị encode (`%2E`,
> `%2F`) nên có thể bỏ sót row và cho xoá nhầm. Hiện dữ liệu nhỏ; khi lớn chuyển
> sang cột `media_key` + index (phase 2).

### Lỗi

| code                    | HTTP | `data`                    | Ghi chú                       |
| ----------------------- | ---- | ------------------------- | ----------------------------- |
| `FORBIDDEN`             | 403  | —                         | RBAC, hoặc key ngoài 3 folder |
| `BAD_REQUEST`           | 400  | —                         | URL ngoài bucket / input sai  |
| `MEDIA_IN_USE`          | 409  | `{ usage: MediaUsage[] }` | ảnh vẫn được dùng             |
| `INTERNAL_SERVER_ERROR` | 500  | —                         | thiếu env `S3_*`, S3 lỗi      |

```ts
export interface MediaUsage {
  type: "product" | "collection" | "banner";
  table: "product_media" | "collections" | "campaign_banners";
  field: string; // "url" | "image_url" | "desktop_image_url" | "mobile_image_url"
  id: string; // id product / collection / banner
  label: string; // tên hiển thị (title, fallback slug/id)
}
```

Bắt lỗi ở FE:

```ts
import { ORPCError } from "@orpc/client";

try {
  await client.media.deleteObject({ url });
} catch (error) {
  if (error instanceof ORPCError && error.code === "MEDIA_IN_USE") {
    const usage = (error.data as { usage: MediaUsage[] }).usage;
    // hiện "ảnh đang được dùng ở …", KHÔNG xoá
  }
}
```

---

## 3. RBAC

| scope                   | role được phép                                                         |
| ----------------------- | ---------------------------------------------------------------------- |
| `product`, `collection` | `owner`, `manager` (`canMutateCatalog`)                                |
| `banner`                | `owner`, `manager`, `marketing` (`canAccessModule(role, "campaigns")`) |
| `fulfillment`           | không scope nào                                                        |

Xoá dùng đúng rule upload (quyết định (e) của plan) — không có khái niệm
"chỉ người upload được xoá".

## 4. Không thuộc M1

- `multiple` / chọn nhiều ảnh.
- Xoá khi bấm `Remove` trong form (chỉ set `value = null`).
- Job dọn ảnh mồ côi (nợ phase 2).
- Audit log / alt text / dimension.
- Presigned GET: bucket phải public-read; ảnh dùng thẳng `url`.
