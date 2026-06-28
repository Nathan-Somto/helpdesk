export type Plan = "free" | "pro" | "enterprise";
export type Role = "admin" | "member";

export type Feature =
  | "inbox"
  | "leads"
  | "knowledge-base"
  | "widget"
  | "team"
  | "billing"
  | "settings";

const PLAN_ORDER: Record<Plan, number> = {
  free: 0,
  pro: 1,
  enterprise: 2,
};

export const FEATURE_PLAN_REQUIREMENTS: Partial<Record<Feature, Plan>> = {
  "knowledge-base": "pro",
  widget: "pro",
  team: "pro",
};

export const FEATURE_ROLE_REQUIREMENTS: Partial<Record<Feature, Role>> = {
  billing: "admin",
  settings: "admin",
  team: "admin",
};

export function planSatisfies(userPlan: Plan, required: Plan): boolean {
  return PLAN_ORDER[userPlan] >= PLAN_ORDER[required];
}

export function checkFeatureAccess(
  feature: Feature,
  plan: Plan,
  role: Role
): { allowed: boolean; reason?: string } {
  const requiredPlan = FEATURE_PLAN_REQUIREMENTS[feature];
  if (requiredPlan && !planSatisfies(plan, requiredPlan)) {
    return {
      allowed: false,
      reason: `Requires ${requiredPlan} plan or higher`,
    };
  }

  const requiredRole = FEATURE_ROLE_REQUIREMENTS[feature];
  if (requiredRole && role !== requiredRole) {
    return {
      allowed: false,
      reason: "Requires admin role",
    };
  }

  return { allowed: true };
}

export const PLAN_LIMITS = {
  free: {
    aiMessages: 100,
    seats: 1,
    kbDocuments: 10,
    crawlPages: 0,
  },
  pro: {
    aiMessages: 2000,
    seats: 10,
    kbDocuments: 500,
    crawlPages: 100,
  },
  enterprise: {
    aiMessages: Infinity,
    seats: Infinity,
    kbDocuments: Infinity,
    crawlPages: Infinity,
  },
} satisfies Record<Plan, Record<string, number>>;
