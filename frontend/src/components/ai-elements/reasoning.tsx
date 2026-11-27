"use client";

import * as React from "react";
import {
  createContext,
  memo,
  useContext,
  useEffect,
  useState,
  type ComponentProps,
} from "react";
import { BrainIcon, Loader2Icon } from "lucide-react";
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace";
import { cn } from "@/lib/utils";

interface ReasoningContextValue {
  isStreaming?: boolean;
  duration?: number;
}

const ReasoningCtx = createContext<ReasoningContextValue>({});
export const useReasoning = () => useContext(ReasoningCtx);

export type ReasoningProps = ComponentProps<typeof TraceCollapsible> & {
  isStreaming?: boolean;
  duration?: number;
  className?: string;
};

export const Reasoning = memo(
  ({
    isStreaming = false,
    duration,
    open: controlledOpen,
    defaultOpen = false,
    onOpenChange,
    className,
    children,
    ...props
  }: ReasoningProps) => {
    const [internalOpen, setInternalOpen] = useState(defaultOpen);
    const [userToggled, setUserToggled] = useState(false);

    // Open while it streams, close when it finishes, unless user manually opened or closed it
    useEffect(() => {
      if (!userToggled) {
        if (isStreaming) {
          setInternalOpen(true);
        } else {
          setInternalOpen(false);
        }
      }
    }, [isStreaming, userToggled]);

    const isControlled = controlledOpen !== undefined;
    const currentOpen = isControlled ? controlledOpen : internalOpen;

    const handleOpenChange = (open: boolean) => {
      setUserToggled(true);
      if (!isControlled) {
        setInternalOpen(open);
      }
      onOpenChange?.(open);
    };

    return (
      <ReasoningCtx.Provider value={{ isStreaming, duration }}>
        <div className={cn("w-full py-1", className)}>
          <Trace>
            <TraceCollapsible
              open={currentOpen}
              onOpenChange={handleOpenChange}
              {...props}
            >
              {children}
            </TraceCollapsible>
          </Trace>
        </div>
      </ReasoningCtx.Provider>
    );
  }
);
Reasoning.displayName = "Reasoning";

export type ReasoningTriggerProps = ComponentProps<
  typeof TraceCollapsibleTrigger
>;

export const ReasoningTrigger = memo(
  ({ className, children, ...props }: ReasoningTriggerProps) => {
    const { isStreaming, duration } = useReasoning();

    const titleText = isStreaming
      ? "Thinking"
      : duration
      ? `Thought for ${duration}s`
      : "Thought process";

    return (
      <TraceCollapsibleTrigger className={cn("py-1", className)} {...props}>
        <TraceLine status={isStreaming ? "running" : undefined}>
          <TraceIcon>
            {isStreaming ? (
              <Loader2Icon className="size-4 animate-spin text-brand-blue" />
            ) : (
              <BrainIcon className="size-4 text-muted-foreground" />
            )}
          </TraceIcon>
          <TraceTitle>{children ?? titleText}</TraceTitle>
        </TraceLine>
      </TraceCollapsibleTrigger>
    );
  }
);
ReasoningTrigger.displayName = "ReasoningTrigger";

export type ReasoningContentProps = ComponentProps<
  typeof TraceCollapsibleContent
>;

export const ReasoningContent = memo(
  ({ className, children, ...props }: ReasoningContentProps) => (
    <TraceCollapsibleContent
      className={cn("whitespace-pre-wrap text-xs font-mono leading-relaxed", className)}
      {...props}
    >
      {children}
    </TraceCollapsibleContent>
  )
);
ReasoningContent.displayName = "ReasoningContent";
