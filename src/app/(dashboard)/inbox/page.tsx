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
