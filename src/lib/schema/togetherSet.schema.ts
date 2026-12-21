import { z } from "zod";
import { TOGETHER_MAX_PRODUCTS, TOGETHER_MIN_PRODUCTS } from "@/lib/types/togetherSet";

export const togetherSetSchema = z
  .object({
    name: z.string().trim().min(2, "Give the set a name.").max(60, "The name is too long."),
    product_ids: z
      .array(z.string().uuid())
      .transform((ids) => [...new Set(ids)])
      .pipe(
        z
          .array(z.string().uuid())
          .min(TOGETHER_MIN_PRODUCTS, `Pick at least ${TOGETHER_MIN_PRODUCTS} products.`)
          .max(TOGETHER_MAX_PRODUCTS, `Pick at most ${TOGETHER_MAX_PRODUCTS} products.`),
      ),
    discount_type: z.enum(["percentage", "fixed_amount"]),
    discount_value: z.number().positive("The discount must be more than zero."),
    min_items: z.number().int().min(2, "The shopper must take at least 2 items."),
    is_active: z.boolean().default(true),
  })
  .superRefine((data, ctx) => {
    if (data.discount_type === "percentage" && data.discount_value > 90) {
      ctx.addIssue({ code: "custom", message: "A percentage discount can be at most 90.", path: ["discount_value"] });
    }
    if (data.min_items > data.product_ids.length) {
      ctx.addIssue({
        code: "custom",
        message: "The shopper cannot be asked for more items than the set holds.",
        path: ["min_items"],
      });
    }
  });

export type TogetherSetInput = z.input<typeof togetherSetSchema>;
