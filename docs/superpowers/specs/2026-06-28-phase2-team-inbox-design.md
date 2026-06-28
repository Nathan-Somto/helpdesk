# Phase 2: Team Inbox — Design Spec

**Date:** 2026-06-28
**Status:** Approved

---

## Context

Phase 1 established the foundation: Clerk + Convex integration, workspace provisioning, onboarding wizard, collapsible dashboard shell, and the plan/role gate system. The `/inbox` route is currently a placeholder stub.

Phase 2 builds the shared team inbox — the primary workspace for support agents. Conversations originate from the embeddable chat widget (Phase 4). For Phase 2, a seed button creates test conversations so the inbox is fully testable before the widget exists.

**Out of scope for Phase 2:**
- Typing indicators and live presence (polish pass later)
- AI takeover field (added in Phase 3 when AI agent is built)
- Customer-facing widget (Phase 4)
- Mobile responsive layout

---

## Data Model

Three new tables added to `convex/schema.ts`:

### `conversations`
| Field | Type | Notes |
|-------|------|-------|
| `clerkOrgId` | `string` | Indexed — workspace scope |
| `workspaceId` | `Id<"workspaces">` | Indexed — FK to workspaces |
| `status` | `"open" \| "closed"` | Indexed |
| `assignedTo` | `string \| null` | Clerk user ID of assigned agent |
| `contactName` | `string` | Display name of the customer |
| `contactEmail` | `string` | Customer email |
| `source` | `"widget" \| "internal"` | `internal` = seeded; `widget` wired in Phase 4 |
| `lastMessageAt` | `number` | Timestamp; indexed for ordering |
| `createdAt` | `number` | |

Indexes: `by_clerkOrgId`, `by_clerkOrgId_and_status`, `by_clerkOrgId_and_assignedTo`, `by_clerkOrgId_and_lastMessageAt`

### `messages`
| Field | Type | Notes |
|-------|------|-------|
| `conversationId` | `Id<"conversations">` | Indexed |
| `clerkOrgId` | `string` | Indexed |
| `senderRole` | `"agent" \| "customer"` | |
| `senderClerkId` | `string \| null` | Null for customer messages in Phase 2 |
| `senderName` | `string` | Display name captured at send time |
| `body` | `string` | |
| `createdAt` | `number` | Indexed |

Indexes: `by_conversationId`, `by_conversationId_and_createdAt`

### `conversationViews`
Tracks last-seen per agent per conversation. A conversation is **unread** when `conversation.lastMessageAt > view.lastViewedAt` (or no view record exists).

| Field | Type | Notes |
|-------|------|-------|
| `conversationId` | `Id<"conversations">` | Indexed |
| `clerkUserId` | `string` | Indexed |
| `lastViewedAt` | `number` | |

Indexes: `by_conversationId`, `by_clerkUserId`, `by_conversationId_and_clerkUserId`

---

## Backend Functions (`convex/inbox.ts`)

### Queries (public)
- `listConversations({ clerkOrgId, filter, clerkUserId })` — returns conversations for the workspace by filter; `filter` is `"all" | "unread" | "unassigned" | "mine" | "closed"`; unread logic joins with `conversationViews`
- `getConversation({ conversationId })` — single conversation record
- `listMessages({ conversationId, paginationOpts })` — paginated messages ordered by `createdAt` asc
- `getUnreadCount({ clerkOrgId, clerkUserId })` — count of open conversations where `lastMessageAt > lastViewedAt`

### Mutations (public)
- `sendMessage({ conversationId, body })` — inserts message, patches `conversations.lastMessageAt`; derives `senderClerkId` and `senderName` from `ctx.auth.getUserIdentity()`
- `assignConversation({ conversationId, assignTo })` — patches `assignedTo` (`null` = unassign)
- `setConversationStatus({ conversationId, status })` — patches `status`
- `markConversationViewed({ conversationId })` — upserts `conversationViews` with `Date.now()`

### Mutations (public, continued)
- `seedConversation({ clerkOrgId })` — creates a conversation with a random contact name/email + one opening customer message; source = `"internal"`; must be a public mutation (not internal) since the UI button calls it directly from the client

All mutations verify caller identity via `ctx.auth.getUserIdentity()`. No client-provided user IDs are trusted.

---

## UI Architecture

### Route
`/inbox` — replaces the current stub page. Active filter is a URL search param: `/inbox?filter=unread`.

### Layout
```
/inbox
  InboxLayout (two-pane, h-full flex)
  ├── ConversationList (w-[300px] shrink-0, border-r-2)
  │     ├── ListHeader (filter tabs + "New Conversation" button)
  │     └── ConversationRow[] (contact, preview, timestamp, unread dot, assignee)
  └── ThreadPane (flex-1)
        ├── EmptyState (no conversation selected)
        └── ActiveThread
              ├── ThreadHeader (contact info, status badge, assign dropdown, close button)
              ├── MessageList (scrollable, auto-scroll to bottom on new message)
              └── Composer (textarea + Send; disabled when closed)
```

### ConversationList
- Filter tabs: `All` · `Unread` · `Unassigned` · `Mine` · `Closed`
- Each row: contact name + email (truncated), last message preview (1 line), relative time (`2m ago`), unread indicator dot, assignee avatar or "Unassigned" chip
- Active row highlighted with `bg-primary/10 border-l-2 border-primary`
- "New Conversation" button calls `seedConversation` mutation

### ThreadPane
- **Empty state:** centered icon + "Select a conversation to get started"
- **Header:** contact name + email, `Open`/`Closed` badge, assign dropdown (members from `listMembers`), close/reopen button
- **Message list:** agent messages right-aligned with primary background, customer messages left-aligned with muted background; timestamps shown per message; auto-scrolls to bottom when new messages arrive
- **Composer:** `<textarea>` with `Enter` to send, `Shift+Enter` for newline; shows character count; disabled + greyed when conversation is `closed`

### Sidebar badge
`getUnreadCount` drives a numeric badge on the `Inbox` nav item in the sidebar. Updates live as new messages arrive.

---

## Design Principles

- Neobrutalism throughout: 2px borders, hard shadows, bold typography, CSS variable colors only
- Conversation rows: `border-b-2 border-border`, hover `bg-muted`
- Message bubbles: agent = `bg-primary text-primary-foreground border-2 border-border shadow-sm`, customer = `bg-muted border-2 border-border`
- Filter tabs: active tab has `border-b-2 border-foreground font-bold`, inactive is `text-muted-foreground`
- All transitions 150–200ms ease

---

## Verification

1. `pnpm dev` + `npx convex dev` run without errors
2. Click "New Conversation" → conversation appears at top of list in real time
3. Open conversation → messages load, `markConversationViewed` fires, unread dot clears
4. Send a message as agent → message appears instantly in thread (no refresh)
5. Open same conversation in a second browser tab — messages sync live across both
6. Assign to a member → row updates immediately
7. Close conversation → disappears from `All`/`Unread`/`Mine` filters, appears in `Closed`
8. Unread count badge on sidebar nav updates as conversations receive new messages
9. `Mine` filter shows only conversations assigned to the current user
10. Composer is disabled on closed conversations
