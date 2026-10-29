import type { ReactNode } from "react";

import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

import { slugify } from "../../editor-model";

/**
 * Title / handle / description — TASK-2.4. The handle auto-follows the title
 * until the user edits it by hand (`handleTouched`), which is the behaviour the
 * wireframe shows. Description is a plain textarea for now: the rich-text
 * editor is a separate dependency decision, so nothing here pretends to be one.
 */

export interface GeneralSectionProps {
  readonly title: string;
  readonly handle: string;
  readonly description: string;
  readonly handleTouched: boolean;
  readonly t: (key: string) => string;
  readonly onTitleChange: (value: string) => void;
  readonly onHandleChange: (value: string) => void;
  readonly onDescriptionChange: (value: string) => void;
}

export const GeneralSection = ({
  title,
  handle,
  description,
  handleTouched,
  t,
  onTitleChange,
  onHandleChange,
  onDescriptionChange,
}: GeneralSectionProps): ReactNode => {
  const changeTitle = (value: string): void => {
    onTitleChange(value);
    if (!handleTouched) onHandleChange(slugify(value));
  };

  return (
    <section className="flex flex-col gap-3" data-testid="general-section">
      <Field>
        <FieldLabel htmlFor="product-title">
          {t("products.field_title")}
        </FieldLabel>
        <Input
          id="product-title"
          value={title}
          onChange={(event) => changeTitle(event.target.value)}
        />
      </Field>

      <Field>
        <FieldLabel htmlFor="product-handle">
          {t("products.field_handle")}
        </FieldLabel>
        <Input
          id="product-handle"
          value={handle}
          onChange={(event) => onHandleChange(slugify(event.target.value))}
          className="font-mono"
        />
        <FieldDescription>{t("products.field_handle_hint")}</FieldDescription>
      </Field>

      <Field>
        <FieldLabel htmlFor="product-description">
          {t("products.field_description")}
        </FieldLabel>
        <Textarea
          id="product-description"
          value={description}
          rows={6}
          onChange={(event) => onDescriptionChange(event.target.value)}
        />
        <FieldDescription>
          {t("products.field_description_hint")}
        </FieldDescription>
      </Field>
    </section>
  );
};
