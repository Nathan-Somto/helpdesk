import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  workspaces: defineTable({
    clerkOrgId: v.string(),
    name: v.string(),
    slug: v.string(),
    plan: v.union(v.literal("free"), v.literal("pro"), v.literal("enterprise")),
    createdAt: v.number(),
  })
    .index("by_clerkOrgId", ["clerkOrgId"])
    .index("by_slug", ["slug"]),

  workspaceMembers: defineTable({
    clerkOrgId: v.string(),
    clerkUserId: v.string(),
    role: v.union(v.literal("admin"), v.literal("member")),
    joinedAt: v.number(),
  })
    .index("by_clerkOrgId", ["clerkOrgId"])
    .index("by_clerkUserId", ["clerkUserId"])
    .index("by_clerkOrgId_and_clerkUserId", ["clerkOrgId", "clerkUserId"]),

  conversations: defineTable({
    clerkOrgId: v.string(),
    workspaceId: v.id("workspaces"),
    status: v.union(v.literal("open"), v.literal("closed")),
    assignedTo: v.union(v.string(), v.null()),
    contactName: v.string(),
    contactEmail: v.string(),
    source: v.union(v.literal("widget"), v.literal("internal")),
    lastMessageAt: v.number(),
    createdAt: v.number(),
  })
    .index("by_clerkOrgId_and_status_and_lastMessageAt", [
      "clerkOrgId",
      "status",
      "lastMessageAt",
    ])
    .index("by_clerkOrgId_and_assignedTo", ["clerkOrgId", "assignedTo"]),

  messages: defineTable({
    conversationId: v.id("conversations"),
    clerkOrgId: v.string(),
    senderRole: v.union(v.literal("agent"), v.literal("customer")),
    senderClerkId: v.union(v.string(), v.null()),
    senderName: v.string(),
    body: v.string(),
    createdAt: v.number(),
  }).index("by_conversationId_and_createdAt", ["conversationId", "createdAt"]),

  conversationViews: defineTable({
    conversationId: v.id("conversations"),
    clerkUserId: v.string(),
    lastViewedAt: v.number(),
  })
    .index("by_conversationId_and_clerkUserId", ["conversationId", "clerkUserId"])
    .index("by_clerkUserId", ["clerkUserId"]),
});
