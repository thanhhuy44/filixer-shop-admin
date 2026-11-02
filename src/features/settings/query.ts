import { orpc } from "@/orpc/client";

/**
 * Single source of truth for the Phase 8 settings queries (§4.17).
 *
 * Four independent lists, four keys: a rate edit must not refetch the tax table.
 * `shipping.listRates` takes an optional `zoneId`; the screen loads every rate
 * once and groups them by zone in the component, so editing a rate invalidates
 * one key instead of one key per zone.
 */

export const shippingZonesQueryKey = () => orpc.shipping.listZones.queryKey();

export const shippingZonesQueryOptions = () => ({
  ...orpc.shipping.listZones.queryOptions(),
  // A 403 does not become a 200 on retry, and `fulfillment`/`marketing` are
  // refused by `requireModule("settings")` on every procedure here.
  retry: false,
});

export const shippingRatesQueryKey = () => orpc.shipping.listRates.queryKey();

export const shippingRatesQueryOptions = () => ({
  ...orpc.shipping.listRates.queryOptions({ input: {} }),
  retry: false,
});

export const taxRatesQueryKey = () => orpc.tax.listRates.queryKey();

export const taxRatesQueryOptions = () => ({
  ...orpc.tax.listRates.queryOptions(),
  retry: false,
});

export const paymentMethodsQueryKey = () =>
  orpc.payments.listMethods.queryKey();

export const paymentMethodsQueryOptions = () => ({
  ...orpc.payments.listMethods.queryOptions(),
  retry: false,
});
