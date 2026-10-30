import type { ReactNode } from "react";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { toCreateProductInput } from "@/features/products/adapters";
import { ProductEditor } from "@/features/products/components/form/editor";
import type { EditorDraft } from "@/features/products/components/form/editor";
import { uploadProductMedia } from "@/features/products/upload";
import { client, orpc } from "@/orpc/client";

/**
 * `/admin/products/new` — creation view wired to `createProduct` and the
 * presigned-POST media procedure (both TASK-2.2). The browser compresses before
 * asking for a presign, so the policy's `Content-Type` matches the file it will
 * actually receive.
 */
const Page = (): ReactNode => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const create = useMutation(
    orpc.products.createProduct.mutationOptions({
      onSuccess: async () => {
        // List keys vary by ?q/?status, so invalidate the whole cache here;
        // narrowing it needs the exact input that was used for each key.
        await queryClient.invalidateQueries();
        void navigate({
          to: "/admin/products",
          search: { q: "", status: "all" },
        });
      },
    }),
  );

  const upload = (file: File): Promise<string> =>
    uploadProductMedia({
      file,
      presign: async (input) =>
        client.media.generateMediaPresignedUrl({
          filename: input.fileName,
          contentType: input.contentType as
            "image/jpeg" | "image/png" | "image/webp",
          sizeBytes: input.sizeBytes,
        }),
    });

  const save = (draft: EditorDraft): void => {
    create.mutate(toCreateProductInput(draft));
  };

  return (
    <ProductEditor
      onUpload={upload}
      onSave={save}
      onDiscard={() =>
        void navigate({
          to: "/admin/products",
          search: { q: "", status: "all" },
        })
      }
    />
  );
};

export const Route = createFileRoute("/_authed/admin/products_/new")({
  component: Page,
});
