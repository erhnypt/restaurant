export const PLAN_FEATURES = ['inventory', 'staff', 'reports_advanced'] as const;
export type PlanFeature = (typeof PLAN_FEATURES)[number];
