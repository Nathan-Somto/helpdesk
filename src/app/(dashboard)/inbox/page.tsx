import { MessageSquare } from "lucide-react";

export default function InboxPage() {
  return (
    <div className="flex flex-col items-center justify-center h-full gap-4 text-center p-8">
      <div className="w-16 h-16 border-2 border-border bg-muted flex items-center justify-center shadow-md">
        <MessageSquare className="w-8 h-8 text-muted-foreground" />
      </div>
      <div>
        <h1 className="text-2xl font-bold mb-1">Inbox</h1>
        <p className="text-muted-foreground">
          Real-time team inbox is coming in Phase 2.
        </p>
      </div>
    </div>
  );
}
