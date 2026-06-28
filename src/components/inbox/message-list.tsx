"use client";

import { useEffect, useRef } from "react";
import { Doc } from "../../../convex/_generated/dataModel";
import { MessageBubble } from "./message-bubble";

interface MessageListProps {
  messages: Doc<"messages">[];
}

export function MessageList({ messages }: MessageListProps) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-4 min-h-0">
      {messages.map((msg) => (
        <MessageBubble key={msg._id} message={msg} />
      ))}
      <div ref={bottomRef} />
    </div>
  );
}
