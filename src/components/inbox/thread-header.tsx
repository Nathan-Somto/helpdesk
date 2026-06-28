import { Doc } from "../../../convex/_generated/dataModel";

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
