import { Id } from "../../../convex/_generated/dataModel";

interface ComposerProps {
  conversationId: Id<"conversations">;
  disabled?: boolean;
}

export function Composer({ disabled }: ComposerProps) {
  return (
    <div className="border-t-2 border-border p-3">
      <textarea
        rows={3}
        disabled={disabled}
        placeholder="Type a message..."
        className="w-full resize-none border-2 border-border bg-background px-3 py-2 text-sm focus:outline-none"
      />
    </div>
  );
}
