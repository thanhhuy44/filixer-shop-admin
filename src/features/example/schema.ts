import z from "zod";

export const exampleSearchParamsSchema = z.object({
  search: z.string().optional(),
  status: z.enum(["active", "draft"]),
  // ...other filter
});

export type ExampleSearchParams = z.infer<typeof exampleSearchParamsSchema>;
