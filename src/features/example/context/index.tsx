import { createContext, useContext } from "react";
import type { ReactNode } from "react";

import { useQuery } from "@tanstack/react-query";
import { useSearch } from "@tanstack/react-router";
import { useDebounceValue } from "usehooks-ts";

import { exampleListQueryOptions } from "../query";
import type { ExampleSearchParams } from "../schema";

/**
 * The query type is inferred end-to-end: `exampleListQueryOptions` carries the
 * procedure input/output, so the context never re-declares an `ExampleType` by
 * hand. `ReturnType` keeps `UseQueryResult` (data + error + status flags) in
 * lockstep with the query instead of duplicating it.
 */
const useExampleListQuery = (filters: ExampleSearchParams) => {
  const [debouncedSearch] = useDebounceValue(filters.search ?? "", 500);

  return useQuery(
    exampleListQueryOptions({ ...filters, search: debouncedSearch }),
  );
};

type ExampleContextValue = {
  examples: ReturnType<typeof useExampleListQuery>;
};

export const ExampleContext = createContext<ExampleContextValue | null>(null);

export const ExampleContextProvider = ({
  children,
}: {
  children: ReactNode;
}): ReactNode => {
  const searchParams = useSearch({ from: "/example" });
  const examples = useExampleListQuery(searchParams);

  return (
    <ExampleContext.Provider value={{ examples }}>
      {children}
    </ExampleContext.Provider>
  );
};

export const useExampleContext = (): ExampleContextValue => {
  const context = useContext(ExampleContext);

  if (!context) {
    throw new Error(
      "useExampleContext must be used within ExampleContextProvider",
    );
  }

  return context;
};
