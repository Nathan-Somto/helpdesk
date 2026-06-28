"use client";

import { useOrganization } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import {
  checkFeatureAccess,
  type Feature,
  type Plan,
  type Role,
} from "@/lib/gates";

export function useGate(feature: Feature) {
  const { organization, membership } = useOrganization();

  const workspace = useQuery(
    api.workspaces.getWorkspace,
    organization?.id ? { clerkOrgId: organization.id } : "skip"
  );

  if (!organization || !membership || workspace === undefined) {
    return { allowed: false, reason: "Loading...", loading: true };
  }

  const plan = (workspace?.plan ?? "free") as Plan;
  const role =
    membership.role === "org:admin" ? "admin" : ("member" as Role);

  const result = checkFeatureAccess(feature, plan, role);
  return { ...result, loading: false };
}
