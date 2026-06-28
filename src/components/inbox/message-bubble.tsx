import { Doc } from "../../../convex/_generated/dataModel";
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
