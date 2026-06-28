import { Doc } from "../../../convex/_generated/dataModel";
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
