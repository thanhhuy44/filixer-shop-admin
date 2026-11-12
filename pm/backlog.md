# Backlog — Shop Admin Next Phases (Phase 15 & 16)

Cập nhật: 2026-11-12 · Nguồn: `pm/plan.md` & `TASK.md` · Trạng thái: Sẵn sàng cho scheduler.
Quy ước: 1 owner/task; 1 slot = 1 task (11:00 / 17:00 / 23:00); `DONE` = DoD đạt + test liên quan xanh.

## Phase 15: Quality Hardening, Edge-Case Safety & Bug Backlog

| Task ID       | Task                                                                                                        | Owner              | Phụ thuộc    | DoD / Gate                                                     | Slot gợi ý     |
| ------------- | ----------------------------------------------------------------------------------------------------------- | ------------------ | ------------ | -------------------------------------------------------------- | -------------- |
| **TASK-15.1** | Search unaccent tiếng Việt (ao → Áo) & chuẩn hoá `imageUrlSql` trong `inventory.ts`                         | Backend            | —            | `bun run verify` + `bun run test:db` (unaccent tests pass)     | Slot 1 (11:00) |
| **TASK-15.2** | So sánh parsed S3 key chống bypass reference-check, bổ sung entityType vào panel 409, script dọn ảnh mồ côi | Backend & Frontend | TASK-15.1    | `bun run verify` + unit test key parsing / conflict formatting | Slot 2 (17:00) |
| **TASK-15.3** | UI polish: dynamic DragOverlay dimensions & khôi phục accessible focus sau khi xoá ảnh tile ✕               | Frontend           | —            | `bun run verify` + `image-multi-select.test.tsx` pass          | Slot 3 (23:00) |
| **TASK-15.4** | TouchSensor mobile long-press (250ms) & audit responsiveness 390px trên 19 route admin                      | Frontend & QC      | TASK-15.3    | `bun run verify` + Playwright mobile spec pass                 | Slot 4 (11:00) |
| **TASK-15.5** | Xử lý danh sách bug backlog từ đợt audit QC (i18n missing keys, layout shift, validation edge cases)        | Frontend & QC      | TASK-15.1..4 | `bun run verify` + toàn bộ Playwright suite pass               | Slot 5 (17:00) |

## Phase 16: Production Readiness & Master Release

| Task ID       | Task                                                                                                                    | Owner        | Phụ thuộc | DoD / Gate                                                               | Slot gợi ý     |
| ------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------ | --------- | ------------------------------------------------------------------------ | -------------- |
| **TASK-16.1** | Audit & kiểm tra 100% biến môi trường production trên Coolify (`DATABASE_URL`, `S3_*`, `VNPAY_*`, `STOREFRONT_API_KEY`) | DevOps       | Phase 15  | Checklist ký trong `devops/coolify-deploy.md`, bucket connectivity OK    | Slot 6 (23:00) |
| **TASK-16.2** | User merge PR #188 (`dev` → `master`), chạy `bun run db:migrate` prod, deploy Coolify, smoke test HTTP 200              | Chief & User | TASK-16.1 | HTTP 200 tại public domain, `/sign-in`, `/api/rpc`, 0 pending migrations | Slot 7 (11:00) |
