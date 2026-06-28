"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { Doc } from "../../../convex/_generated/dataModel";
import { useOrganization } from "@clerk/nextjs";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface ThreadHeaderProps {
  conversation: Doc<"conversations">;
  clerkOrgId: string;
}

export function ThreadHeader({ conversation }: ThreadHeaderProps) {
  const { memberships } = useOrganization({ memberships: {} });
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
