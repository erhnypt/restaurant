import { z } from 'zod';
import { listOf, zDay, zId, zMoney, zName, zNote, zQty, zRateBp } from './common';
import { stationSchema, unitSchema } from './enums';

export const categorySchema = z
  .object({ id: zId, name: z.string(), sort: z.int(), productCount: z.int() })
  .meta({ id: 'MenuCategory' });
export const categoryCreateBody = z.object({ name: zName, sort: z.int().min(0).max(1000).default(0) });
export const categoryUpdateBody = z.object({ name: zName, sort: z.int().min(0).max(1000) }).partial();
export const categoryListResponse = listOf(categorySchema);

const zTags = z.array(z.string().trim().min(1).max(40)).max(10);

const productFields = {
  id: zId,
  categoryId: zId,
  name: z.string(),
  description: z.string().nullable(),
  /** KDV dahil. */
  price: zMoney,
  vatRateBp: zRateBp,
  station: stationSchema,
  prepMin: z.int(),
  tags: z.array(z.string()),
  soldOut: z.boolean(),
  soldOutOn: zDay.nullable(),
  isActive: z.boolean(),
  sold30d: z.int(),
  /** Yalnızca menu.write izni olana döner. */
  foodCost: zMoney.optional(),
  /** (net fiyat - gıda maliyeti) / net fiyat, baz puan. Yalnızca menu.write. */
  marginBp: z.int().optional(),
};
export const productSchema = z.object(productFields).meta({ id: 'Product' });

export const recipeLineSchema = z
  .object({ ingredientId: zId, name: z.string(), unit: unitSchema, qty: z.number(), unitCost: zMoney.optional() })
  .meta({ id: 'RecipeLine' });
export const productDetailSchema = z
  .object({ ...productFields, recipe: z.array(recipeLineSchema) })
  .meta({ id: 'ProductDetail' });

export const productListQuery = z.object({ categoryId: zId.optional(), includeInactive: z.stringbool().optional() });
export const productListResponse = listOf(productSchema);

const productInput = {
  categoryId: zId,
  name: zName,
  description: zNote.nullable(),
  price: zMoney,
  vatRateBp: zRateBp,
  station: stationSchema,
  prepMin: z.int().min(0).max(600),
  tags: zTags,
};
export const productCreateBody = z.object({
  ...productInput,
  description: productInput.description.optional(),
  vatRateBp: zRateBp.optional(),
  prepMin: productInput.prepMin.default(10),
  tags: zTags.default([]),
});
export const productUpdateBody = z.object({ ...productInput, isActive: z.boolean() }).partial();
export const recipeUpdateBody = z.object({
  items: z.array(z.object({ ingredientId: zId, qty: zQty })).max(50),
});
export const soldOutBody = z.object({ soldOut: z.boolean() });

export const menuEngineeringQuery = z.object({ days: z.coerce.number().int().min(1).max(365).default(30) });
export const menuEngineeringResponse = listOf(
  z.object({
    productId: zId,
    categoryId: zId,
    name: z.string(),
    price: zMoney,
    foodCost: zMoney,
    margin: z.int(),
    qtySold: z.int(),
    revenue: zMoney,
    class: z.enum(['star', 'plowhorse', 'puzzle', 'dog']),
  }),
);

export type MenuCategory = z.infer<typeof categorySchema>;
export type Product = z.infer<typeof productSchema>;
export type ProductDetail = z.infer<typeof productDetailSchema>;
export type ProductCreateBody = z.input<typeof productCreateBody>;
