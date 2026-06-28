"use client";

import { useState, useRef } from "react";
import { useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { Id } from "../../../convex/_generated/dataModel";
import { Send, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface ComposerProps {
  conversationId: Id<"conversations">;
  disabled?: boolean;
}

export function Composer({ conversationId, disabled = false }: ComposerProps) {
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const sendMessage = useMutation(api.inbox.sendMessage);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  async function handleSend() {
    if (!body.trim() || sending || disabled) return;
    setSending(true);
    try {
      await sendMessage({ conversationId, body });
      setBody("");
      textareaRef.current?.focus();
      toast.success("Message sent");
    } catch {
      toast.error("Failed to send message");
    } finally {
      setSending(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  return (
    <div className={cn("border-t-2 border-border p-3 shrink-0", disabled && "opacity-60")}>
      {disabled && (
        <p className="text-xs text-muted-foreground mb-2 font-medium">
          Conversation closed — reopen it to reply.
        </p>
      )}
      <div className="flex gap-2 items-end">
        <textarea
          ref={textareaRef}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={disabled ? "Conversation is closed" : "Reply… (Enter to send, Shift+Enter for newline)"}
          disabled={disabled || sending}
          maxLength={1000}
          rows={3}
          className="flex-1 resize-none border-2 border-border bg-background px-3 py-2 text-sm focus:outline-none focus:border-foreground transition-colors disabled:cursor-not-allowed disabled:opacity-50"
        />
        <button
          onClick={handleSend}
          disabled={!body.trim() || sending || disabled}
          className="p-2.5 border-2 border-border bg-primary text-primary-foreground shadow-sm hover:opacity-90 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {sending ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Send className="w-4 h-4" />
          )}
        </button>
      </div>
      <p className="text-right text-xs text-muted-foreground mt-1">
        {body.length}/1000
      </p>
    </div>
  );
}
