import { z } from "zod";

export const bundleItemSchema = z.object({
  component_product_id: z.string().uuid("Select a product"),
  component_variant_id: z.string().uuid().nullable().optional(),
  quantity_needed: z
    .number({ message: "Quantity is required" })
    .int("Quantity must be a whole number")
    .min(1, "Quantity must be at least 1"),
  // Rows sharing the same option_group_id are alternatives for one slot —
  // the customer picks exactly one. Null means fixed/required, as before.
  option_group_id: z.string().nullable().optional(),
  option_group_label: z.string().nullable().optional(),
});

export const bundleSchema = z.object({
  id: z.string().uuid().optional(),
  store_id: z.string().uuid(),
  /** Every category the bundle sits in; the first is its main category. */
  category_ids: z.array(z.string().uuid()).min(1, "Choose at least one category"),
  name: z.string().min(1, "Bundle name is required"),
  slug: z.string().min(1, "Slug is required"),
  description: z.string().min(1, "Description is required"),
  short_description: z.string().optional(),

  base_price: z.number().positive("Price is required"),
  discounted_price: z.number().optional().nullable(),
  discount_amount: z.number().optional().nullable(),
  sku: z.string().min(1, "SKU is required"),

  status: z.enum(["draft", "active", "inactive", "archived"]),
  featured: z.boolean(),
  /** Waives the delivery fee for any order containing this bundle. */
  free_delivery: z.boolean().optional(),
  /** When the offer ends (ISO); a database job then sets the bundle inactive. Null = no end date. */
  available_until: z.string().nullable().optional(),

  images: z
    .array(
      z.object({
        imageUrl: z.string().url("Invalid image URL"),
        altText: z.string().optional(),
        isPrimary: z.boolean().optional(),
      })
    )
    .max(5, "Maximum 5 images are allowed")
    .optional(),

  bundle_items: z
    .array(bundleItemSchema)
    .min(1, "Add at least one product to the bundle"),
}).superRefine((bundle, ctx) => {
  // An active bundle whose end date is already past would be switched off again within a minute.
  if (bundle.status === "active" && bundle.available_until && new Date(bundle.available_until).getTime() <= Date.now()) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["available_until"], message: "This end date has already passed. Pick a later date or clear it." });
  }
  const groups = new Map<string, typeof bundle.bundle_items>();
  bundle.bundle_items.forEach((item) => {
    if (!item.option_group_id) return;
    const group = groups.get(item.option_group_id) ?? [];
    group.push(item);
    groups.set(item.option_group_id, group);
  });

  groups.forEach((group) => {
    if (group.length < 2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["bundle_items"],
        message: "A choice group needs at least 2 alternatives",
      });
      return;
    }
    const [first, ...rest] = group;
    if (rest.some((item) => item.quantity_needed !== first.quantity_needed)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["bundle_items"],
        message: "All alternatives in a choice group must share the same quantity",
      });
    }
    if (rest.some((item) => (item.option_group_label || "") !== (first.option_group_label || ""))) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["bundle_items"],
        message: "All alternatives in a choice group must share the same label",
      });
    }
  });
});

export type BundleItemType = z.infer<typeof bundleItemSchema>;
export type BundleType = z.infer<typeof bundleSchema>;
export type CreateBundleType = Omit<BundleType, "id">;
