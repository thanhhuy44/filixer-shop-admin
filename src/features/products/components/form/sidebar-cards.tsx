import type { ReactNode } from "react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import type { ProductStatus } from "../../model";

/**
 * Editor sidebar cards — TASK-2.4: status, category/collection, product type,
 * vendor and tags. Pure props; the same values land in `ProductDraft`.
 */

export interface SidebarCardsProps {
  readonly status: ProductStatus;
  readonly category: string;
  readonly productType: string;
  readonly vendor: string;
  readonly tags: string;
  readonly categories: readonly string[];
  readonly t: (key: string) => string;
  readonly onStatusChange: (status: ProductStatus) => void;
  readonly onCategoryChange: (category: string) => void;
  readonly onProductTypeChange: (value: string) => void;
  readonly onVendorChange: (value: string) => void;
  readonly onTagsChange: (value: string) => void;
}

export const SidebarCards = ({
  status,
  category,
  productType,
  vendor,
  tags,
  categories,
  t,
  onStatusChange,
  onCategoryChange,
  onProductTypeChange,
  onVendorChange,
  onTagsChange,
}: SidebarCardsProps): ReactNode => {
  return (
    <aside className="flex min-w-0 flex-col gap-3" data-testid="sidebar-cards">
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">{t("products.side_status")}</CardTitle>
        </CardHeader>
        <CardContent>
          <Select
            value={status}
            onValueChange={(value) => {
              if (value) onStatusChange(value);
            }}
          >
            <SelectTrigger
              className="w-full"
              aria-label={t("products.side_status")}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="draft">
                {t("products.status.draft")}
              </SelectItem>
              <SelectItem value="active">
                {t("products.status.active")}
              </SelectItem>
              <SelectItem value="archived">
                {t("products.status.archived")}
              </SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">
            {t("products.side_organisation")}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <Label htmlFor="product-category">
              {t("products.side_category")}
            </Label>
            <Select
              value={category}
              onValueChange={(value) => {
                if (value) onCategoryChange(value);
              }}
            >
              <SelectTrigger id="product-category" className="w-full">
                <SelectValue placeholder={t("products.category_all")} />
              </SelectTrigger>
              <SelectContent>
                {categories.map((value) => (
                  <SelectItem key={value} value={value}>
                    {value}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1">
            <Label htmlFor="product-type">{t("products.side_type")}</Label>
            <Input
              id="product-type"
              value={productType}
              onChange={(event) => onProductTypeChange(event.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1">
            <Label htmlFor="product-vendor">{t("products.side_vendor")}</Label>
            <Input
              id="product-vendor"
              value={vendor}
              onChange={(event) => onVendorChange(event.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1">
            <Label htmlFor="product-tags">{t("products.side_tags")}</Label>
            <Input
              id="product-tags"
              value={tags}
              onChange={(event) => onTagsChange(event.target.value)}
              placeholder={t("products.side_tags_hint")}
            />
          </div>
        </CardContent>
      </Card>
    </aside>
  );
};
