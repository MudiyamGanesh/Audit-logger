"use client";

import * as React from "react";
import { memo, type ComponentProps } from "react";
import { CircleCheckIcon, CircleDashedIcon, Loader2Icon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace";
import { cn } from "@/lib/utils";

export type ChainOfThoughtProps = ComponentProps<"div"> & {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
};

export const ChainOfThought = memo(
  ({
    open,
    defaultOpen = false,
    onOpenChange,
    className,
    children,
    ...props
  }: ChainOfThoughtProps) => (
    <div className={cn("w-full min-w-0 py-1", className)} {...props}>
      <Trace>
        <TraceCollapsible
          open={open}
          defaultOpen={defaultOpen}
          onOpenChange={onOpenChange}
        >
          {children}
        </TraceCollapsible>
      </Trace>
    </div>
  )
);
ChainOfThought.displayName = "ChainOfThought";

export type ChainOfThoughtHeaderProps = ComponentProps<
  typeof TraceCollapsibleTrigger
> & {
  title?: React.ReactNode;
  icon?: React.ReactNode;
};

export const ChainOfThoughtHeader = memo(
  ({
    title = "Researched in steps",
    icon,
    children,
    className,
    ...props
  }: ChainOfThoughtHeaderProps) => (
    <TraceCollapsibleTrigger className={cn("py-1", className)} {...props}>
      <TraceLine>
        <TraceIcon>{icon ?? <CircleCheckIcon className="size-4 text-brand-blue" />}</TraceIcon>
        <TraceTitle>{children ?? title}</TraceTitle>
      </TraceLine>
    </TraceCollapsibleTrigger>
  )
);
ChainOfThoughtHeader.displayName = "ChainOfThoughtHeader";

export type ChainOfThoughtContentProps = ComponentProps<
  typeof TraceCollapsibleContent
>;

export const ChainOfThoughtContent = memo(
  ({ className, children, ...props }: ChainOfThoughtContentProps) => (
    <TraceCollapsibleContent keepMounted className={className} {...props}>
      <Trace>{children}</Trace>
    </TraceCollapsibleContent>
  )
);
ChainOfThoughtContent.displayName = "ChainOfThoughtContent";

export type ChainOfThoughtStepProps = ComponentProps<"div"> & {
  status?: "active" | "pending" | "complete";
  label: React.ReactNode;
  description?: React.ReactNode;
  icon?: React.ReactNode;
};

export const ChainOfThoughtStep = memo(
  ({
    status,
    label,
    description,
    icon,
    className,
    children,
    ...props
  }: ChainOfThoughtStepProps) => {
    // Map status: "active" -> "running", "pending" -> "pending", "complete" -> no status
    const mappedStatus =
      status === "active" ? "running" : status === "pending" ? "pending" : undefined;

    const defaultIcon =
      status === "active" ? (
        <Loader2Icon className="size-3.5 animate-spin text-brand-blue" />
      ) : status === "pending" ? (
        <CircleDashedIcon className="size-3.5 text-muted-foreground/60" />
      ) : (
        <CircleCheckIcon className="size-3.5 text-muted-foreground" />
      );

    return (
      <div className={cn("py-0.5", className)} {...props}>
        <TraceLine status={mappedStatus}>
          <TraceIcon>{icon ?? defaultIcon}</TraceIcon>
          <TraceTitle>{label}</TraceTitle>
          {description && <TraceDescription>{description}</TraceDescription>}
        </TraceLine>
        {children}
      </div>
    );
  }
);
ChainOfThoughtStep.displayName = "ChainOfThoughtStep";

export type ChainOfThoughtSearchResultsProps = ComponentProps<"div">;

export const ChainOfThoughtSearchResults = memo(
  ({ className, children, ...props }: ChainOfThoughtSearchResultsProps) => (
    <div className={cn("flex flex-wrap gap-1.5 pt-1 pl-5", className)} {...props}>
      {children}
    </div>
  )
);
ChainOfThoughtSearchResults.displayName = "ChainOfThoughtSearchResults";

export type ChainOfThoughtSearchResultProps = ComponentProps<typeof Badge>;

export const ChainOfThoughtSearchResult = memo(
  ({ className, children, ...props }: ChainOfThoughtSearchResultProps) => (
    <Badge
      variant="secondary"
      className={cn("text-xs font-mono font-normal", className)}
      {...props}
    >
      {children}
    </Badge>
  )
);
ChainOfThoughtSearchResult.displayName = "ChainOfThoughtSearchResult";

export type ChainOfThoughtImageProps = ComponentProps<"div">;

export const ChainOfThoughtImage = memo(
  ({ className, children, ...props }: ChainOfThoughtImageProps) => (
    <div
      className={cn(
        "my-1 overflow-hidden rounded-card border border-light-border dark:border-dark-border",
        className
      )}
      {...props}
    >
      {children}
    </div>
  )
);
ChainOfThoughtImage.displayName = "ChainOfThoughtImage";
