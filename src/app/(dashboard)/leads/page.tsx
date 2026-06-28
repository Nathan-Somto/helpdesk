import { Users } from "lucide-react";

export default function LeadsPage() {
  return (
    <div className="flex flex-col items-center justify-center h-full gap-4 text-center p-8">
      <div className="w-16 h-16 border-2 border-border bg-muted flex items-center justify-center shadow-md">
        <Users className="w-8 h-8 text-muted-foreground" />
      </div>
      <div>
        <h1 className="text-2xl font-bold mb-1">Leads</h1>
        <p className="text-muted-foreground">
          Lead management is coming in Phase 5.
        </p>
      </div>
    </div>
  );
}
