import { describe, expect, it } from "vitest";

import {
  toCreateProductInput,
  toEditorDraft,
  toProductRows,
  toUpdateProductInput,
} from "../adapters";
import type { EditorDraft } from "../editor";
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

const DETAIL = {
  id: "22222222-2222-4222-8222-222222222222",
  title: "Áo thun cotton",
  slug: "ao-thun-cotton",
  description: "Mô tả",
  vendor: "Filixer",
  productType: "shirt",
  tags: ["cotton", "sale"],
  status: "active" as const,
  createdAt: "2026-10-29T10:00:00.000Z",
  updatedAt: "2026-10-29T10:00:00.000Z",
  options: [
    {
      id: "33333333-3333-4333-8333-333333333333",
      name: "Size",
      position: 0,
      values: [
        { id: "44444444-4444-4444-8444-444444444441", value: "S", position: 0 },
        { id: "44444444-4444-4444-8444-444444444442", value: "M", position: 1 },
      ],
    },
  ],
  variants: [
    {
      id: "55555555-5555-4555-8555-555555555551",
      productId: "22222222-2222-4222-8222-222222222222",
      title: "S",
      sku: "AT-001-S",
      barcode: null,
      price: 150000,
      compareAtPrice: 200000,
      costPrice: null,
      weight: null,
      createdAt: "2026-10-29T10:00:00.000Z",
      updatedAt: "2026-10-29T10:00:00.000Z",
    },
  ],
  media: [
    {
      id: "66666666-6666-4666-8666-666666666666",
      productId: "22222222-2222-4222-8222-222222222222",
      variantId: null,
      url: "https://cdn.example.com/a.jpg",
      altText: null,
      position: 0,
      mediaType: "image" as const,
      createdAt: "2026-10-29T10:00:00.000Z",
      updatedAt: "2026-10-29T10:00:00.000Z",
    },
  ],
};

describe("toEditorDraft", () => {
  it("seeds the editor from the server row without losing the variant keys", () => {
    const draft = toEditorDraft(DETAIL);

    expect(draft.title).toBe("Áo thun cotton");
    // The slug came from the server, so a later title edit must not rewrite it.
    expect(draft.handle).toBe("ao-thun-cotton");
    expect(draft.handleTouched).toBe(true);
    expect(draft.tags).toBe("cotton, sale");
    expect(draft.options).toEqual([
      { id: DETAIL.options[0].id, name: "Size", values: ["S", "M"] },
    ]);
    // The matrix rebuilds variants from `optionName / value`, so the key has to
    // survive the round-trip unchanged.
    expect(draft.variants?.[0]).toMatchObject({
      key: "S",
      sku: "AT-001-S",
      price: "150000",
      compareAtPrice: "200000",
      cost: "",
      barcode: "",
    });
    expect(draft.images).toEqual([
      {
        id: DETAIL.media[0].id,
        url: "https://cdn.example.com/a.jpg",
        primary: true,
      },
    ]);
  });
});

describe("toUpdateProductInput", () => {
  it("sends the create payload plus the id", () => {
    const draft: EditorDraft = {
      ...(toEditorDraft(DETAIL) as EditorDraft),
    };
    const input = toUpdateProductInput(draft, DETAIL.id);

    expect(input.id).toBe(DETAIL.id);
    expect(input.title).toBe("Áo thun cotton");
    expect(input.variants?.[0]).toMatchObject({
      sku: "AT-001-S",
      price: 150000,
    });
  });
});
