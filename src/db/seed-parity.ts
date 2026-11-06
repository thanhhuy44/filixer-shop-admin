import { eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";

import type * as schema from "@/db/schema.ts";
import {
  collectionProducts,
  collections,
  customerAddresses,
  customers,
  inventoryLevels,
  locations,
  orderItems,
  orders,
  productOptions,
  productOptionValues,
  products,
  productVariantOptionValues,
  productVariants,
} from "@/db/schema.ts";

export interface SeedParityOptions {
  storeId: string;
  staffId: string;
}

export interface SeedParityResult {
  locationsCount: number;
  collectionsCount: number;
  productsCount: number;
  variantsCount: number;
  customersCount: number;
  ordersCount: number;
}

// 3 Warehouses
export const DEMO_WAREHOUSES = [
  {
    name: "Kho Tổng TP.HCM",
    addressLine1: "123 Nguyễn Huệ, Phường Bến Nghé, Quận 1",
    city: "Hồ Chí Minh",
    country: "VN",
    isActive: true,
    isFulfillmentOrigin: true,
  },
  {
    name: "Kho Hà Nội",
    addressLine1: "45 Tràng Tiền, Phường Tràng Tiền, Quận Hoàn Kiếm",
    city: "Hà Nội",
    country: "VN",
    isActive: true,
    isFulfillmentOrigin: false,
  },
  {
    name: "Kho Đà Nẵng",
    addressLine1: "78 Bạch Đằng, Phường Hải Châu 1, Quận Hải Châu",
    city: "Đà Nẵng",
    country: "VN",
    isActive: true,
    isFulfillmentOrigin: false,
  },
];

// 10 Collections
export const DEMO_COLLECTIONS = [
  {
    title: "Bộ Sưu Tập Áo Dài Tết",
    slug: "ao-dai-tet",
    description:
      "Bộ sưu tập áo dài chào đón Tết Nguyên Đán với sắc đỏ, vàng rực rỡ và họa tiết may mắn.",
  },
  {
    title: "Áo Dài Cưới Sang Trọng",
    slug: "ao-dai-cuoi",
    description:
      "Các mẫu áo dài cô dâu và chú rể đính kết thủ công tinh xảo, chất liệu gấm lụa cao cấp.",
  },
  {
    title: "Áo Dài Cách Tân Năng Động",
    slug: "ao-dai-cach-tan",
    description:
      "Thiết kế hiện đại, tà lửng tiện dụng, phù hợp diện dạo phố, đi làm và dự tiệc nhẹ.",
  },
  {
    title: "Áo Dài Nữ Sinh & Giảng Đường",
    slug: "ao-dai-nu-sinh",
    description:
      "Áo dài trắng truyền thống may từ lụa chiffon, tằm ý mềm mát, chuẩn mực học đường.",
  },
  {
    title: "Áo Dài Gấm Hoàng Gia",
    slug: "ao-dai-gam-hoang-gia",
    description:
      "Vải gấm thượng hạng dệt hoa chìm sang trọng, phong cách vương giả quý phái.",
  },
  {
    title: "Áo Dài Lụa Tơ Tằm Hà Đông",
    slug: "ao-dai-lua-to-tam",
    description:
      "Lụa dệt thủ công làng nghề truyền thống, mỏng nhẹ, thoáng khí và thân thiện với làn da.",
  },
  {
    title: "Áo Dài Nam Truyền Thống",
    slug: "ao-dai-nam",
    description:
      "Dáng áo nam 5 thân đứng form uy nghiêm, thêu hoạ tiết rồng phượng và trống đồng.",
  },
  {
    title: "Áo Dài Trẻ Em Du Xuân",
    slug: "ao-dai-tre-em",
    description:
      "Bộ áo dài cho bé trai và bé gái đáng yêu, may từ vải lụa tơ mềm không gây kích ứng da.",
  },
  {
    title: "Phụ Kiện Áo Dài & Khăn Đóng",
    slug: "phu-kien-ao-dai",
    description:
      "Khăn đóng đội đầu, kiềng bạc, trâm cài tóc và túi gấm đồng điệu cho trang phục áo dài.",
  },
  {
    title: "Mẫu Mới Bán Chạy",
    slug: "mau-moi-ban-chay",
    description:
      "Top các sản phẩm được khách hàng yêu thích và săn đón nhiều nhất trong tháng.",
  },
];

// 50 Products definitions
const PRODUCT_TEMPLATES = [
  {
    prefix: "Áo Dài Lụa Thêu Hoa Sen",
    type: "Áo Dài",
    vendor: "Nàng Thơ",
    tags: ["áo dài", "hoa sen", "lụa", "truyền thống"],
    basePrice: 850000,
  },
  {
    prefix: "Áo Dài Cách Tân Tay Lỡ",
    type: "Áo Dài",
    vendor: "Áo Dài Trẻ",
    tags: ["áo dài", "cách tân", "dạo phố"],
    basePrice: 650000,
  },
  {
    prefix: "Áo Dài Gấm Thượng Hải",
    type: "Áo Dài",
    vendor: "Nàng Thơ",
    tags: ["áo dài", "gấm", "hoàng gia"],
    basePrice: 1200000,
  },
  {
    prefix: "Áo Dài Cô Dâu Đính Pha Lê",
    type: "Áo Dài Cưới",
    vendor: "Hỷ Phục",
    tags: ["áo dài cưới", "cô dâu", "pha lê"],
    basePrice: 2500000,
  },
  {
    prefix: "Áo Dài Nam Long Vân",
    type: "Áo Dài Nam",
    vendor: "Nam Phong",
    tags: ["áo dài nam", "long vân", "truyền thống"],
    basePrice: 1100000,
  },
  {
    prefix: "Áo Dài Chiffon Dáng Suông",
    type: "Áo Dài",
    vendor: "Duyên Việt",
    tags: ["chiffon", "dáng suông", "nữ sinh"],
    basePrice: 720000,
  },
  {
    prefix: "Áo Dài Nhung Đỏ Huyền Bí",
    type: "Áo Dài",
    vendor: "Nàng Thơ",
    tags: ["nhung", "đỏ", "tết", "quý phái"],
    basePrice: 1450000,
  },
  {
    prefix: "Áo Dài Linen Mộc Mạc",
    type: "Áo Dài",
    vendor: "Mộc Linh",
    tags: ["linen", "mộc", "cách tân"],
    basePrice: 580000,
  },
  {
    prefix: "Áo Dài Trẻ Em Họa Tiết Cá Chép",
    type: "Áo Dài Trẻ Em",
    vendor: "Bé Xinh",
    tags: ["trẻ em", "bé trai", "bé gái", "tết"],
    basePrice: 420000,
  },
  {
    prefix: "Khăn Đóng Lụa Gấm Cao Cấp",
    type: "Phụ Kiện",
    vendor: "Hỷ Phục",
    tags: ["phụ kiện", "khăn đóng"],
    basePrice: 180000,
  },
];

const VARIANT_SIZES = ["S", "M", "L", "XL"];

export const buildDemoProductsList = (): Array<{
  title: string;
  slug: string;
  description: string;
  vendor: string;
  productType: string;
  tags: string[];
  status: "active" | "draft" | "archived";
  basePrice: number;
  collectionSlug: string;
}> => {
  const result = [];

  for (let i = 1; i <= 50; i++) {
    const template = PRODUCT_TEMPLATES[(i - 1) % PRODUCT_TEMPLATES.length];
    const collection = DEMO_COLLECTIONS[(i - 1) % DEMO_COLLECTIONS.length];
    const numStr = String(i).padStart(2, "0");
    const status: "active" | "draft" | "archived" =
      i % 15 === 0 ? "archived" : i % 7 === 0 ? "draft" : "active";

    result.push({
      title: `${template.prefix} - Mẫu ${numStr}`,
      slug: `ao-dai-demo-${numStr}`,
      description: `Thiết kế ${template.prefix} mã ${numStr} chất lượng cao, đường may tỉ mỉ, tôn dáng người mặc. Phù hợp diện trong các dịp lễ tết và sự kiện quan trọng.`,
      vendor: template.vendor,
      productType: template.type,
      tags: [...template.tags, `mẫu-${numStr}`],
      status,
      basePrice: template.basePrice + (i % 5) * 50000,
      collectionSlug: collection.slug,
    });
  }

  return result;
};

// 20 Demo Customers
export const DEMO_CUSTOMERS = [
  {
    firstName: "Lê Thị",
    lastName: "Mai",
    email: "mai.le@example.com",
    phone: "0901234501",
    city: "Hồ Chí Minh",
    address: "12 Pasteur, Quận 1",
  },
  {
    firstName: "Nguyễn Văn",
    lastName: "Hùng",
    email: "hung.nguyen@example.com",
    phone: "0901234502",
    city: "Hà Nội",
    address: "45 Hai Bà Trưng, Hoàn Kiếm",
  },
  {
    firstName: "Trần Thị",
    lastName: "Hương",
    email: "huong.tran@example.com",
    phone: "0901234503",
    city: "Đà Nẵng",
    address: "67 Lê Duẩn, Hải Châu",
  },
  {
    firstName: "Phạm Minh",
    lastName: "Tuấn",
    email: "tuan.pham@example.com",
    phone: "0901234504",
    city: "Hồ Chí Minh",
    address: "89 Điện Biên Phủ, Bình Thạnh",
  },
  {
    firstName: "Võ Thị",
    lastName: "Lan",
    email: "lan.vo@example.com",
    phone: "0901234505",
    city: "Cần Thơ",
    address: "23 30 Tháng 4, Ninh Kiều",
  },
  {
    firstName: "Hoàng Đức",
    lastName: "Long",
    email: "long.hoang@example.com",
    phone: "0901234506",
    city: "Hải Phòng",
    address: "101 Lạch Tray, Ngô Quyền",
  },
  {
    firstName: "Đặng Thị",
    lastName: "Ngọc",
    email: "ngoc.dang@example.com",
    phone: "0901234507",
    city: "Huế",
    address: "34 Hùng Vương, Phú Nhuận",
  },
  {
    firstName: "Bùi Quốc",
    lastName: "Bảo",
    email: "bao.bui@example.com",
    phone: "0901234508",
    city: "Hồ Chí Minh",
    address: "56 Nguyễn Trãi, Quận 5",
  },
  {
    firstName: "Đỗ Thị",
    lastName: "Thảo",
    email: "thao.do@example.com",
    phone: "0901234509",
    city: "Hà Nội",
    address: "78 Phố Huế, Hai Bà Trưng",
  },
  {
    firstName: "Ngô Văn",
    lastName: "Thành",
    email: "thanh.ngo@example.com",
    phone: "0901234510",
    city: "Nha Trang",
    address: "90 Trần Phú, Lộc Thọ",
  },
  {
    firstName: "Dương Thị",
    lastName: "Cúc",
    email: "cuc.duong@example.com",
    phone: "0901234511",
    city: "Hồ Chí Minh",
    address: "112 Võ Văn Tần, Quận 3",
  },
  {
    firstName: "Lý Gia",
    lastName: "Hân",
    email: "han.ly@example.com",
    phone: "0901234512",
    city: "Hà Nội",
    address: "134 Giảng Võ, Ba Đình",
  },
  {
    firstName: "Vũ Đình",
    lastName: "Khoa",
    email: "khoa.vu@example.com",
    phone: "0901234513",
    city: "Vũng Tàu",
    address: "156 Thùy Vân, Phường Thắng Tam",
  },
  {
    firstName: "Trịnh Thị",
    lastName: "Yến",
    email: "yen.trinh@example.com",
    phone: "0901234514",
    city: "Đà Lạt",
    address: "178 Phan Đình Phùng, Phường 2",
  },
  {
    firstName: "Mai Xuân",
    lastName: "Phát",
    email: "phat.mai@example.com",
    phone: "0901234515",
    city: "Hồ Chí Minh",
    address: "190 Cách Mạng Tháng 8, Quận 10",
  },
  {
    firstName: "Hồ Thị",
    lastName: "Bích",
    email: "bich.ho@example.com",
    phone: "0901234516",
    city: "Biên Hòa",
    address: "202 Phạm Văn Thuận, Tam Hiệp",
  },
  {
    firstName: "Lâm Chí",
    lastName: "Dũng",
    email: "dung.lam@example.com",
    phone: "0901234517",
    city: "Hà Nội",
    address: "214 Cầu Giấy, Dịch Vọng",
  },
  {
    firstName: "Phan Kim",
    lastName: "Ngân",
    email: "ngan.phan@example.com",
    phone: "0901234518",
    city: "Quy Nhơn",
    address: "226 An Dương Vương, Nguyễn Văn Cừ",
  },
  {
    firstName: "Cao Văn",
    lastName: "Trọng",
    email: "trong.cao@example.com",
    phone: "0901234519",
    city: "Hồ Chí Minh",
    address: "238 Hoàng Văn Thụ, Tân Bình",
  },
  {
    firstName: "Đinh Thị",
    lastName: "Phượng",
    email: "phuong.dinh@example.com",
    phone: "0901234520",
    city: "Bắc Ninh",
    address: "250 Trần Hưng Đạo, Tiền An",
  },
];

/**
 * Idempotently seeds the full demo parity dataset:
 * - 3 active warehouses
 * - 10 collections
 * - 50 products with options & variants + inventory levels in 3 warehouses
 * - 20 customers with default addresses
 * - 100 realistic orders with items and diverse statuses
 */
export const seedParityCatalog = async (
  database: NodePgDatabase<typeof schema>,
  _options: SeedParityOptions,
): Promise<SeedParityResult> => {
  console.log("[seed-parity] Starting full parity demo catalog seed...");

  // 1. Warehouses (3 locations)
  const seededLocationIds: string[] = [];
  for (const wh of DEMO_WAREHOUSES) {
    let loc = await database.query.locations.findFirst({
      where: eq(locations.name, wh.name),
    });
    if (!loc) {
      const [newLoc] = await database
        .insert(locations)
        .values({
          name: wh.name,
          addressLine1: wh.addressLine1,
          city: wh.city,
          country: wh.country,
          isActive: wh.isActive,
          isFulfillmentOrigin: wh.isFulfillmentOrigin,
        })
        .returning();
      loc = newLoc;
      console.log(`[seed-parity] Created warehouse: "${loc.name}" (${loc.id})`);
    }
    seededLocationIds.push(loc.id);
  }

  // 2. Collections (10 collections)
  const collectionIdBySlug = new Map<string, string>();
  for (const col of DEMO_COLLECTIONS) {
    let collection = await database.query.collections.findFirst({
      where: eq(collections.slug, col.slug),
    });
    if (!collection) {
      const [newCol] = await database
        .insert(collections)
        .values({
          title: col.title,
          slug: col.slug,
          description: col.description,
          type: "manual",
          isPublished: true,
        })
        .returning();
      collection = newCol;
      console.log(`[seed-parity] Created collection: "${collection.title}"`);
    }
    collectionIdBySlug.set(col.slug, collection.id);
  }

  // 3. Products (50 products)
  const demoProducts = buildDemoProductsList();
  const seededVariantRecords: Array<{
    variantId: string;
    productTitle: string;
    variantTitle: string;
    sku: string;
    price: string;
  }> = [];

  let productsCount = 0;
  for (const p of demoProducts) {
    let product = await database.query.products.findFirst({
      where: eq(products.slug, p.slug),
    });

    if (!product) {
      const [newProd] = await database
        .insert(products)
        .values({
          title: p.title,
          slug: p.slug,
          description: p.description,
          vendor: p.vendor,
          productType: p.productType,
          tags: p.tags,
          status: p.status,
        })
        .returning();
      product = newProd;

      // Create Size option
      const [sizeOption] = await database
        .insert(productOptions)
        .values({
          productId: product.id,
          name: "Kích cỡ",
          position: 0,
        })
        .returning();

      const optionValues = [];
      for (let pos = 0; pos < VARIANT_SIZES.length; pos++) {
        const [val] = await database
          .insert(productOptionValues)
          .values({
            optionId: sizeOption.id,
            value: VARIANT_SIZES[pos],
            position: pos,
          })
          .returning();
        optionValues.push(val);
      }

      // Create variants
      for (let i = 0; i < VARIANT_SIZES.length; i++) {
        const size = VARIANT_SIZES[i];
        const sku = `DEMO-${p.slug.replace("ao-dai-demo-", "")}-${size}`;
        const price = (p.basePrice + i * 20000).toFixed(2);
        const compareAtPrice = (p.basePrice * 1.25).toFixed(2);
        const costPrice = (p.basePrice * 0.5).toFixed(2);

        const [variant] = await database
          .insert(productVariants)
          .values({
            productId: product.id,
            title: `Kích cỡ ${size}`,
            sku,
            barcode: `893000${Math.floor(100000 + Math.random() * 900000)}`,
            price,
            compareAtPrice,
            costPrice,
            weight: "0.50",
          })
          .returning();

        // Option values link
        await database.insert(productVariantOptionValues).values({
          variantId: variant.id,
          optionValueId: optionValues[i].id,
        });

        // Inventory levels across all 3 warehouses
        for (const locId of seededLocationIds) {
          const qty = p.status === "active" ? 25 + i * 5 : 0;
          await database.insert(inventoryLevels).values({
            variantId: variant.id,
            locationId: locId,
            quantity: qty,
          });
        }

        seededVariantRecords.push({
          variantId: variant.id,
          productTitle: product.title,
          variantTitle: `Kích cỡ ${size}`,
          sku: variant.sku,
          price: variant.price,
        });
      }

      // Link to collection
      const targetColId = collectionIdBySlug.get(p.collectionSlug);
      if (targetColId) {
        await database.insert(collectionProducts).values({
          collectionId: targetColId,
          productId: product.id,
          position: 0,
        });
      }
    } else {
      // Collect existing variants for order generation
      const existingVariants = await database.query.productVariants.findMany({
        where: eq(productVariants.productId, product.id),
      });
      for (const ev of existingVariants) {
        seededVariantRecords.push({
          variantId: ev.id,
          productTitle: product.title,
          variantTitle: ev.title,
          sku: ev.sku,
          price: ev.price,
        });
      }
    }
    productsCount++;
  }

  // 4. Customers (20 customers)
  const seededCustomerRecords: Array<{
    id: string;
    name: string;
    email: string;
    phone: string;
    address: string;
  }> = [];

  for (const c of DEMO_CUSTOMERS) {
    let customer = await database.query.customers.findFirst({
      where: eq(customers.email, c.email),
    });

    if (!customer) {
      const [newCust] = await database
        .insert(customers)
        .values({
          firstName: c.firstName,
          lastName: c.lastName,
          email: c.email,
          phone: c.phone,
          tags: ["khách hàng thân thiết", "demo"],
        })
        .returning();
      customer = newCust;

      await database.insert(customerAddresses).values({
        customerId: customer.id,
        isDefault: true,
        addressLine1: c.address,
        city: c.city,
        province: c.city,
        country: "VN",
        phone: c.phone,
      });
    }

    seededCustomerRecords.push({
      id: customer.id,
      name: `${customer.firstName} ${customer.lastName}`.trim(),
      email: customer.email ?? c.email,
      phone: customer.phone ?? "",
      address: c.address,
    });
  }

  // 5. Orders (100 orders: ORD-1001 to ORD-1100)
  const orderStatuses: Array<"open" | "archived" | "cancelled"> = [
    "open",
    "open",
    "open",
    "open",
    "archived",
    "cancelled",
  ];
  const financialStatuses: Array<
    "paid" | "pending" | "refunded" | "partially_refunded"
  > = ["paid", "paid", "paid", "pending", "refunded"];
  const fulfillmentStatuses: Array<
    "fulfilled" | "unfulfilled" | "partially_fulfilled"
  > = ["fulfilled", "fulfilled", "unfulfilled", "partially_fulfilled"];
  const paymentMethods: Array<"cod" | "bank_transfer" | "vnpay"> = [
    "cod",
    "bank_transfer",
    "vnpay",
  ];

  let ordersCount = 0;
  for (let i = 1; i <= 100; i++) {
    const orderNum = `ORD-${1000 + i}`;
    const existingOrder = await database.query.orders.findFirst({
      where: eq(orders.orderNumber, orderNum),
    });

    if (!existingOrder) {
      const cust =
        seededCustomerRecords[(i - 1) % seededCustomerRecords.length];
      const status = orderStatuses[(i - 1) % orderStatuses.length];
      const financialStatus =
        status === "archived"
          ? "paid"
          : financialStatuses[(i - 1) % financialStatuses.length];
      const fulfillmentStatus =
        status === "archived"
          ? "fulfilled"
          : fulfillmentStatuses[(i - 1) % fulfillmentStatuses.length];
      const paymentMethod = paymentMethods[(i - 1) % paymentMethods.length];

      // Pick 1-3 random variants
      const itemsCount = (i % 3) + 1;
      const chosenVariants = [];
      let subtotal = 0;

      for (let j = 0; j < itemsCount; j++) {
        const v =
          seededVariantRecords[(i * 3 + j) % seededVariantRecords.length];
        const qty = (j % 2) + 1;
        const lineTotal = Number(v.price) * qty;
        subtotal += lineTotal;
        chosenVariants.push({ ...v, quantity: qty });
      }

      const shippingFee = subtotal > 1500000 ? 0 : 35000;
      const discountAmount = i % 5 === 0 ? 50000 : 0;
      const totalPrice = Math.max(0, subtotal + shippingFee - discountAmount);

      // Distribute creation date across past 90 days
      const daysAgo = 90 - Math.floor((i / 100) * 89);
      const orderDate = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);

      const [newOrder] = await database
        .insert(orders)
        .values({
          orderNumber: orderNum,
          customerId: cust.id,
          status,
          financialStatus,
          fulfillmentStatus,
          currency: "VND",
          subtotalPrice: subtotal.toFixed(2),
          totalShipping: shippingFee.toFixed(2),
          totalTax: "0.00",
          totalDiscounts: discountAmount.toFixed(2),
          totalPrice: totalPrice.toFixed(2),
          paymentMethod,
          shippingAddress: cust.address,
          customerName: cust.name,
          customerEmail: cust.email,
          customerPhone: cust.phone,
          createdAt: orderDate,
        })
        .returning();

      for (const it of chosenVariants) {
        await database.insert(orderItems).values({
          orderId: newOrder.id,
          variantId: it.variantId,
          productTitle: it.productTitle,
          variantTitle: it.variantTitle,
          sku: it.sku,
          quantity: it.quantity,
          fulfilledQuantity:
            fulfillmentStatus === "fulfilled" ? it.quantity : 0,
          unitPrice: it.price,
          totalDiscount: "0.00",
          createdAt: orderDate,
        });
      }
    }
    ordersCount++;
  }

  console.log(
    `[seed-parity] Seed completed successfully: ${seededLocationIds.length} warehouses, ${collectionIdBySlug.size} collections, ${productsCount} products, ${seededVariantRecords.length} variants, ${seededCustomerRecords.length} customers, ${ordersCount} orders.`,
  );

  return {
    locationsCount: seededLocationIds.length,
    collectionsCount: collectionIdBySlug.size,
    productsCount,
    variantsCount: seededVariantRecords.length,
    customersCount: seededCustomerRecords.length,
    ordersCount,
  };
};
