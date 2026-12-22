import { z } from 'zod';
import { dayRangeQuery, listOf, withDayRange, zDay, zId, zMoney } from './common';
import { channelSchema } from './enums';

/** from/to iş günü (dahil). */
export const reportQuery = dayRangeQuery;

const totals = { total: zMoney, checks: z.int(), covers: z.int() };

export const salesReportResponse = z.object({
  from: zDay,
  to: zDay,
  ...totals,
  avgPerCover: zMoney,
  days: z.array(z.object({ date: zDay, ...totals })),
  previous: z.object(totals),
  bestDay: z.object({ date: zDay, total: zMoney }).nullable(),
});
export const channelsReportResponse = listOf(z.object({ channel: channelSchema, total: zMoney, checks: z.int() }));
export const heatmapReportResponse = z.object({
  /** weekday: 0 = Pazartesi; hour: yerel saat (closed_at). */
  cells: z.array(z.object({ weekday: z.int().min(0).max(6), hour: z.int().min(0).max(23), total: zMoney, checks: z.int() })),
});
const primeFields = {
  /** KDV hariç ciro. */
  netRevenue: z.int(),
  foodCost: z.int(),
  laborCost: z.int(),
};
export const primeCostReportResponse = z.object({
  ...primeFields,
  primeCost: z.int(),
  foodCostBp: z.int(),
  laborCostBp: z.int(),
  primeCostBp: z.int(),
  days: z.array(z.object({ date: zDay, ...primeFields })),
});
export const productsReportResponse = listOf(
  z.object({ productId: zId, name: z.string(), qty: z.int(), revenue: zMoney, foodCost: zMoney, margin: z.int() }),
).extend({ discount: zMoney });

export const customersReportResponse = z.object({
  data: z.array(
    z.object({
      guestId: zId,
      name: z.string(),
      phone: z.string().nullable(),
      visits: z.int(),
      total: zMoney,
      lastDate: zDay,
      points: z.int(),
      topProducts: z.array(z.object({ name: z.string(), qty: z.int() })),
    }),
  ),
  /** Müşteriye bağlı ve bağlı olmayan kapanmış adisyon cirosu. */
  linkedTotal: zMoney,
  unlinkedTotal: zMoney,
});

export const exportQuery = withDayRange(z.object({ from: zDay.optional(), to: zDay.optional() }));
/** text/csv; UTF-8 BOM, ';' ayraç. */
export const csvResponse = z.string();

export type SalesReport = z.infer<typeof salesReportResponse>;
export type CustomersReport = z.infer<typeof customersReportResponse>;
export type PrimeCostReport = z.infer<typeof primeCostReportResponse>;
