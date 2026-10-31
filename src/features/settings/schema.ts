import { z } from "zod";

/**
 * Invite form contract — moved out of `components/invite-dialog.tsx` so the
 * dialog is a view and the validation lives with the feature's other schema.
 * Same schema as before, no behaviour change.
 */
export const inviteSchema = z.object({
  email: z.email(),
  role: z.enum(["manager", "fulfillment", "marketing"]),
});

export type InviteValues = z.infer<typeof inviteSchema>;
