"use client";

import * as React from "react";
import type { ComponentProps } from "react";
import { ExternalLinkIcon, GlobeIcon } from "lucide-react";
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

export type SourcesProps = ComponentProps<typeof TraceCollapsible> & {
  className?: string;
};

export const Sources = ({ className, children, ...props }: SourcesProps) => (
  <div className={cn("w-full py-1", className)}>
    <Trace>
      <TraceCollapsible {...props}>{children}</TraceCollapsible>
    </Trace>
  </div>
);

export type SourcesTriggerProps = ComponentProps<
  typeof TraceCollapsibleTrigger
> & {
  count?: number;
};

export const SourcesTrigger = ({
  count = 0,
  children,
  className,
  ...props
}: SourcesTriggerProps) => {
  const title = count === 1 ? "Used 1 source" : `Used ${count} sources`;

  return (
    <TraceCollapsibleTrigger className={cn("py-1", className)} {...props}>
      <TraceLine>
        <TraceIcon>
          <GlobeIcon className="size-4 text-muted-foreground" />
        </TraceIcon>
        <TraceTitle>{children ?? title}</TraceTitle>
      </TraceLine>
    </TraceCollapsibleTrigger>
  );
};

export type SourcesContentProps = ComponentProps<
  typeof TraceCollapsibleContent
>;

export const SourcesContent = ({
  className,
  children,
  ...props
}: SourcesContentProps) => (
  <TraceCollapsibleContent className={className} {...props}>
    <Trace>{children}</Trace>
  </TraceCollapsibleContent>
);

export type SourceProps = ComponentProps<"a"> & {
  title?: string;
};

export const Source = ({
  href,
  title,
  children,
  className,
  ...props
}: SourceProps) => (
  <a
    href={href}
    target="_blank"
    rel="noopener noreferrer"
    className={cn(
      "group inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-brand-blue py-0.5",
      className
    )}
    {...props}
  >
    <TraceLine>
      <TraceIcon>
        <ExternalLinkIcon className="size-3.5" />
      </TraceIcon>
      <TraceTitle>{children ?? title ?? href}</TraceTitle>
    </TraceLine>
    <span className="sr-only">(opens in a new tab)</span>
  </a>
);
