# S3 media — IAM policy, CORS và cách kiểm

Cập nhật: 2026-11-11 · Owner: DevOps · Liên quan: Image Select (M1: `media.listObjects`, `media.deleteObject`)

## 1. Trạng thái hiện tại (đã kiểm)

- App dùng **presigned POST** để browser upload thẳng lên bucket, client S3 tạo với `forcePathStyle: true`
  (`src/orpc/router/media.ts`), nên URL dạng `https://<S3_ENDPOINT_HOST>/<bucket>/<key>`.
- Key do server sinh: `{products|collections|banners}/{entityId|general}/<uuid>-<filename>`
  (`buildUploadPolicy`). Toàn bộ object nằm trong 3 prefix này.
- Ảnh hiển thị bằng `<img src={fileUrl}>` trực tiếp, **không** qua presigned GET → bucket phải cho
  public-read ở 3 prefix trên (khớp khuyến nghị của Chief).
- Chưa có `ListObjectsV2`/`DeleteObject` trong code (M1 sẽ thêm), nhưng IAM key phải có sẵn quyền thì
  M1 mới chạy được.
- **Chặn xác minh**: repo không có `.env.local`, env `S3_*` trên Coolify (app `shop-admin`
  `38domklpfqz7uvz1raveqvxk`) đang trống → chưa thể chạy thử bằng key thật. Ba file JSON dưới đây là
  cấu hình sẵn, chỉ cần thay placeholder rồi áp.

## 2. File cấu hình

| File | Dùng để |
| --- | --- |
| `devops/s3/iam-policy.json` | Policy gắn cho IAM user/role của app: `PutObject` + `ListBucket` (giới hạn prefix) + `DeleteObject` trên 3 prefix |
| `devops/s3/bucket-policy-public-read.json` | Bucket policy cho `<img src>` đọc trực tiếp (chỉ 3 prefix media) |
| `devops/s3/cors.json` | CORS cho browser POST presigned form từ origin của admin |

Thay placeholder:

- `REPLACE_WITH_BUCKET` → giá trị `S3_BUCKET`.
- `REPLACE_WITH_APP_ORIGIN` → origin thật của admin, ví dụ `https://admin.example.com`
  (đúng `BETTER_AUTH_URL`, không có dấu `/` cuối). Nhiều môi trường thì thêm từng origin vào mảng.

## 3. Áp policy

### AWS

```bash
# 1. IAM policy cho user/role của app
aws iam create-policy --policy-name shop-admin-media \
  --policy-document file://devops/s3/iam-policy.json
aws iam attach-user-policy --user-name <user> \
  --policy-arn arn:aws:iam::<account>:policy/shop-admin-media

# 2. Bucket public-read cho 3 prefix (phải tắt Block Public Access cho phép)
aws s3api put-public-access-block --bucket "$S3_BUCKET" \
  --public-access-block-configuration \
  BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=false,RestrictPublicBuckets=false
aws s3api put-bucket-policy --bucket "$S3_BUCKET" \
  --policy file://devops/s3/bucket-policy-public-read.json

# 3. CORS
aws s3api put-bucket-cors --bucket "$S3_BUCKET" --cors-configuration file://devops/s3/cors.json
```

### MinIO / S3-compatible

```bash
mc alias set shop "$S3_ENDPOINT" "$S3_ACCESS_KEY_ID" "$S3_SECRET_ACCESS_KEY"
mc admin policy create shop shop-admin-media devops/s3/iam-policy.json
mc admin policy attach shop shop-admin-media --user <user>
mc anonymous set download shop/"$S3_BUCKET"/products
mc anonymous set download shop/"$S3_BUCKET"/collections
mc anonymous set download shop/"$S3_BUCKET"/banners
# CORS: MinIO đọc từ env của server, không có file JSON tương đương
#   MINIO_API_CORS_ALLOW_ORIGIN=https://admin.example.com
```

## 4. Cách kiểm khi có key thật

Điều kiện: đã điền `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`
vào Coolify → app `shop-admin` → Environment Variables, rồi **Deploy** lại.

```bash
# 0. Key chỉ export trong shell, không commit, không dán vào chat
export AWS_ACCESS_KEY_ID=... AWS_SECRET_ACCESS_KEY=... AWS_DEFAULT_REGION="$S3_REGION"
export S3_BUCKET=... S3_ENDPOINT=...   # endpoint có scheme

# 1. List theo prefix (quyền của M1) — mong đợi 200 + danh sách object
aws --endpoint-url "$S3_ENDPOINT" s3api list-objects-v2 \
  --bucket "$S3_BUCKET" --prefix products/ --max-keys 5

# 2. Prefix ngoài phạm vi — mong đợi AccessDenied (đúng thiết kế: chỉ 3 prefix)
aws --endpoint-url "$S3_ENDPOINT" s3api list-objects-v2 \
  --bucket "$S3_BUCKET" --prefix private/ --max-keys 1

# 3. Put + Delete (đúng đường dẫn key app sinh ra)
printf 'probe' > /tmp/probe.txt
aws --endpoint-url "$S3_ENDPOINT" s3api put-object \
  --bucket "$S3_BUCKET" --key products/general/devops-probe.txt --body /tmp/probe.txt
curl -s -o /dev/null -w 'public_read=%{http_code}\n' \
  "$S3_ENDPOINT/$S3_BUCKET/products/general/devops-probe.txt"   # mong đợi 200
aws --endpoint-url "$S3_ENDPOINT" s3api delete-object \
  --bucket "$S3_BUCKET" --key products/general/devops-probe.txt

# 4. CORS preflight từ origin của admin — mong đợi 200/204 + access-control-allow-origin
curl -s -i -X OPTIONS "$S3_ENDPOINT/$S3_BUCKET/products/general/probe.webp" \
  -H "Origin: $APP_ORIGIN" \
  -H 'Access-Control-Request-Method: POST' | head -20

# 5. Trong app: media.getStorageStatus phải trả configured=true,
#    và upload thử 1 ảnh ở trang sản phẩm (network: POST 204 + ảnh hiện ngay)
```

`APP_ORIGIN` = domain admin đã gắn trên Coolify (`https://...`), không phải domain `sslip.io` tạm nếu
đã đổi domain.

## 5. Bảng chẩn đoán nhanh

| Triệu chứng | Nguyên nhân thường gặp |
| --- | --- |
| Presign trả 403/`AccessDenied` | IAM thiếu `s3:PutObject`, sai bucket trong ARN, hoặc `S3_ENDPOINT` khác bucket thật |
| Upload xong nhưng browser báo CORS | `cors.json` chưa áp hoặc thiếu origin (scheme + port phải khớp tuyệt đối) |
| Ảnh `<img>` trắng/403 | Bucket private, chưa áp bucket policy public-read (mục 3) hoặc Block Public Access còn bật |
| `media.listObjects` 403 | Thiếu `s3:ListBucket`, hoặc prefix condition không khớp prefix client gửi |
| `media.deleteObject` 403 | Thiếu `s3:DeleteObject` trên đúng prefix |
| List trả rỗng dù có ảnh | Bucket thật khác `S3_BUCKET`, hoặc `forcePathStyle` + endpoint sai host |

## 6. Việc còn lại

1. Điền `S3_*` trên Coolify (user cấu hình) → deploy lại → chạy mục 4.
2. Nếu dùng CDN (CloudFront/Cloudflare) thay vì public-read bucket: đổi `fileUrl` trong
   `generatePresignedUrl` sang host CDN và bỏ `bucket-policy-public-read.json`; khi đó cần thêm
   `s3:GetObject` cho CDN origin access identity.
3. Nếu M1 gửi `Delimiter` trong `ListObjectsV2`, phải thêm
   `StringEquals: { "s3:delimiter": "/" }` vào condition `MediaListPrefixes`.
