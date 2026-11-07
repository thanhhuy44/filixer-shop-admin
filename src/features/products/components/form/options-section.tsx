import type { ReactNode } from "react";

import { PlusIcon, Trash2Icon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import {
  formatOptionValues,
  MAX_VARIANTS,
  parseOptionValues,
} from "../../editor-model";
import type { OptionDraft } from "../../editor-model";

/**
 * Option builder + variant counter — TASK-2.4. Each option is a name plus its
 * values; the parent rebuilds the cartesian matrix from these and reports the
 * capped total so the user sees the 100-variant ceiling before saving.
 */

export interface OptionsSectionProps {
  readonly options: readonly OptionDraft[];
  readonly totalVariants: number;
  readonly capped: boolean;
  readonly t: (key: string) => string;
  readonly onChange: (options: readonly OptionDraft[]) => void;
}

export const OptionsSection = ({
  options,
  totalVariants,
  capped,
  t,
  onChange,
}: OptionsSectionProps): ReactNode => {
  const addOption = (): void => {
    onChange([
      ...options,
      {
        id: `option-${options.length + 1}`,
        name: "",
        valuesRaw: "",
        values: [],
      },
    ]);
  };

  const updateOption = (id: string, patch: Partial<OptionDraft>): void => {
    onChange(
      options.map((option) =>
        option.id === id ? { ...option, ...patch } : option,
      ),
    );
  };

  const removeOption = (id: string): void => {
    onChange(options.filter((option) => option.id !== id));
  };

  return (
    <section className="flex flex-col gap-3" data-testid="options-section">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-medium">{t("products.options_title")}</h2>
        <Button size="sm" variant="secondary" onClick={addOption}>
          <PlusIcon aria-hidden="true" />
          {t("products.options_add")}
        </Button>
      </div>

      {options.length === 0 ? (
        <p className="text-sm text-fg-secondary">
          {t("products.options_empty")}
        </p>
      ) : null}

      {options.map((option) => (
        <div
          key={option.id}
          data-testid={`option-${option.id}`}
          className="flex flex-col gap-2 rounded-md border border-border p-2 md:flex-row md:items-center"
        >
          <Input
            value={option.name}
            onChange={(event) =>
              updateOption(option.id, { name: event.target.value })
            }
            aria-label={t("products.option_name")}
            placeholder={t("products.option_name_placeholder")}
            className="md:w-40"
          />
          <Input
            // Bound to the raw text: the comma the operator just typed has to
            // survive the render, and only the parsed copy feeds the matrix.
            value={option.valuesRaw}
            onChange={(event) =>
              updateOption(option.id, {
                valuesRaw: event.target.value,
                values: parseOptionValues(event.target.value),
              })
            }
            // Normalised back to "S, M, L" once the operator leaves the field:
            // while typing, "S, M," is a legitimate intermediate state.
            onBlur={() =>
              updateOption(option.id, {
                valuesRaw: formatOptionValues(option.values),
              })
            }
            aria-label={t("products.option_values")}
            placeholder={t("products.option_values_placeholder")}
            className="md:flex-1"
          />
          <Button
            size="icon"
            variant="ghost"
            aria-label={t("products.option_remove")}
            onClick={() => removeOption(option.id)}
          >
            <Trash2Icon aria-hidden="true" />
          </Button>
        </div>
      ))}

      <div className="flex items-center gap-2">
        <Badge variant="secondary">
          {t("products.variants_count")
            .replace("{count}", String(totalVariants))
            .replace("{max}", String(MAX_VARIANTS))}
        </Badge>
        {capped ? (
          <span role="alert" className="text-xs text-warning">
            {t("products.variants_capped").replace(
              "{max}",
              String(MAX_VARIANTS),
            )}
          </span>
        ) : null}
      </div>
    </section>
  );
};
