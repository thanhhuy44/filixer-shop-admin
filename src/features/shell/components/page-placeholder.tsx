import type { ReactNode } from "react";

import type { LucideIcon } from "lucide-react";

import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";

/**
 * Module stub page — spec §3.4 empty state: one icon, a title, one line saying
 * what the module will hold. Replaced by the real screen in later phases.
 */

export interface PagePlaceholderProps {
  readonly icon: LucideIcon;
  readonly title: string;
  readonly description: string;
}

export const PagePlaceholder = ({
  icon: Icon,
  title,
  description,
}: PagePlaceholderProps): ReactNode => {
  return (
    <Empty data-testid="page-placeholder" className="min-h-[60vh]">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icon aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
};
