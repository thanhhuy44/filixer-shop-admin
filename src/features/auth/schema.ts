import { z } from "zod";

/**
 * Sign-in input contract (spec §5.1). Lives beside the feature instead of
 * inside the form so the shape can be validated by anything — a test, a future
 * second surface — without importing a component.
 *
 * Moved verbatim out of `components/sign-in-form.tsx`; the only addition is
 * `export`. Staff accounts are invite-only, so there is no sign-up schema.
 */

export const signInSchema = z.object({
  email: z.email(),
  password: z.string().min(8).max(128),
});

export type SignInValues = z.infer<typeof signInSchema>;
