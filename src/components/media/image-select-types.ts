import type { PresignScope } from "@/hooks/use-media-upload";

/**
 * Shared contract for the image field — single (`ImageSelect`) and multiple
 * (`ImageSelect multiple`), kept in one file so the two implementations and the
 * call sites cannot drift apart.
 */

export type ImageSelectValue = string | null;
export type ImageSelectMultiValue = readonly string[];

export interface ImageSelectCommonProps {
  readonly onBlur?: () => void;
  readonly name?: string;
  readonly id?: string;
  /** Folder + RBAC scope of the library this field reads from. */
  readonly scope: PresignScope;
  /** Entity uuid when editing; omitted when creating. */
  readonly entityId?: string;
  /** Rendered label, skipped when the call site already has one. */
  readonly label?: string;
  /** Accessible name for call sites that label the field externally. */
  readonly ariaLabel?: string;
  /** Already-translated error message rendered under the field. */
  readonly error?: string;
  /** View-only: images readable, no actions, trigger does not open. */
  readonly readOnly?: boolean;
  readonly disabled?: boolean;
  /** Why the control is disabled — shown as text under it (E-1). */
  readonly disabledReason?: string;
  readonly testId?: string;
}

export interface ImageSelectSingleProps extends ImageSelectCommonProps {
  readonly multiple?: false;
  readonly value: ImageSelectValue;
  readonly onChange: (value: ImageSelectValue) => void;
  /** Preview ratio, defaults to 16 / 10 per the UI spec. */
  readonly aspectRatio?: number;
}

export interface ImageSelectMultipleProps extends ImageSelectCommonProps {
  readonly multiple: true;
  /** Order is the meaning: index 0 is the primary image and `position` in DB. */
  readonly value: ImageSelectMultiValue;
  readonly onChange: (value: ImageSelectMultiValue) => void;
}

export type ImageSelectProps =
  ImageSelectSingleProps | ImageSelectMultipleProps;
