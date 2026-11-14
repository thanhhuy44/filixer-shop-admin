# Coolify — Pre-deploy Environment & Secret Checklist

Owner: DevOps · Task: TASK-16.1 (Production Environment & Secret Configuration Audit)
Last run: **2026-11-14** (band 9) · Coolify **4.7.5** · server `localhost` · project `Shop` / env `production` / app `shop-admin` (`38domklpfqz7uvz1raveqvxk`)

> Không ghi secret/token/giá trị biến vào file này hay chat. Mọi kiểm tra bên dưới dùng
> **tên biến** hoặc **cờ boolean** (`set`/`MISSING`, `len>=32`), không đọc/echo giá trị.

## 1. Trạng thái app tại thời điểm audit

| Mục                    | Giá trị đo được                                                                                                 |
| ---------------------- | --------------------------------------------------------------------------------------------------------------- |
| App                    | `shop-admin` — `running:healthy`, `restart_count=0`, container chạy 3 ngày                                      |
| Domain (public)        | `https://shop-admin.filixer.uk` (+ `www`; Coolify `redirect=both`)                                              |
| Build pack             | `railpack` (ảnh build: install `bun install --frozen-lockfile`, build `NITRO_PRESET=node-server bun run build`) |
| Node runtime trong ảnh | **v22.23.4** (đo trong container)                                                                               |
| Git                    | repo `thanhhuy44/filixer-shop-admin`, branch `master`, `git_commit_sha=HEAD`                                    |
| Health check           | HTTP GET `/` → 200, interval 5s, retries 10                                                                     |

## 2. Checklist sign-off (pre-deploy)

Điều kiện pass: **toàn bộ 13 mục dưới đây `PASS`**. Trạng thái hiện tại: **BLOCKED** (4 mục §2.3 chưa đạt).

### 2.1 Boot-critical

| #   | Key                  | Có trên Coolify | Thấy trong runtime container | Ghi chú                                                           |
| --- | -------------------- | --------------- | ---------------------------- | ----------------------------------------------------------------- |
| 1   | `DATABASE_URL`       | ✅ set          | ✅ set                       | App boot + trả 200 ⇒ URL hợp lệ và kết nối được                   |
| 2   | `BETTER_AUTH_SECRET` | ✅ set          | ✅ set                       | Đo cờ: `len>=32=true`, `len>=64=true` — **không đọc giá trị**     |
| 3   | `BETTER_AUTH_URL`    | ✅ set          | ✅ set                       | `scheme=https`, `host=shop-admin.filixer.uk` (đúng custom domain) |
| 4   | `PORT`               | ✅ set          | ✅ set (`4333`)              | Khớp `ports_exposes=4333`; `.env.example` mặc định 3000 cho local |

`BETTER_AUTH_SECRET` ngắn hơn 32 ký tự sẽ **không boot được** (`src/env/server.ts` → `z.string().min(32)`),
nên cặp "app healthy + zod min(32)" đã chứng minh độ dài hợp lệ mà không cần đọc secret.

### 2.2 Object storage (S3-compatible)

| #   | Key                    | Có trên Coolify | Ghi chú                           |
| --- | ---------------------- | --------------- | --------------------------------- |
| 5   | `S3_BUCKET`            | ✅ set          | `uploads`                         |
| 6   | `S3_REGION`            | ✅ set          | `ap-southeast-1`                  |
| 7   | `S3_ENDPOINT`          | ✅ set          | host Neon storage (S3-compatible) |
| 8   | `S3_ACCESS_KEY_ID`     | ✅ set          | không in giá trị                  |
| 9   | `S3_SECRET_ACCESS_KEY` | ✅ set          | không in giá trị                  |

Quyền bucket trên **bucket thật** (đo 2026-11-14, object probe dưới prefix `_env-audit/`):

| Phép                     | Kết quả  | Bằng chứng                                             |
| ------------------------ | -------- | ------------------------------------------------------ |
| `ListBucket`             | **PASS** | `ListObjectsV2 prefix=_env-audit/` → 200, `KeyCount=0` |
| `PutObject`              | **PASS** | PUT `_env-audit/probe-<ts>.txt` → 200                  |
| `GetObject`/`HeadObject` | **PASS** | HEAD object vừa PUT → 200                              |
| `DeleteObject`           | **PASS** | DELETE object → 204/200                                |
| Xác nhận đã xoá          | **PASS** | HEAD lại sau DELETE → `NotFound:404`                   |

Object probe **đã xoá**, không để lại rác trong bucket. Lưu ý: credential Neon là key toàn quyền
trên bucket (giới hạn 3 prefix `products/ collections/ banners/` do **code** đảm bảo — xem
`devops/s3/README.md` §8.1).

### 2.3 Gateways & APIs

| #   | Key                  | Có trên Coolify | Ảnh hưởng khi thiếu                                                                                                                                              |
| --- | -------------------- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 10  | `VNPAY_TMN_CODE`     | ❌ **MISSING**  | `assertVnpayEnv()` ném lỗi khi IPN thanh toán chạy ⇒ VNPay IPN trả 500, đơn không được xác nhận                                                                  |
| 11  | `VNPAY_HASH_SECRET`  | ❌ **MISSING**  | như trên                                                                                                                                                         |
| 12  | `VNPAY_URL`          | ❌ **MISSING**  | như trên (thiếu cả URL gateway sandbox/production)                                                                                                               |
| 13  | `STOREFRONT_API_KEY` | ❌ **MISSING**  | `storefrontMiddleware` trả `UNAUTHORIZED: Storefront API key is not configured on server` ⇒ **storefront API chết 100%**; cũng làm fail smoke test của TASK-16.2 |

Đo trực tiếp trên production (2026-11-14):

```bash
curl -s -X POST https://shop-admin.filixer.uk/api/rpc/storefront/catalog/list \
  -H 'content-type: application/json' -d '{"json":{"page":1,"limit":1}}'
# → HTTP 401 {"code":"UNAUTHORIZED","message":"Storefront API key is not configured on server"}
```

Nghĩa là route RPC **sống** (trả 401 chứ không phải 405/404) — chỉ thiếu key.

### 2.4 Buildpack control

| #   | Key                     | Có trên Coolify                   | Ghi chú                                                                                                                                                                                                                                                                                                                                                                                                      |
| --- | ----------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 14  | `NIXPACKS_NODE_VERSION` | ✅ set (`22`, literal, buildtime) | **Không còn tác dụng**: app dùng build pack `railpack`, không phải `nixpacks`. Railpack đọc `RAILPACK_NODE_VERSION` → `devEngines.runtime` → `engines.node` → `.nvmrc` → `.node-version` → `mise` → mặc định `lts`; repo đã có `engines.node >=22.12.0` nên ảnh build ra Node 22.23.4 (đo được). Giữ key này vô hại nhưng đừng coi nó là thứ pin version. Muốn pin cứng thì thêm `RAILPACK_NODE_VERSION=22`. |

Tham chiếu: <https://railpack.com/languages/node> (mục Versions / Config Variables).

## 3. Việc cần làm để gỡ chặn (user thực hiện, không in secret)

1. Coolify → project `Shop` → app `shop-admin` → **Environment Variables**, thêm 4 biến của §2.3:
   `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`, `VNPAY_URL` (URL gateway VNPay), `STOREFRONT_API_KEY`
   (**≥32 ký tự**, cùng giá trị với client storefront đang gọi `x-storefront-key`).
2. Deploy lại app, rồi chạy lại checklist §4.

Nếu chưa muốn bật VNPay ở lần release này: vẫn phải thêm `STOREFRONT_API_KEY` (chặn smoke test 16.2),
và ghi rõ VNPay là "tắt có chủ đích" — khi đó TASK-16.1 giữ `[~]` cho tới khi cấu hình đủ.

## 4. Lệnh kiểm lại sau khi thêm biến (value-free)

```bash
# 1) Đủ tên biến trong container đang chạy (không đọc giá trị)
docker exec 38domklpfqz7uvz1raveqvxk-20261111T025333 sh -c 'node -e "
const keys=[\"DATABASE_URL\",\"BETTER_AUTH_SECRET\",\"BETTER_AUTH_URL\",\"S3_BUCKET\",\"S3_REGION\",\"S3_ENDPOINT\",\"S3_ACCESS_KEY_ID\",\"S3_SECRET_ACCESS_KEY\",\"VNPAY_TMN_CODE\",\"VNPAY_HASH_SECRET\",\"VNPAY_URL\",\"STOREFRONT_API_KEY\"];
for (const k of keys) console.log(k+\"=\"+(process.env[k]?\"set\":\"MISSING\"));"'

# 2) Độ dài secret (chỉ in cờ boolean)
docker exec 38domklpfqz7uvz1raveqvxk-20261111T025333 sh -c 'node -e "
const s=process.env.BETTER_AUTH_SECRET||\"\";
console.log(\"secret_len_ge_32=\"+(s.length>=32));"'

# 3) Storefront phải trả dữ liệu, không còn 401 "not configured"
curl -s -o /dev/null -w 'storefront=%{http_code}\n' -X POST \
  https://shop-admin.filixer.uk/api/rpc/storefront/catalog/list \
  -H 'content-type: application/json' -H "x-storefront-key: $STOREFRONT_API_KEY" \
  -d '{"json":{"page":1,"limit":1}}'

# 4) S3: ListBucket + Put + Delete (dùng credential trong container, không echo ra shell)
#    Chạy script probe: devops/s3/README.md §4 (hoặc lặp lại probe _env-audit/ như §2.2).
```

## 5. Sign-off

| Hạng mục                            | Trạng thái                                                                                      |
| ----------------------------------- | ----------------------------------------------------------------------------------------------- |
| Boot-critical (4 key)               | ✅ PASS                                                                                         |
| Storage key (5) + quyền bucket live | ✅ PASS                                                                                         |
| Gateways & APIs (4 key)             | ❌ **BLOCKED** — thiếu `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`, `VNPAY_URL`, `STOREFRONT_API_KEY` |
| Buildpack node control              | ✅ PASS (qua `engines.node`; `NIXPACKS_NODE_VERSION` là no-op)                                  |
| Domain + TLS + health               | ✅ PASS (`/sign-in` 200, `/` 307 → `/sign-in`)                                                  |
| **Tổng**                            | ❌ **NOT SIGNED OFF** — TASK-16.1 giữ `[~]` tới khi §3 hoàn tất                                 |

Không thay đổi env nào trên Coolify trong lần audit này; không deploy, không restart.
