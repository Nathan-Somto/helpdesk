import { Id } from "../../../convex/_generated/dataModel";
import { InboxFilter } from "@/app/(dashboard)/inbox/page";

export function ConversationList(_props: {
  clerkOrgId: string;
  filter: InboxFilter;
  activeConversationId: Id<"conversations"> | null;
  onFilterChange: (f: InboxFilter) => void;
  onConversationSelect: (id: Id<"conversations"> | null) => void;
}) {
  return <div className="w-[300px] shrink-0 border-r-2 border-border" />;
}
