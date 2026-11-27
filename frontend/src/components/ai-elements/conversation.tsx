"use client";

import * as React from "react";
import type { ComponentProps } from "react";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
  useMessageScroller,
} from "@/components/ui/message-scroller";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export { MessageScrollerItem, useMessageScroller };

export type ConversationProps = ComponentProps<typeof MessageScroller> & {
  autoScroll?: boolean;
};

export const Conversation = ({
  autoScroll = true,
  children,
  className,
  ...props
}: ConversationProps) => {
  return (
    <MessageScrollerProvider autoScroll={autoScroll}>
      <MessageScroller className={cn("flex flex-col flex-1 h-full min-h-0 w-full", className)} {...props}>
        {children}
      </MessageScroller>
    </MessageScrollerProvider>
  );
};

export type ConversationContentProps = ComponentProps<typeof MessageScrollerContent>;

export const ConversationContent = ({
  className,
  children,
  ...props
}: ConversationContentProps) => {
  return (
    <MessageScrollerViewport className="flex-1 w-full h-full scrollbar-none">
      <MessageScrollerContent className={cn("flex flex-col gap-4 p-4 min-h-full", className)} {...props}>
        {children}
      </MessageScrollerContent>
    </MessageScrollerViewport>
  );
};

export type ConversationScrollButtonProps = ComponentProps<typeof MessageScrollerButton>;

export const ConversationScrollButton = (props: ConversationScrollButtonProps) => {
  return <MessageScrollerButton {...props} />;
};

export interface ConversationEmptyStateProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "title"> {
  title?: React.ReactNode;
  description?: React.ReactNode;
  icon?: React.ReactNode;
}

export const ConversationEmptyState = ({
  title = "What would you like to investigate?",
  description = "The Security Agent can analyze live audit telemetry, scan for anomalous privilege spikes, correlate forensic evidence, and check SOC 2 compliance.",
  icon,
  children,
  className,
  ...props
}: ConversationEmptyStateProps) => {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center py-6 sm:py-8 px-4 max-w-lg mx-auto my-auto animate-in fade-in duration-300",
        className
      )}
      {...props}
    >
      <div className="mb-4 flex items-center justify-center">
        {icon || (
          <img
            src="/agent-logo.png"
            alt="AI Agent"
            className="w-14 h-14 object-contain"
          />
        )}
      </div>
      {title && (
        <h3 className="text-base font-semibold text-light-text-primary dark:text-dark-text-primary mb-2">
          {title}
        </h3>
      )}
      {description && (
        <p className="text-xs text-light-text-secondary dark:text-dark-text-secondary max-w-md leading-relaxed mb-6">
          {description}
        </p>
      )}
      {children}
    </div>
  );
};

export function messagesToMarkdown(messages: any[]): string {
  return messages
    .map((msg) => {
      const role = msg.role === "user" ? "Operator" : "Security Agent";
      const timestamp = msg.timestamp ? ` (${msg.timestamp})` : "";
      return `### ${role}${timestamp}\n\n${msg.content}\n`;
    })
    .join("\n---\n\n");
}

export interface ConversationDownloadProps extends ComponentProps<typeof Button> {
  messages: any[];
  filename?: string;
}

export const ConversationDownload = ({
  messages,
  filename = "audit-agent-conversation.md",
  children,
  onClick,
  ...props
}: ConversationDownloadProps) => {
  const handleDownload = (e: React.MouseEvent<HTMLButtonElement>) => {
    const markdown = messagesToMarkdown(messages);
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onClick?.(e);
  };

  return (
    <Button variant="outline" size="sm" onClick={handleDownload} {...props}>
      {children || "Download Transcript"}
    </Button>
  );
};
