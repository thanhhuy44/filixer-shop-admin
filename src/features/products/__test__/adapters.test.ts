import { describe, expect, it } from "vitest";

import { toCreateProductInput, toProductRows } from "../adapters";
import type { EditorDraft } from "../components/form/editor";
import { MAX_TAGS, normalizeTags } from "../model";

const ROW = {
  id: "11111111-1111-4111-8111-111111111111",
  title: "Áo thun cotton",
  slug: "ao-thun-cotton",
  sku: "AT-001",
  status: "active" as const,
  inventory: 12,
  priceMin: 150000,
  priceMax: 350000,
  category: "Apparel",
  vendor: "Filixer",
  productType: "shirt",
  thumbnailUrl: null,
  updatedAt: "2026-10-29T10:00:00.000Z",
  createdAt: "2026-10-01T10:00:00.000Z",
  variantsCount: 3,
};

const DRAFT: EditorDraft = {
  title: "  Áo thun  ",
  handle: "ao-thun",
  handleTouched: true,
  description: "",
  status: "draft",
  category: "Apparel",
  productType: "",
  vendor: "Filixer",
  tags: "",
  baseSku: "AT",
  options: [
    { id: "option-1", name: "Size", values: ["S", "M"] },
    { id: "option-2", name: "Color", values: ["Đỏ"] },
  ],
  variants: [
    {
      key: "s / đỏ",
      sku: " AT-S-DO ",
      price: "150000",
      compareAtPrice: "",
      cost: "90000",
      barcode: "",
      inventory: "5",
    },
  ],
  images: [
    { id: "img-1", url: "https://cdn.example/a.webp", primary: true },
    { id: "img-2", url: "https://cdn.example/b.webp", primary: false },
  ],
};

describe("toProductRows", () => {
  it("maps query rows to the list model and drops null thumbnails", () => {
    expect(toProductRows([ROW])).toEqual([
      {
        id: ROW.id,
        title: ROW.title,
        sku: ROW.sku,
        status: ROW.status,
        inventory: 12,
        priceMin: 150000,
        priceMax: 350000,
        category: "Apparel",
        updatedAt: ROW.updatedAt,
        thumbnailUrl: undefined,
      },
    ]);
  });
});

describe("toCreateProductInput", () => {
  it("trims text and turns empty optional fields into null/undefined", () => {
    const input = toCreateProductInput(DRAFT);

    expect(input.title).toBe("Áo thun");
    expect(input.description).toBeNull();
    expect(input.productType).toBeNull();
    expect(input.slug).toBe("ao-thun");
    expect(input.status).toBe("draft");
  });

  it("keeps options positional and copies their values", () => {
    const input = toCreateProductInput(DRAFT);

    expect(input.options).toEqual([
      { name: "Size", position: 0, values: ["S", "M"] },
      { name: "Color", position: 1, values: ["Đỏ"] },
    ]);
  });

  it("parses money, keeps zero-filled stock and maps option values by name", () => {
    const [variant] = toCreateProductInput(DRAFT).variants;

    expect(variant).toMatchObject({
      title: "s / đỏ",
      sku: "AT-S-DO",
      barcode: null,
      price: 150000,
      compareAtPrice: null,
      costPrice: 90000,
      weight: null,
      optionValues: { Size: "s", Color: "đỏ" },
    });
  });

  it("rejects nothing but maps a blank price to 0", () => {
    const [variant] = toCreateProductInput({
      ...DRAFT,
      variants: [{ ...DRAFT.variants[0], price: "  " }],
    }).variants;

    expect(variant.price).toBe(0);
  });

  it("keeps media order and marks every entry as an image", () => {
    expect(toCreateProductInput(DRAFT).media).toEqual([
      {
        url: "https://cdn.example/a.webp",
        altText: null,
        position: 0,
        mediaType: "image",
        variantId: null,
      },
      {
        url: "https://cdn.example/b.webp",
        altText: null,
        position: 1,
        mediaType: "image",
        variantId: null,
      },
    ]);
  });
});

describe("normalizeTags", () => {
  it("trims, drops blanks and keeps the typed order", () => {
    expect(normalizeTags(" summer , , sale ")).toEqual(["summer", "sale"]);
  });

  it("de-duplicates case-insensitively, keeping the first spelling", () => {
    expect(normalizeTags("Sale, sale, SALE")).toEqual(["Sale"]);
    expect(normalizeTags("sale,sale")).toEqual(["sale"]);
  });

  it("caps the list at the server limit instead of failing later", () => {
    const raw = Array.from({ length: MAX_TAGS + 5 }, (_, i) => `tag-${i}`).join(
      ",",
    );

    expect(normalizeTags(raw)).toHaveLength(MAX_TAGS);
  });

  it("keeps an over-long tag so the server rejects it visibly", () => {
    const long = "x".repeat(65);

    expect(normalizeTags(long)).toEqual([long]);
  });

  it("sends the normalised tags with the create input", () => {
    const input = toCreateProductInput({
      ...DRAFT,
      tags: "Sale, sale, summer",
    });

    expect(input.tags).toEqual(["Sale", "summer"]);
  });
});
