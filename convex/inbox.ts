import { mutation, query } from "./_generated/server";
import { QueryCtx, MutationCtx } from "./_generated/server";
import { Id } from "./_generated/dataModel";
import { v } from "convex/values";

// ─── Auth helpers ─────────────────────────────────────────────────────────────

async function checkOrgMember(
  db: QueryCtx["db"],
  clerkOrgId: string,
  clerkUserId: string,
): Promise<void> {
  const member = await db
    .query("workspaceMembers")
    .withIndex("by_clerkOrgId_and_clerkUserId", (q) =>
      q.eq("clerkOrgId", clerkOrgId).eq("clerkUserId", clerkUserId),
    )
    .unique();
  if (!member) throw new Error("Not authorized");
}

async function requireConversationAccess(
  ctx: QueryCtx | MutationCtx,
  conversationId: Id<"conversations">,
  clerkUserId: string,
) {
  const conv = await ctx.db.get(conversationId);
  if (!conv) throw new Error("Conversation not found");
  await checkOrgMember(ctx.db, conv.clerkOrgId, clerkUserId);
  return conv;
}

// ─── Queries ─────────────────────────────────────────────────────────────────

export const listConversations = query({
  args: {
    clerkOrgId: v.string(),
    filter: v.union(
      v.literal("all"),
      v.literal("unread"),
      v.literal("unassigned"),
      v.literal("mine"),
      v.literal("closed"),
    ),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return [];

    const clerkUserId = identity.subject;
    await checkOrgMember(ctx.db, args.clerkOrgId, clerkUserId);

    if (args.filter === "all") {
      return await ctx.db
        .query("conversations")
        .withIndex("by_clerkOrgId_and_status_and_lastMessageAt", (q) =>
          q.eq("clerkOrgId", args.clerkOrgId).eq("status", "open"),
        )
        .order("desc")
        .take(50);
    }

    if (args.filter === "closed") {
      return await ctx.db
        .query("conversations")
        .withIndex("by_clerkOrgId_and_status_and_lastMessageAt", (q) =>
          q.eq("clerkOrgId", args.clerkOrgId).eq("status", "closed"),
        )
        .order("desc")
        .take(50);
    }

    if (args.filter === "unassigned") {
      const unassigned = await ctx.db
        .query("conversations")
        .withIndex("by_clerkOrgId_and_assignedTo", (q) =>
          q.eq("clerkOrgId", args.clerkOrgId).eq("assignedTo", null),
        )
        .take(50);
      return unassigned
        .filter((c) => c.status === "open")
        .sort((a, b) => b.lastMessageAt - a.lastMessageAt);
    }

    if (args.filter === "mine") {
      const mine = await ctx.db
        .query("conversations")
        .withIndex("by_clerkOrgId_and_assignedTo", (q) =>
          q.eq("clerkOrgId", args.clerkOrgId).eq("assignedTo", clerkUserId),
        )
        .take(50);
      return mine
        .filter((c) => c.status === "open")
        .sort((a, b) => b.lastMessageAt - a.lastMessageAt);
    }

    // unread: fetch all open, then filter against user's view records
    // Phase 2: capped at 200 view records and 100 conversations; denormalize for scale
    const views = await ctx.db
      .query("conversationViews")
      .withIndex("by_clerkUserId", (q) => q.eq("clerkUserId", clerkUserId))
      .take(200);
    const viewMap = new Map(views.map((v) => [v.conversationId as string, v.lastViewedAt]));

    const conversations = await ctx.db
      .query("conversations")
      .withIndex("by_clerkOrgId_and_status_and_lastMessageAt", (q) =>
        q.eq("clerkOrgId", args.clerkOrgId).eq("status", "open"),
      )
      .order("desc")
      .take(100);

    return conversations.filter((c) => {
      const lastViewed = viewMap.get(c._id);
      return !lastViewed || c.lastMessageAt > lastViewed;
    });
  },
});

export const getConversation = query({
  args: { conversationId: v.id("conversations") },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;
    return await requireConversationAccess(ctx, args.conversationId, identity.subject);
  },
});

export const listMessages = query({
  args: { conversationId: v.id("conversations") },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return [];
    await requireConversationAccess(ctx, args.conversationId, identity.subject);
    return await ctx.db
      .query("messages")
      .withIndex("by_conversationId_and_createdAt", (q) =>
        q.eq("conversationId", args.conversationId),
      )
      .order("asc")
      .take(100);
  },
});

export const getUnreadCount = query({
  args: { clerkOrgId: v.string() },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return 0;

    const clerkUserId = identity.subject;
    await checkOrgMember(ctx.db, args.clerkOrgId, clerkUserId);

    // Phase 2: capped at 200 view records and 100 conversations; denormalize for scale
    const views = await ctx.db
      .query("conversationViews")
      .withIndex("by_clerkUserId", (q) => q.eq("clerkUserId", clerkUserId))
      .take(200);
    const viewMap = new Map(views.map((v) => [v.conversationId as string, v.lastViewedAt]));

    const conversations = await ctx.db
      .query("conversations")
      .withIndex("by_clerkOrgId_and_status_and_lastMessageAt", (q) =>
        q.eq("clerkOrgId", args.clerkOrgId).eq("status", "open"),
      )
      .take(100);

    let count = 0;
    for (const c of conversations) {
      const lastViewed = viewMap.get(c._id);
      if (!lastViewed || c.lastMessageAt > lastViewed) count++;
    }
    return count;
  },
});

// ─── Mutations ────────────────────────────────────────────────────────────────

export const sendMessage = mutation({
  args: {
    conversationId: v.id("conversations"),
    body: v.string(),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Unauthenticated");

    const conversation = await requireConversationAccess(ctx, args.conversationId, identity.subject);
    if (conversation.status === "closed")
      throw new Error("Cannot message a closed conversation");

    const trimmed = args.body.trim();
    if (!trimmed) throw new Error("Message body cannot be empty");
    if (trimmed.length > 1000) throw new Error("Message body exceeds 1000 characters");

    const now = Date.now();
    await ctx.db.insert("messages", {
      conversationId: args.conversationId,
      clerkOrgId: conversation.clerkOrgId,
      senderRole: "agent",
      senderClerkId: identity.subject,
      senderName: identity.name ?? identity.email ?? "Agent",
      body: trimmed,
      createdAt: now,
    });

    await ctx.db.patch(args.conversationId, { lastMessageAt: now });
  },
});

export const assignConversation = mutation({
  args: {
    conversationId: v.id("conversations"),
    assignTo: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Unauthenticated");
    await requireConversationAccess(ctx, args.conversationId, identity.subject);
    await ctx.db.patch(args.conversationId, { assignedTo: args.assignTo });
  },
});

export const setConversationStatus = mutation({
  args: {
    conversationId: v.id("conversations"),
    status: v.union(v.literal("open"), v.literal("closed")),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Unauthenticated");
    await requireConversationAccess(ctx, args.conversationId, identity.subject);
    await ctx.db.patch(args.conversationId, { status: args.status });
  },
});

export const markConversationViewed = mutation({
  args: { conversationId: v.id("conversations") },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Unauthenticated");

    const clerkUserId = identity.subject;
    await requireConversationAccess(ctx, args.conversationId, clerkUserId);

    const existing = await ctx.db
      .query("conversationViews")
      .withIndex("by_conversationId_and_clerkUserId", (q) =>
        q
          .eq("conversationId", args.conversationId)
          .eq("clerkUserId", clerkUserId),
      )
      .unique();

    const now = Date.now();
    if (existing) {
      await ctx.db.patch(existing._id, { lastViewedAt: now });
    } else {
      await ctx.db.insert("conversationViews", {
        conversationId: args.conversationId,
        clerkUserId,
        lastViewedAt: now,
      });
    }
  },
});

const FAKE_CONTACTS = [
  { name: "Alice Chen", email: "alice@example.com" },
  { name: "Bob Martinez", email: "bob@acme.io" },
  { name: "Carol Smith", email: "carol@startup.co" },
  { name: "David Kim", email: "david@corp.dev" },
  { name: "Eva Johnson", email: "eva@widgets.net" },
  { name: "Frank Lee", email: "frank@demo.org" },
  { name: "Grace Patel", email: "grace@test.io" },
  { name: "Henry Brown", email: "henry@example.net" },
];

const OPENING_MESSAGES = [
  "Hi, I need help with my account.",
  "Hello! I'm having trouble logging in.",
  "Can someone assist me with my recent order?",
  "I can't find the export button anywhere.",
  "My payment failed — what should I do?",
  "How do I upgrade my plan?",
  "I got an error message and I'm not sure what it means.",
  "Is there a way to bulk import data?",
];

export const seedConversation = mutation({
  args: { clerkOrgId: v.string() },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Unauthenticated");

    await checkOrgMember(ctx.db, args.clerkOrgId, identity.subject);

    const workspace = await ctx.db
      .query("workspaces")
      .withIndex("by_clerkOrgId", (q) => q.eq("clerkOrgId", args.clerkOrgId))
      .unique();
    if (!workspace) throw new Error("Workspace not found");

    const contact =
      FAKE_CONTACTS[Math.floor(Math.random() * FAKE_CONTACTS.length)];
    const body =
      OPENING_MESSAGES[Math.floor(Math.random() * OPENING_MESSAGES.length)];
    const now = Date.now();

    const conversationId = await ctx.db.insert("conversations", {
      clerkOrgId: args.clerkOrgId,
      workspaceId: workspace._id,
      status: "open",
      assignedTo: null,
      contactName: contact.name,
      contactEmail: contact.email,
      source: "internal",
      lastMessageAt: now,
      createdAt: now,
    });

    await ctx.db.insert("messages", {
      conversationId,
      clerkOrgId: args.clerkOrgId,
      senderRole: "customer",
      senderClerkId: null,
      senderName: contact.name,
      body,
      createdAt: now,
    });

    return conversationId;
  },
});
