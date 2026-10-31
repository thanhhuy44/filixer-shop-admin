import { os } from "@orpc/server";
import * as z from "zod";

const examples = [
  { id: 1, name: "Get groceries" },
  { id: 2, name: "Buy a new phone" },
  { id: 3, name: "Finish the project" },
];

// must be type safe
export const listExamples = os
  .input(
    // filters - search params
    z.object({
      search: z.string().optional(),
      status: z.enum(["active", "draft"]),
      // ...other filter
    }),
  )
  .handler((): Promise<ExampleType[]> => {
    // Fetch DB
    return Promise.resolve(
      examples.map((value) => ({ id: value.id.toString() })),
    );
  });

export const addExample = os
  .input(z.object({ name: z.string() }))
  .handler(({ input }) => {
    const newexample = { id: examples.length + 1, name: input.name };
    examples.push(newexample);
    return newexample;
  });
