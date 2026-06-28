"use client";

import { useEffect } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { Id } from "../../../convex/_generated/dataModel";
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
