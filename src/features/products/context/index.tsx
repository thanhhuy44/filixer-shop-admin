import { createContext, useContext, useState } from "react";
import type { ReactNode } from "react";

import type { Product, ProductStatus, StatusFilter } from "../model";
import {
  clearSelection as emptySelection,
  filterProducts,
  toggleAll,
  toggleSelection,
} from "../model";

/**
 * Product list state. Rows are injected (`initialProducts`) because
 * `listProducts` is TASK-2.2 work; the search/status values are owned by the
 * route's URL search params and passed in, so this provider never invents a
 * second source of truth for filters.
 */

export interface ProductsContextValue {
  readonly products: readonly Product[];
  readonly visible: readonly Product[];
  readonly selection: readonly string[];
  readonly status: StatusFilter;
  readonly query: string;
  readonly toggle: (id: string) => void;
  readonly toggleAllVisible: () => void;
  readonly clearSelection: () => void;
  readonly archiveSelected: () => void;
  readonly removeSelected: () => void;
}

const ProductsContext = createContext<ProductsContextValue | null>(null);

export interface ProductsProviderProps {
  readonly children: ReactNode;
  readonly initialProducts?: readonly Product[];
  /** Rows from `listProducts`; when given they are the source of truth. */
  readonly products?: readonly Product[];
  readonly status?: StatusFilter;
  readonly query?: string;
}

export const ProductsProvider = ({
  children,
  initialProducts = [],
  products: serverProducts,
  status = "all",
  query = "",
}: ProductsProviderProps): ReactNode => {
  const [products, setProducts] = useState<readonly Product[]>(initialProducts);
  const [selection, setSelection] = useState<readonly string[]>([]);

  const source = serverProducts ?? products;
  const visible = filterProducts(source, status, query);

  const toggle = (id: string): void => {
    setSelection((current) => toggleSelection(current, id));
  };

  const toggleAllVisible = (): void => {
    setSelection((current) =>
      toggleAll(
        current,
        visible.map((product) => product.id),
      ),
    );
  };

  const clearSelection = (): void => {
    setSelection(emptySelection());
  };

  const setStatusFor = (
    ids: readonly string[],
    nextStatus: ProductStatus,
  ): void => {
    setProducts((current) =>
      current.map((product) =>
        ids.includes(product.id) ? { ...product, status: nextStatus } : product,
      ),
    );
    setSelection(emptySelection());
  };

  const archiveSelected = (): void => {
    setStatusFor(selection, "archived");
  };

  const removeSelected = (): void => {
    setProducts((current) =>
      current.filter((product) => !selection.includes(product.id)),
    );
    setSelection(emptySelection());
  };

  return (
    <ProductsContext
      value={{
        products: source,
        visible,
        selection,
        status,
        query,
        toggle,
        toggleAllVisible,
        clearSelection,
        archiveSelected,
        removeSelected,
      }}
    >
      {children}
    </ProductsContext>
  );
};

export const useProducts = (): ProductsContextValue => {
  const context = useContext(ProductsContext);

  if (!context) {
    throw new Error("useProducts must be used within a ProductsProvider.");
  }

  return context;
};
