# Phase 2: Team Inbox — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the `/inbox` stub with a real-time two-pane shared team inbox — filterable conversation list on the left, full message thread with composer on the right — backed by Convex real-time subscriptions.

**Architecture:** Three new Convex tables (`conversations`, `messages`, `conversationViews`) back all inbox data. The inbox page holds URL-based filter + conversation selection state. Convex `useQuery` subscriptions make every view live with no explicit WebSocket setup. The "unread" concept is implemented via a `conversationViews` join table: a conversation is unread when `lastMessageAt > lastViewedAt` (or no view record exists). A seed button on the list lets agents create test conversations before the Phase 4 widget exists.

**Tech Stack:** Next.js 16 App Router, Convex v1.42, Clerk v7, Tailwind v4, shadcn/ui, lucide-react

## Global Constraints

- All colors via CSS variables only — never hardcode hex/rgb values
- Neobrutalism: 2px borders (`border-2 border-border`), hard shadows (`shadow-sm`/`shadow-md`), bold typography
- Tailwind v4: no `tailwind.config.js` — all config in `globals.css` via `@theme inline`
- All Convex mutations derive identity from `ctx.auth.getUserIdentity()` — never trust client-provided user IDs for auth
- Convex queries: always use `withIndex` + `take(n)`, never `filter()` or `.collect()`
- Always include arg validators on every Convex function
- No typing indicators or live presence in Phase 2
- No AI fields in Phase 2

---

## File Map

**New files:**
- `convex/inbox.ts` — all 9 inbox queries and mutations
- `src/app/(dashboard)/inbox/page.tsx` — replaces current stub; two-pane layout shell *(modify existing)*
- `src/components/inbox/conversation-list.tsx` — left pane: filter tabs, list, seed button
- `src/components/inbox/conversation-row.tsx` — single conversation row
- `src/components/inbox/thread-pane.tsx` — right pane: empty state or active thread
- `src/components/inbox/thread-header.tsx` — contact info, status badge, assign dropdown, close/reopen
- `src/components/inbox/message-list.tsx` — scrollable message thread with auto-scroll
- `src/components/inbox/message-bubble.tsx` — single message bubble
- `src/components/inbox/composer.tsx` — textarea + send button with Enter-to-send

**Modified files:**
- `convex/schema.ts` — add `conversations`, `messages`, `conversationViews` tables
- `src/components/sidebar.tsx` — add live unread count badge to Inbox nav item

---

## Task 1: Schema + Convex Backend

**Files:**
- Modify: `convex/schema.ts`
- Create: `convex/inbox.ts`

**Interfaces:**
- Produces: `api.inbox.listConversations`, `api.inbox.getConversation`, `api.inbox.listMessages`, `api.inbox.getUnreadCount`, `api.inbox.sendMessage`, `api.inbox.assignConversation`, `api.inbox.setConversationStatus`, `api.inbox.markConversationViewed`, `api.inbox.seedConversation`

- [ ] **Step 1: Extend `convex/schema.ts` with three new tables**

Replace the existing schema export with this — keep `workspaces` and `workspaceMembers` exactly as they are, add the three new tables below them:

```typescript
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
```

- [ ] **Step 2: Create `convex/inbox.ts` with all queries and mutations**

```typescript
import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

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
      return await ctx.db
        .query("conversations")
        .withIndex("by_clerkOrgId_and_assignedTo", (q) =>
          q.eq("clerkOrgId", args.clerkOrgId).eq("assignedTo", null),
        )
        .take(50);
    }

    if (args.filter === "mine") {
      return await ctx.db
        .query("conversations")
        .withIndex("by_clerkOrgId_and_assignedTo", (q) =>
          q.eq("clerkOrgId", args.clerkOrgId).eq("assignedTo", clerkUserId),
        )
        .take(50);
    }

    // unread: fetch all open, then filter against user's view records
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
    return await ctx.db.get(args.conversationId);
  },
});

export const listMessages = query({
  args: { conversationId: v.id("conversations") },
  handler: async (ctx, args) => {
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

    const conversation = await ctx.db.get(args.conversationId);
    if (!conversation) throw new Error("Conversation not found");
    if (conversation.status === "closed")
      throw new Error("Cannot message a closed conversation");

    const now = Date.now();
    await ctx.db.insert("messages", {
      conversationId: args.conversationId,
      clerkOrgId: conversation.clerkOrgId,
      senderRole: "agent",
      senderClerkId: identity.subject,
      senderName: identity.name ?? identity.email ?? "Agent",
      body: args.body.trim(),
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
    await ctx.db.patch(args.conversationId, { status: args.status });
  },
});

export const markConversationViewed = mutation({
  args: { conversationId: v.id("conversations") },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Unauthenticated");

    const clerkUserId = identity.subject;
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
```

- [ ] **Step 3: Push schema to Convex**

Run in a terminal (keep it open — it watches for changes throughout the rest of implementation):

```bash
npx convex dev
```

Expected: Convex prints schema changes, generates updated `convex/_generated/` types, and reports no errors. You should see the three new tables in the Convex dashboard → Data tab.

- [ ] **Step 4: Verify TypeScript compiles**

```bash
pnpm tsc --noEmit
```

Expected: no errors. If you see "Cannot find name 'conversations'" or similar, confirm `npx convex dev` is running (it generates the dataModel types).

- [ ] **Step 5: Commit**

```bash
git add convex/schema.ts convex/inbox.ts
git commit -m "feat(inbox): add conversations/messages/views schema + backend functions"
```

---

## Task 2: Inbox Page Shell

**Files:**
- Modify: `src/app/(dashboard)/inbox/page.tsx`

**Interfaces:**
- Consumes: `api.inbox.listConversations` (args: `{ clerkOrgId, filter }`), `api.inbox.getConversation` (args: `{ conversationId }`)
- Produces: `<InboxPage>` — renders `<ConversationList>` + `<ThreadPane>` side by side; holds filter and selected conversation ID in URL params

- [ ] **Step 1: Replace the inbox stub page**

Overwrite `src/app/(dashboard)/inbox/page.tsx`:

```tsx
"use client";

import { useOrganization } from "@clerk/nextjs";
import { useSearchParams, useRouter } from "next/navigation";
import { ConversationList } from "@/components/inbox/conversation-list";
import { ThreadPane } from "@/components/inbox/thread-pane";
import { Id } from "../../../../convex/_generated/dataModel";

export type InboxFilter = "all" | "unread" | "unassigned" | "mine" | "closed";

export default function InboxPage() {
  const { organization } = useOrganization();
  const searchParams = useSearchParams();
  const router = useRouter();

  const filter = (searchParams.get("filter") ?? "all") as InboxFilter;
  const conversationId = searchParams.get("c") as Id<"conversations"> | null;

  function setFilter(f: InboxFilter) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("filter", f);
    params.delete("c");
    router.push(`/inbox?${params.toString()}`);
  }

  function setConversationId(id: Id<"conversations"> | null) {
    const params = new URLSearchParams(searchParams.toString());
    if (id) {
      params.set("c", id);
    } else {
      params.delete("c");
    }
    router.push(`/inbox?${params.toString()}`);
  }

  if (!organization) return null;

  return (
    <div className="flex h-full overflow-hidden">
      <ConversationList
        clerkOrgId={organization.id}
        filter={filter}
        activeConversationId={conversationId}
        onFilterChange={setFilter}
        onConversationSelect={setConversationId}
      />
      <ThreadPane conversationId={conversationId} clerkOrgId={organization.id} />
    </div>
  );
}
```

- [ ] **Step 2: Create placeholder component files so the page compiles**

Create `src/components/inbox/conversation-list.tsx` (stub — will be filled in Task 3):

```tsx
export function ConversationList(_props: {
  clerkOrgId: string;
  filter: string;
  activeConversationId: string | null;
  onFilterChange: (f: string) => void;
  onConversationSelect: (id: string) => void;
}) {
  return <div className="w-[300px] shrink-0 border-r-2 border-border" />;
}
```

Create `src/components/inbox/thread-pane.tsx` (stub — will be filled in Task 4):

```tsx
export function ThreadPane(_props: {
  conversationId: string | null;
  clerkOrgId: string;
}) {
  return <div className="flex-1" />;
}
```

- [ ] **Step 3: Verify dev server renders the inbox page without errors**

Run (if not already running):

```bash
pnpm dev
```

Navigate to `http://localhost:3000/inbox`. Expected: blank two-column layout with no console errors. The left column should be 300px wide (invisible border).

- [ ] **Step 4: Commit**

```bash
git add src/app/"(dashboard)"/inbox/page.tsx src/components/inbox/
git commit -m "feat(inbox): add inbox page shell with URL-based filter + conversation state"
```

---

## Task 3: ConversationList (Left Pane)

**Files:**
- Create: `src/components/inbox/conversation-list.tsx` (replace stub)
- Create: `src/components/inbox/conversation-row.tsx`

**Interfaces:**
- Consumes: `api.inbox.listConversations({ clerkOrgId, filter })` → `Doc<"conversations">[]`; `api.inbox.seedConversation({ clerkOrgId })` → `Id<"conversations">`
- Produces: `<ConversationList>` renders a scrollable list of `<ConversationRow>` items with filter tabs and a seed button

- [ ] **Step 1: Create `src/components/inbox/conversation-row.tsx`**

```tsx
import { Doc } from "../../../../convex/_generated/dataModel";
import { cn } from "@/lib/utils";

function timeAgo(timestamp: number): string {
  const diff = Date.now() - timestamp;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

interface ConversationRowProps {
  conversation: Doc<"conversations">;
  active: boolean;
  onClick: () => void;
}

export function ConversationRow({
  conversation,
  active,
  onClick,
}: ConversationRowProps) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "w-full text-left p-3 border-b-2 border-border transition-colors border-l-4",
        active
          ? "bg-primary/10 border-l-primary"
          : "border-l-transparent hover:bg-muted",
      )}
    >
      <div className="flex items-start justify-between gap-2 mb-0.5">
        <span className="font-bold text-sm truncate leading-tight">
          {conversation.contactName}
        </span>
        <span className="text-xs text-muted-foreground shrink-0 leading-tight">
          {timeAgo(conversation.lastMessageAt)}
        </span>
      </div>
      <p className="text-xs text-muted-foreground truncate">
        {conversation.contactEmail}
      </p>
      {conversation.assignedTo && (
        <span className="mt-1 inline-block text-xs bg-muted border border-border px-1.5 py-0.5 font-medium rounded-sm">
          Assigned
        </span>
      )}
    </button>
  );
}
```

- [ ] **Step 2: Replace `src/components/inbox/conversation-list.tsx` stub with the real implementation**

```tsx
"use client";

import { useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { Id } from "../../../../convex/_generated/dataModel";
import { ConversationRow } from "./conversation-row";
import { Plus, Loader2, MessageSquare } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { type InboxFilter } from "@/app/(dashboard)/inbox/page";

const FILTERS: { label: string; value: InboxFilter }[] = [
  { label: "All", value: "all" },
  { label: "Unread", value: "unread" },
  { label: "Unassigned", value: "unassigned" },
  { label: "Mine", value: "mine" },
  { label: "Closed", value: "closed" },
];

interface ConversationListProps {
  clerkOrgId: string;
  filter: InboxFilter;
  activeConversationId: Id<"conversations"> | null;
  onFilterChange: (f: InboxFilter) => void;
  onConversationSelect: (id: Id<"conversations">) => void;
}

export function ConversationList({
  clerkOrgId,
  filter,
  activeConversationId,
  onFilterChange,
  onConversationSelect,
}: ConversationListProps) {
  const conversations = useQuery(api.inbox.listConversations, {
    clerkOrgId,
    filter,
  });
  const seed = useMutation(api.inbox.seedConversation);
  const [seeding, setSeeding] = useState(false);

  async function handleSeed() {
    setSeeding(true);
    try {
      const id = await seed({ clerkOrgId });
      onConversationSelect(id);
      toast.success("Test conversation created");
    } catch {
      toast.error("Failed to create conversation");
    } finally {
      setSeeding(false);
    }
  }

  return (
    <div className="w-[300px] shrink-0 border-r-2 border-border flex flex-col h-full">
      {/* Header */}
      <div className="p-3 border-b-2 border-border">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-bold text-sm">Inbox</h2>
          <button
            onClick={handleSeed}
            disabled={seeding}
            className="flex items-center gap-1 text-xs font-medium px-2 py-1 border-2 border-border bg-background hover:bg-muted transition-colors shadow-sm disabled:opacity-50"
          >
            {seeding ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Plus className="w-3 h-3" />
            )}
            New
          </button>
        </div>

        {/* Filter tabs */}
        <div className="flex gap-1 overflow-x-auto">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              onClick={() => onFilterChange(f.value)}
              className={cn(
                "text-xs font-medium px-2 py-1 whitespace-nowrap transition-colors border-b-2 shrink-0",
                filter === f.value
                  ? "border-foreground font-bold text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Conversation list */}
      <div className="flex-1 overflow-y-auto">
        {conversations === undefined ? (
          <div className="flex items-center justify-center h-32">
            <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
          </div>
        ) : conversations.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-32 text-muted-foreground gap-2">
            <MessageSquare className="w-6 h-6 opacity-40" />
            <p className="text-xs font-medium">No conversations</p>
          </div>
        ) : (
          conversations.map((conv) => (
            <ConversationRow
              key={conv._id}
              conversation={conv}
              active={conv._id === activeConversationId}
              onClick={() => onConversationSelect(conv._id)}
            />
          ))
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Verify the left pane renders and seed button works**

Reload `http://localhost:3000/inbox`. Expected:
- Left pane shows filter tabs (All · Unread · Unassigned · Mine · Closed)
- "New" button visible in header
- Clicking "New" creates a conversation that appears in the list instantly
- Clicking a row highlights it (active state: left border turns primary color)

- [ ] **Step 4: Commit**

```bash
git add src/components/inbox/conversation-list.tsx src/components/inbox/conversation-row.tsx
git commit -m "feat(inbox): add conversation list with filter tabs and seed button"
```

---

## Task 4: ThreadPane + MessageList + MessageBubble

**Files:**
- Create: `src/components/inbox/message-bubble.tsx`
- Create: `src/components/inbox/message-list.tsx`
- Create: `src/components/inbox/thread-pane.tsx` (replace stub)

**Interfaces:**
- Consumes: `api.inbox.getConversation({ conversationId })` → `Doc<"conversations"> | null`; `api.inbox.listMessages({ conversationId })` → `Doc<"messages">[]`; `api.inbox.markConversationViewed({ conversationId })` → void
- Produces: `<ThreadPane>` — shows empty state when no conversation selected; shows scrollable message list when a conversation is selected; fires `markConversationViewed` on open and on each new message

- [ ] **Step 1: Create `src/components/inbox/message-bubble.tsx`**

```tsx
import { Doc } from "../../../../convex/_generated/dataModel";
import { cn } from "@/lib/utils";

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

interface MessageBubbleProps {
  message: Doc<"messages">;
}

export function MessageBubble({ message }: MessageBubbleProps) {
  const isAgent = message.senderRole === "agent";

  return (
    <div className={cn("flex flex-col gap-1", isAgent ? "items-end" : "items-start")}>
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <span className="font-medium">{message.senderName}</span>
        <span>{formatTime(message.createdAt)}</span>
      </div>
      <div
        className={cn(
          "max-w-[78%] px-3 py-2 border-2 border-border text-sm leading-relaxed whitespace-pre-wrap break-words",
          isAgent
            ? "bg-primary text-primary-foreground shadow-sm"
            : "bg-muted text-foreground",
        )}
      >
        {message.body}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Create `src/components/inbox/message-list.tsx`**

```tsx
"use client";

import { useEffect, useRef } from "react";
import { Doc } from "../../../../convex/_generated/dataModel";
import { MessageBubble } from "./message-bubble";

interface MessageListProps {
  messages: Doc<"messages">[];
}

export function MessageList({ messages }: MessageListProps) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-4 min-h-0">
      {messages.map((msg) => (
        <MessageBubble key={msg._id} message={msg} />
      ))}
      <div ref={bottomRef} />
    </div>
  );
}
```

- [ ] **Step 3: Replace `src/components/inbox/thread-pane.tsx` stub with the real implementation**

```tsx
"use client";

import { useEffect } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { Id } from "../../../../convex/_generated/dataModel";
import { MessageSquare, Loader2 } from "lucide-react";
import { ThreadHeader } from "./thread-header";
import { MessageList } from "./message-list";
import { Composer } from "./composer";

interface ThreadPaneProps {
  conversationId: Id<"conversations"> | null;
  clerkOrgId: string;
}

export function ThreadPane({ conversationId, clerkOrgId }: ThreadPaneProps) {
  const conversation = useQuery(
    api.inbox.getConversation,
    conversationId ? { conversationId } : "skip",
  );
  const messages = useQuery(
    api.inbox.listMessages,
    conversationId ? { conversationId } : "skip",
  );
  const markViewed = useMutation(api.inbox.markConversationViewed);

  // Mark conversation viewed on open and whenever new messages arrive
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!conversationId) return;
    markViewed({ conversationId }).catch(() => {});
  }, [conversationId, messages?.length]);

  if (!conversationId) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground gap-3">
        <MessageSquare className="w-12 h-12 opacity-25" />
        <p className="font-medium text-sm">Select a conversation to get started</p>
      </div>
    );
  }

  if (conversation === undefined || messages === undefined) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (conversation === null) {
    return (
      <div className="flex-1 flex items-center justify-center text-muted-foreground">
        <p className="text-sm font-medium">Conversation not found</p>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
      <ThreadHeader conversation={conversation} clerkOrgId={clerkOrgId} />
      <MessageList messages={messages} />
      <Composer
        conversationId={conversation._id}
        disabled={conversation.status === "closed"}
      />
    </div>
  );
}
```

- [ ] **Step 4: Create stub files for the components `ThreadPane` imports** (will be filled in Task 5)

Create `src/components/inbox/thread-header.tsx`:

```tsx
import { Doc } from "../../../../convex/_generated/dataModel";

interface ThreadHeaderProps {
  conversation: Doc<"conversations">;
  clerkOrgId: string;
}

export function ThreadHeader({ conversation }: ThreadHeaderProps) {
  return (
    <div className="border-b-2 border-border p-3 flex items-center gap-3">
      <div className="flex-1 min-w-0">
        <h3 className="font-bold text-sm truncate">{conversation.contactName}</h3>
        <p className="text-xs text-muted-foreground truncate">{conversation.contactEmail}</p>
      </div>
    </div>
  );
}
```

Create `src/components/inbox/composer.tsx`:

```tsx
import { Id } from "../../../../convex/_generated/dataModel";

interface ComposerProps {
  conversationId: Id<"conversations">;
  disabled?: boolean;
}

export function Composer({ disabled }: ComposerProps) {
  return (
    <div className="border-t-2 border-border p-3">
      <textarea
        rows={3}
        disabled={disabled}
        placeholder="Type a message..."
        className="w-full resize-none border-2 border-border bg-background px-3 py-2 text-sm focus:outline-none"
      />
    </div>
  );
}
```

- [ ] **Step 5: Verify thread pane renders**

Reload `http://localhost:3000/inbox`, click "New" to seed a conversation, then click the row. Expected:
- Right pane shows the contact name + email in the header
- The customer's opening message appears as a left-aligned bubble
- The message list auto-scrolls to the bottom
- The composer textarea is visible and enabled
- Unread dot / indicator disappears (view is marked via `markConversationViewed`)

- [ ] **Step 6: Commit**

```bash
git add src/components/inbox/thread-pane.tsx src/components/inbox/message-list.tsx src/components/inbox/message-bubble.tsx src/components/inbox/thread-header.tsx src/components/inbox/composer.tsx
git commit -m "feat(inbox): add thread pane with message list, bubbles, and view tracking"
```

---

## Task 5: ThreadHeader + Composer (Real Implementations)

**Files:**
- Modify: `src/components/inbox/thread-header.tsx` (replace stub)
- Modify: `src/components/inbox/composer.tsx` (replace stub)

**Interfaces:**
- Consumes: `api.inbox.sendMessage({ conversationId, body })` → void; `api.inbox.assignConversation({ conversationId, assignTo })` → void; `api.inbox.setConversationStatus({ conversationId, status })` → void
- Consumes: Clerk `useOrganization({ membershipList: {} })` → `{ memberships: { data: OrganizationMembershipResource[] } }` for the assign dropdown

- [ ] **Step 1: Replace `src/components/inbox/composer.tsx` stub with the real implementation**

```tsx
"use client";

import { useState, useRef } from "react";
import { useMutation } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { Id } from "../../../../convex/_generated/dataModel";
import { Send, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface ComposerProps {
  conversationId: Id<"conversations">;
  disabled?: boolean;
}

export function Composer({ conversationId, disabled = false }: ComposerProps) {
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const sendMessage = useMutation(api.inbox.sendMessage);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  async function handleSend() {
    if (!body.trim() || sending || disabled) return;
    setSending(true);
    try {
      await sendMessage({ conversationId, body });
      setBody("");
      textareaRef.current?.focus();
    } catch {
      toast.error("Failed to send message");
    } finally {
      setSending(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  return (
    <div className={cn("border-t-2 border-border p-3 shrink-0", disabled && "opacity-60")}>
      {disabled && (
        <p className="text-xs text-muted-foreground mb-2 font-medium">
          Conversation closed — reopen it to reply.
        </p>
      )}
      <div className="flex gap-2 items-end">
        <textarea
          ref={textareaRef}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={disabled ? "Conversation is closed" : "Reply… (Enter to send, Shift+Enter for newline)"}
          disabled={disabled || sending}
          rows={3}
          className="flex-1 resize-none border-2 border-border bg-background px-3 py-2 text-sm focus:outline-none focus:border-foreground transition-colors disabled:cursor-not-allowed disabled:opacity-50"
        />
        <button
          onClick={handleSend}
          disabled={!body.trim() || sending || disabled}
          className="p-2.5 border-2 border-border bg-primary text-primary-foreground shadow-sm hover:opacity-90 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {sending ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Send className="w-4 h-4" />
          )}
        </button>
      </div>
      <p className="text-right text-xs text-muted-foreground mt-1">
        {body.length}/1000
      </p>
    </div>
  );
}
```

- [ ] **Step 2: Replace `src/components/inbox/thread-header.tsx` stub with the real implementation**

```tsx
"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { Doc } from "../../../../convex/_generated/dataModel";
import { useOrganization } from "@clerk/nextjs";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface ThreadHeaderProps {
  conversation: Doc<"conversations">;
  clerkOrgId: string;
}

export function ThreadHeader({ conversation }: ThreadHeaderProps) {
  const { memberships } = useOrganization({ membershipList: {} });
  const assign = useMutation(api.inbox.assignConversation);
  const setStatus = useMutation(api.inbox.setConversationStatus);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  async function handleAssign(value: string) {
    const assignTo = value === "__none__" ? null : value;
    try {
      await assign({ conversationId: conversation._id, assignTo });
      toast.success(assignTo ? "Assigned" : "Unassigned");
    } catch {
      toast.error("Failed to update assignment");
    }
  }

  async function handleToggleStatus() {
    setUpdatingStatus(true);
    try {
      const next = conversation.status === "open" ? "closed" : "open";
      await setStatus({ conversationId: conversation._id, status: next });
      toast.success(next === "closed" ? "Conversation closed" : "Conversation reopened");
    } catch {
      toast.error("Failed to update status");
    } finally {
      setUpdatingStatus(false);
    }
  }

  const members = memberships?.data ?? [];

  return (
    <div className="border-b-2 border-border p-3 flex items-center gap-3 shrink-0">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <h3 className="font-bold text-sm truncate">{conversation.contactName}</h3>
          <span
            className={cn(
              "text-xs font-bold px-1.5 py-0.5 border-2 shrink-0",
              conversation.status === "open"
                ? "bg-primary/10 border-primary text-primary"
                : "bg-muted border-border text-muted-foreground",
            )}
          >
            {conversation.status === "open" ? "Open" : "Closed"}
          </span>
        </div>
        <p className="text-xs text-muted-foreground truncate">
          {conversation.contactEmail}
        </p>
      </div>

      {/* Assign dropdown */}
      <select
        value={conversation.assignedTo ?? "__none__"}
        onChange={(e) => handleAssign(e.target.value)}
        className="text-xs border-2 border-border bg-background px-2 py-1.5 font-medium focus:outline-none focus:border-foreground transition-colors cursor-pointer"
      >
        <option value="__none__">Unassigned</option>
        {members.map((m) => {
          const userId = m.publicUserData?.userId ?? "";
          const name =
            [m.publicUserData?.firstName, m.publicUserData?.lastName]
              .filter(Boolean)
              .join(" ") ||
            m.publicUserData?.identifier ||
            userId;
          return (
            <option key={userId} value={userId}>
              {name}
            </option>
          );
        })}
      </select>

      {/* Close / Reopen */}
      <button
        onClick={handleToggleStatus}
        disabled={updatingStatus}
        className="text-xs font-bold px-3 py-1.5 border-2 border-border bg-background hover:bg-muted transition-colors shadow-sm disabled:opacity-50 shrink-0"
      >
        {conversation.status === "open" ? "Close" : "Reopen"}
      </button>
    </div>
  );
}
```

- [ ] **Step 3: Verify full thread functionality**

Reload `/inbox`, seed a conversation, click it. Expected:

1. Thread header shows contact name, `Open` badge, `Unassigned` dropdown, `Close` button
2. Type a message and press Enter → message appears instantly as a right-aligned agent bubble
3. The `Close` button closes the conversation → status badge flips to `Closed`; composer shows disabled notice
4. `Reopen` brings it back to `Open`; composer becomes active again
5. In the assign dropdown, select your own name → row in left pane shows "Assigned" chip
6. The `Mine` filter tab now shows that conversation

Open a second browser tab to `/inbox` and click the same conversation. In the first tab, send a message — it should appear in both tabs without refresh.

- [ ] **Step 4: Commit**

```bash
git add src/components/inbox/composer.tsx src/components/inbox/thread-header.tsx
git commit -m "feat(inbox): add composer with enter-to-send and thread header with assign/close"
```

---

## Task 6: Sidebar Unread Badge

**Files:**
- Modify: `src/components/sidebar.tsx`

**Interfaces:**
- Consumes: `api.inbox.getUnreadCount({ clerkOrgId })` → `number`

- [ ] **Step 1: Add imports and unread count subscription to `src/components/sidebar.tsx`**

At the top of the file, after the existing imports, add:

```typescript
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { useOrganization } from "@clerk/nextjs";
```

- [ ] **Step 2: Subscribe to `getUnreadCount` inside the `Sidebar` component**

Inside the `Sidebar` function body, add after the existing `useState`/`useEffect`:

```typescript
const { organization } = useOrganization();
const unreadCount =
  useQuery(
    api.inbox.getUnreadCount,
    organization ? { clerkOrgId: organization.id } : "skip",
  ) ?? 0;
```

- [ ] **Step 3: Pass the badge to the Inbox nav item**

Change the `NAV_ITEMS.map` render to pass a `badge` prop only for the inbox item:

```tsx
{NAV_ITEMS.map((item) => (
  <GatedNavItem
    key={item.href}
    {...item}
    collapsed={collapsed}
    active={pathname.startsWith(item.href)}
    badge={item.feature === "inbox" && unreadCount > 0 ? unreadCount : undefined}
  />
))}
```

- [ ] **Step 4: Add `badge` prop support to `GatedNavItem`**

Update the `GatedNavItem` function signature and inner div to render the badge. Add `badge?: number` to the props interface and update the `inner` element:

```tsx
function GatedNavItem({
  label,
  href,
  icon: Icon,
  feature,
  collapsed,
  active,
  badge,
}: {
  label: string;
  href: string;
  icon: React.ElementType;
  feature: Feature;
  collapsed: boolean;
  active: boolean;
  badge?: number;
}) {
  const { allowed, loading } = useGate(feature);

  const inner = (
    <div
      className={cn(
        "flex items-center gap-3 px-3 py-2 rounded border-2 transition-colors font-medium text-sm",
        collapsed ? "justify-center px-2" : "",
        active && allowed
          ? "bg-primary text-primary-foreground border-primary shadow-sm"
          : allowed
            ? "border-transparent hover:border-border hover:bg-muted text-sidebar-foreground"
            : "border-transparent text-muted-foreground cursor-not-allowed opacity-60",
      )}
    >
      <Icon className="w-4 h-4 shrink-0" />
      {!collapsed && <span className="truncate">{label}</span>}
      {!collapsed && !loading && !allowed && (
        <Lock className="w-3 h-3 ml-auto shrink-0" />
      )}
      {badge !== undefined && (
        <span
          className={cn(
            "ml-auto shrink-0 min-w-[18px] h-[18px] flex items-center justify-center text-[10px] font-bold border border-border px-1",
            active && allowed
              ? "bg-primary-foreground text-primary"
              : "bg-primary text-primary-foreground",
          )}
        >
          {badge > 99 ? "99+" : badge}
        </span>
      )}
    </div>
  );

  // ... rest of GatedNavItem unchanged
```

The rest of the `GatedNavItem` (Tooltip branch, Link/div branch) stays identical.

- [ ] **Step 5: Verify unread badge**

Seed a new conversation (without opening it). Expected: the `Inbox` nav item in the sidebar shows a badge with the unread count. Open the conversation — the badge count decrements (or disappears if it was 1). Send another message in a second tab — the badge increments in the first tab live.

- [ ] **Step 6: TypeScript check and final commit**

```bash
pnpm tsc --noEmit
```

Expected: no errors.

```bash
git add src/components/sidebar.tsx
git commit -m "feat(inbox): add live unread count badge to sidebar inbox nav item"
```

---

## Verification Checklist

Run through these after all tasks are complete:

- [ ] `pnpm dev` + `npx convex dev` both run without errors
- [ ] Click **New** → conversation appears at top of list in real time
- [ ] Open conversation → messages load, unread dot/badge clears
- [ ] Send message as agent → bubble appears instantly (no refresh)
- [ ] Open same conversation in second browser tab — messages sync live across both
- [ ] Assign to a member → row shows "Assigned" chip immediately
- [ ] **Close** conversation → disappears from All/Unread/Mine tabs, appears in Closed tab
- [ ] **Reopen** from Closed tab → returns to All tab
- [ ] Composer textarea is disabled on closed conversations
- [ ] **Mine** filter shows only conversations assigned to the current user
- [ ] **Unread** filter shows only conversations with new messages since last view
- [ ] Unread count badge on sidebar nav updates live as new conversations/messages arrive
- [ ] Badge disappears when count reaches zero
- [ ] `pnpm tsc --noEmit` exits clean
