# Runbook — Deploy Shop Admin lên Coolify

Cập nhật: 2026-11-10 · Owner: DevOps

## 1. Hạ tầng

| Thành phần | Giá trị |
| --- | --- |
| Coolify | v4.7.3, team "Root Team" |
| Server | `localhost` — `cekfl15imtkjsmggqsjyxr51` |
| Project | `Shop` — `phwsvdth4s1g7o6ksmjpc8m1` (tách riêng khỏi `Docker apps`) |
| Environment | `production` — `9ucmhbuftjcpg7l9imf4wxsm` |
| Destination | `coolify` — `upvtwejewohtgkvsaaizdfyc` |
| Application | `shop-admin` — `38domklpfqz7uvz1raveqvxk` |
| Repo / branch | `thanhhuy44/filixer-shop-admin` @ `master` (private) |
| Git auth | deploy key read-only — Coolify private key `g4tmscgdhdvqkwanvbxq0tr1` |
| Build pack | **nixpacks** (template TanStack Start — không dùng Dockerfile) |
| Install / build / start | `bun install --frozen-lockfile` / `NITRO_PRESET=node-server bun run build` / `node .output/server/index.mjs` |
| Runtime | Node 22 (`NIXPACKS_NODE_VERSION=22`, biến buildpack-control trong app) |
| Container port | 3000 (`ports_exposes`) |
| Health check | HTTP GET `/`, mong đợi 200 |
| Domain | đang để domain tạm Coolify cấp (`…sslip.io`) — user sẽ gắn domain thật |

Postgres/Redis dùng chung nằm trong project `Databases`
(`postgresql-database` = `nnhs9hkyixqa6fckzyxsxwsz`, `redis-database` = `ioyzldn7sczd8vhn2atzntkt`).

## 2. Cái bẫy đã gặp (đừng lặp lại)

- **Nitro + Bun**: build bằng Bun làm Nitro chọn preset `bun`; bundle gọi `Bun.serve` và crash trên Node
  (`ReferenceError: Bun is not defined`). Vì vậy build command **phải** có `NITRO_PRESET=node-server`.
- **Node version**: nixpacks mặc định Node 18 (EOL) và cảnh báo trong log. Đã set
  `NIXPACKS_NODE_VERSION=22` (build-time, không phải secret — giữ nguyên biến này).
- `GET /` trả **307 → /sign-in**, nên health check 200 phải theo redirect; `/sign-in` trả 200.

## 3. Biến môi trường

Chỉ có 1 biến hạ tầng đang đặt sẵn:

- `NIXPACKS_NODE_VERSION=22` — build-time, **không xoá**.

User tự nhập (app **fail-fast khi boot** nếu thiếu 3 biến đầu, xem `src/env/server.ts`):

- `DATABASE_URL` — `postgresql://<user>:<pass>@postgresql-database:5432/<db>`
- `BETTER_AUTH_SECRET` — ≥ 32 ký tự, sinh bằng `bunx @better-auth/cli secret`
- `BETTER_AUTH_URL` — URL public thật của app (phải khớp domain, vd `https://admin.example.com`)
- `PORT=3000` (Coolify tự inject theo `ports_exposes`)

Optional (thiếu vẫn boot, chỉ lỗi khi dùng feature):

- S3: `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`
- VNPay: `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`, `VNPAY_URL`
- Storefront: `STOREFRONT_API_KEY` (≥ 32 ký tự)
- Seed owner (`bun run db:seed`): `OWNER_EMAIL`, `OWNER_PASSWORD`

Không set `NODE_ENV` tay.

## 4. Quy trình deploy

1. Nhập các biến ở mục 3 (Environment Variables) → **Save**.
2. General → Domain: thay domain tạm bằng domain thật, bật HTTPS.
3. Migration DB trước lần deploy đầu (mục 6).
4. Bấm **Deploy** (hoặc `deploy` qua MCP). Log nixpacks phải hiện `NIXPACKS_NODE_VERSION=22`.
5. Kiểm tra: app `running:healthy`, log có `➜ Listening on: http://localhost:3000/`,
   `curl -L https://<domain>/` trả 200 ở `/sign-in`.

Auto-deploy qua webhook **chưa bật** (deploy key không tạo webhook). Muốn auto-deploy phải cài
GitHub App `spotless-coolify` (org `filixer`) cho repo này rồi đổi git source của app.

## 5. Rollback

Coolify → app `shop-admin` → Deployments → chọn deployment trước → **Rollback**
(hoặc `rollback_application` với image tag cũ trong `list_rollback_images`).

## 6. Migration DB

Image runtime chỉ có `.output` (không có `drizzle-kit`), nên migrate chạy từ máy dev trỏ vào DB production:

```bash
DATABASE_URL='postgresql://...' bun run db:migrate   # chỉ migrate, KHÔNG db:push
```

Việc cần làm tiếp: thêm build target / one-off job migrate vào Coolify để chạy tự động trong pipeline.

## 7. Kiểm chứng cục bộ (không cần deploy)

```bash
bun install --frozen-lockfile
NITRO_PRESET=node-server bun run build
node .output/server/index.mjs        # cần DATABASE_URL / BETTER_AUTH_SECRET / BETTER_AUTH_URL hợp lệ về format
curl -sL -o /dev/null -w '%{http_code}\n' http://localhost:3000/   # 200
```
