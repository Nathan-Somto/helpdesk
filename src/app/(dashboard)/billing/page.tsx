import { CreditCard } from "lucide-react";

export default function BillingPage() {
  return (
    <div className="flex flex-col items-center justify-center h-full gap-4 text-center p-8">
      <div className="w-16 h-16 border-2 border-border bg-muted flex items-center justify-center shadow-md">
        <CreditCard className="w-8 h-8 text-muted-foreground" />
      </div>
      <div>
        <h1 className="text-2xl font-bold mb-1">Billing</h1>
        <p className="text-muted-foreground">
          Billing &amp; plan management is coming in Phase 7.
        </p>
      </div>
    </div>
  );
}
