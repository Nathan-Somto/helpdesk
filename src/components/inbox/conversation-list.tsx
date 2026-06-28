"use client";

import { useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { Id } from "../../../convex/_generated/dataModel";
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
  onConversationSelect: (id: Id<"conversations"> | null) => void;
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
