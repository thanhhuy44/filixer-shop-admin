# Coolify — Pre-deploy Environment & Secret Checklist

Owner: DevOps · Task: TASK-16.1 (Production Environment & Secret Configuration Audit)
Last run: **2026-11-26** (env audit + sign-off, `TASK-16.1`) · **deploy/rollback runbook cập nhật 2026-11-24** (release #252) · Coolify **4.7.6** · server `localhost` · project `Shop` / env `production` / app `shop-admin` (`38domklpfqz7uvz1raveqvxk`)

> Không ghi secret/token/giá trị biến vào file này hay chat. Mọi kiểm tra bên dưới dùng
> **tên biến** hoặc **cờ boolean** (`set`/`MISSING`, `len>=32`), không đọc/echo giá trị.

## 1. Trạng thái app tại thời điểm audit

| Mục                    | Giá trị đo được                                                                                                             |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| App                    | `shop-admin` — `running:healthy`, `restart_count=0` (redeploy 2026-11-26T02:17Z @ `ddbc551`, container `…-20261126T021739`) |
| Domain (public)        | `https://shop-admin.filixer.uk` (+ `www`; Coolify `redirect=both`)                                                          |
| Build pack             | `railpack` (ảnh build: install `bun install --frozen-lockfile`, build `NITRO_PRESET=node-server bun run build`)             |
| Node runtime trong ảnh | **v22.23.4** (đo trong container)                                                                                           |
| Git                    | repo `thanhhuy44/filixer-shop-admin`, branch `master`, `git_commit_sha=HEAD`                                                |
| Health check           | HTTP GET `/` → 200, interval 5s, retries 10                                                                                 |
| Auto-deploy            | ❌ **OFF** — `is_webhook=false`; 5/5 deployment trong lịch sử đều trigger tay (xem §6)                                      |

## 2. Checklist sign-off (pre-deploy)

Điều kiện pass: **toàn bộ 13 mục dưới đây `PASS`**. Trạng thái hiện tại: **PASS — signed off 2026-11-26** (10 runtime key đủ cho launch + `NIXPACKS_NODE_VERSION` là biến buildtime, không vào runtime; 3 key VNPay tạm hoãn theo quyết định user 2026-11-25, xem §2.3).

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

| #   | Key                  | Có trên Coolify       | Ảnh hưởng khi thiếu                                                                                                                                                                    |
| --- | -------------------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 10  | `VNPAY_TMN_CODE`     | ⚠️ MISSING (tạm hoãn) | `assertVnpayEnv()` ném lỗi khi IPN thanh toán chạy ⇒ VNPay IPN trả 500, đơn không được xác nhận                                                                                        |
| 11  | `VNPAY_HASH_SECRET`  | ⚠️ MISSING (tạm hoãn) | như trên                                                                                                                                                                               |
| 12  | `VNPAY_URL`          | ⚠️ MISSING (tạm hoãn) | như trên (thiếu cả URL gateway sandbox/production)                                                                                                                                     |
| 13  | `STOREFRONT_API_KEY` | ✅ set (2026-11-25)   | Đo trong container: `len>=32=true` (không đọc giá trị). Trước khi có key: `401 "Storefront API key is not configured on server"` ⇒ storefront API chết 100% và smoke `TASK-16.2` fail. |

> **2026-11-25 (quyết định user)**: 3 key VNPay **tạm hoãn** — không còn là điều kiện đóng `TASK-16.1`;
> chỉ `STOREFRONT_API_KEY` chặn. Hệ quả chấp nhận: `assertVnpayEnv()` vẫn ném lỗi nên IPN thanh toán
> trả 500 và VNPay chưa dùng được cho tới khi thêm 3 key này.

Đo trực tiếp trên production (2026-11-26, sau khi key được nạp) — **chỉ lấy status code**, key đọc từ env
trong container và không rời khỏi đó:

| Gọi `POST /api/rpc/storefront/catalog/list`     | Kết quả                                                                          |
| ----------------------------------------------- | -------------------------------------------------------------------------------- |
| Không gửi header                                | **401** `Missing x-storefront-key header` (từ ngoài, cũng đo được y hệt)         |
| Key sai                                         | **401** `Invalid x-storefront-key`                                               |
| Key đúng (đọc từ `process.env` trong container) | **200** — `items=0, total=0` (catalog prod đang rỗng), tức key đã được chấp nhận |

Trước 2026-11-25 (khi chưa có key) cả 3 trường hợp đều trả `401 "Storefront API key is not configured on server"`.
Route RPC luôn **sống** (401/200, không phải 405/404).

### 2.4 Buildpack control

| #   | Key                     | Có trên Coolify                   | Ghi chú                                                                                                                                                                                                                                                                                                                                                                                                      |
| --- | ----------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 14  | `NIXPACKS_NODE_VERSION` | ✅ set (`22`, literal, buildtime) | **Không còn tác dụng**: app dùng build pack `railpack`, không phải `nixpacks`. Railpack đọc `RAILPACK_NODE_VERSION` → `devEngines.runtime` → `engines.node` → `.nvmrc` → `.node-version` → `mise` → mặc định `lts`; repo đã có `engines.node >=22.12.0` nên ảnh build ra Node 22.23.4 (đo được). Giữ key này vô hại nhưng đừng coi nó là thứ pin version. Muốn pin cứng thì thêm `RAILPACK_NODE_VERSION=22`. |

Tham chiếu: <https://railpack.com/languages/node> (mục Versions / Config Variables).

## 3. Việc cần làm để gỡ chặn — **đã xong cho launch**

1. ~~Thêm 4 biến của §2.3~~ → `STOREFRONT_API_KEY` **đã thêm 2026-11-25**, app redeploy 2026-11-26T02:17Z,
   key đã nạp (đo §2.3). Checklist §4 chạy lại **2026-11-26: PASS**, `TASK-16.1` đóng `[x]`.
2. Còn treo **có chủ đích**: `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`, `VNPAY_URL` — khi user muốn bật thanh toán
   VNPay thì thêm 3 biến này rồi deploy lại và chạy §4 lần nữa. Cho tới lúc đó `assertVnpayEnv()` vẫn ném lỗi
   nếu IPN được gọi, và VNPay checkout chưa dùng được — trạng thái đã biết, không phải sự cố.

## 4. Lệnh kiểm lại sau khi thêm biến (value-free)

Tên container đổi sau **mỗi** lần deploy → luôn lấy lại bằng bước 0, đừng hard-code (hard-code sẽ ra
`No such container`). Dùng `docker exec … node -e '…'` trực tiếp (không bọc `sh -c`) để dấu `"` của JS
không phải escape: copy-paste cả khối là chạy đúng, đã chạy lại nguyên văn ngày 2026-11-26.

```bash
# 0) Lấy tên container đang chạy
CONTAINER=$(docker ps --filter name=38domklpfqz7uvz1raveqvxk- --format '{{.Names}}' | head -1)
echo "$CONTAINER"

# 1) Đủ tên biến trong container đang chạy (không đọc giá trị)
docker exec "$CONTAINER" node -e 'const keys=["DATABASE_URL","BETTER_AUTH_SECRET","BETTER_AUTH_URL","S3_BUCKET","S3_REGION","S3_ENDPOINT","S3_ACCESS_KEY_ID","S3_SECRET_ACCESS_KEY","PORT","STOREFRONT_API_KEY","VNPAY_TMN_CODE","VNPAY_HASH_SECRET","VNPAY_URL","NIXPACKS_NODE_VERSION"]; for (const k of keys) console.log(k+"="+(process.env[k]?"set":"MISSING"));'

# 2) Độ dài secret (chỉ in cờ boolean)
docker exec "$CONTAINER" node -e 'const s=process.env.BETTER_AUTH_SECRET||"", k=process.env.STOREFRONT_API_KEY||""; console.log("secret_len_ge_32="+(s.length>=32)+" secret_len_ge_64="+(s.length>=64)+" storefront_len_ge_32="+(k.length>=32));'

# 3) Storefront phải trả dữ liệu, không còn 401 "not configured"
#    Chạy TRONG container: key đọc từ process.env, không rời container, không vào shell history hay log.
#    Kỳ vọng đo 2026-11-26: with_key -> 200 items=0 total=0 (catalog prod đang rỗng); no_key -> 401 UNAUTHORIZED.
docker exec "$CONTAINER" node -e 'const p=process.env.PORT||3000, k=process.env.STOREFRONT_API_KEY, u="http://127.0.0.1:"+p+"/api/rpc/storefront/catalog/list", b=JSON.stringify({json:{page:1,limit:1}}); const show=(t)=>{try{const j=JSON.parse(t); if(j&&j.json&&Array.isArray(j.json.items)) return " items="+j.json.items.length+" total="+j.json.total;}catch(e){} return " body="+t.slice(0,100);}; const go=(h)=>fetch(u,{method:"POST",headers:Object.assign({"content-type":"application/json"},h),body:b}).then(async r=>console.log((h["x-storefront-key"]?"with_key":"no_key")+" -> "+r.status+show(await r.text()))); go({"x-storefront-key":k}).then(()=>go({}));'

# 4) S3: ListBucket + Put + Delete (dùng credential trong container, không echo ra shell)
#    Chạy script probe: devops/s3/README.md §4 (hoặc lặp lại probe _env-audit/ như §2.2).
```

## 5. Sign-off

| Hạng mục                            | Trạng thái                                                                                                   |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Boot-critical (4 key)               | ✅ PASS                                                                                                      |
| Storage key (5) + quyền bucket live | ✅ PASS                                                                                                      |
| Gateways & APIs (4 key)             | ✅ PASS cho launch — `STOREFRONT_API_KEY` set (≥32) + keyed call 200; 3 key VNPay tạm hoãn (user 2026-11-25) |
| Buildpack node control              | ✅ PASS (qua `engines.node`; `NIXPACKS_NODE_VERSION` là no-op)                                               |
| Domain + TLS + health               | ✅ PASS (`/sign-in` 200, `/` 307 → `/sign-in`)                                                               |
| **Tổng**                            | ✅ **SIGNED OFF 2026-11-26** — TASK-16.1 `[x]`; VNPay leg deferred by user (documented)                      |

Lần audit 2026-11-26 không thay đổi env/biến nào trên Coolify và không deploy (deploy 02:17Z do user thực hiện).

## 6. Deploy production — "merge ≠ live"

**Hiện trạng (đo 2026-11-24):** app `shop-admin` **không có auto-deploy**. Webhook/deploy-on-push đang tắt
(`is_webhook=false`; toàn bộ deployment trong lịch sử đều được trigger tay). Hệ quả: merge PR release vào
`master` **không** làm production đổi bản — đo được đúng ca này: #252 merged `ddbc551` lúc 2026-11-24T13:36Z,
đến 20:00Z prod vẫn trả spec cũ (163 path, `bearerAuth`, title "TanStack ORPC Playground") vì không có
deployment nào chạy sau merge.

### 6.1 Quy trình chuẩn (dùng mỗi lần release)

1. **Trigger deploy** — Coolify UI (app `shop-admin` → Deploy) hoặc qua MCP:
   `deploy { uuid: "38domklpfqz7uvz1raveqvxk" }` → trả `deployment_uuid`.
2. **Xác nhận đúng commit**: `get_deployment { uuid }` → `commit` phải bằng head `master` mong muốn
   (lần #252: `ddbc551825d4a7e4cb04bcb0b9ff70548508435f`), `status: finished`.
3. **Container**: `get_application` → `status: running:healthy`, `restart_count: 0`, `last_online_at` mới.
   `get_logs` chỉ nên có dòng `Listening on: http://localhost:4333/`.
4. **Smoke** (bắt buộc trước khi báo "live"):

   ```bash
   B=https://shop-admin.filixer.uk
   curl -s -o /dev/null -w '/ -> %{http_code}\n'        "$B/"          # 307 -> /sign-in
   curl -s -o /dev/null -w '/sign-in -> %{http_code}\n' "$B/sign-in"   # 200
   curl -s -o /dev/null -w '/api -> %{http_code}\n'     "$B/api"       # 200
   curl -s "$B/api/spec.json" -o /tmp/spec.json && node -e 'const s=require("/tmp/spec.json");/* đếm path + security */'
   curl -s -o /dev/null -w 'rpc -> %{http_code}\n' -X POST "$B/api/rpc/products/listProducts" \
     -H 'content-type: application/json' -d '{"json":{"page":1,"limit":1}}'   # 401, không 405/500
   ```

   Số kỳ vọng của spec từ release #252 trở đi: `openapi 3.1.1`, title **"Shop Admin API"**, **161 path**,
   `157` operation `sessionCookie` + `4` operation `storefrontKey`, **0** operation không `security`,
   **không** top-level `security`, không còn `bearerAuth`. Storefront vẫn `401 "Storefront API key is not
configured on server"` chừng nào 4 key ở §2.3 còn thiếu — đó là trạng thái đã biết, **không phải lỗi deploy**.

5. Chỉ báo "live" khi 4 bước trên cùng khớp. Lệch số ⇒ coi như deploy sai bản, đọc log rồi rollback (§7),
   **không retry mù**.

### 6.2 Migration

Release #252 (`dev`→`master`) **không có migration DB** nên deploy không cần `db:migrate` (chạy cũng là no-op).
Với range có migration: chạy `bun run db:migrate` với production `DATABASE_URL` **trước** bước smoke, và ghi
kết quả vào PR release.

## 7. Rollback

Image cũ được giữ lại sau mỗi deploy (`list_rollback_images`). Cặp rollback gần nhất (2026-11-24):

| Bản                                        | Vai trò  | Ghi chú                                |
| ------------------------------------------ | -------- | -------------------------------------- |
| `ddbc551825d4a7e4cb04bcb0b9ff70548508435f` | **live** | release #252 (OpenAPI per-op security) |
| `1336cb3e1c4cbdae695dac06eccf19e1e045e74f` | rollback | release #188 (spec cũ 163 path/bearer) |
| `4d31a98c048977d4cefeb406688d480998c1a0d8` | cũ hơn   | 2026-11-11                             |

**Khi nào rollback:** container không lên `healthy` / restart loop; smoke sai commit hoặc spec lệch số kỳ vọng;
endpoint lõi (`/sign-in`, `/api/rpc`) trả 5xx sau deploy. **Không** rollback khi chỉ thiếu env key (thêm key ở
§3 rồi deploy lại là đủ) hoặc khi một endpoint opt-in trả 401 đúng thiết kế.

Cách chạy: MCP `rollback_application { uuid, action: "rollback", commit: "<tag>", confirm: true }` hoặc UI →
app → Deployments → chọn image → Rollback. Sau rollback vẫn phải smoke lại đúng §6.1 bước 3–4.

## 8. Trạng thái live gần nhất

| Mục             | Giá trị (đo 2026-11-26)                                                                              |
| --------------- | ---------------------------------------------------------------------------------------------------- |
| Deployed commit | `ddbc551` — redeploy 2026-11-26T02:17Z (container `…-20261126T021739`), `running:healthy`, restart 0 |
| Spec production | 161 path · 157 `sessionCookie` + 4 `storefrontKey` · title "Shop Admin API"                          |
| Pages           | `/` 307 → `/sign-in`; `/sign-in` 200; `/api` 200                                                     |
| Storefront      | ✅ key đúng → **200**; không key → 401 `Missing x-storefront-key header`; key sai → 401 `Invalid…`   |
| VNPay           | ⚠️ tạm hoãn — IPN sẽ 500 tới khi thêm `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`, `VNPAY_URL`             |
