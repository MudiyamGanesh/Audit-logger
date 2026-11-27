"use client";

import * as React from "react";
import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type SuggestionsProps = ComponentProps<"div">;

export const Suggestions = ({
  className,
  children,
  ...props
}: SuggestionsProps) => (
  <div
    className={cn(
      "flex scroll-fade-x scrollbar-none gap-2 overflow-x-auto overscroll-x-contain justify-center items-center",
      className
    )}
    {...props}
  >
    {children}
  </div>
);

export type SuggestionProps = Omit<ComponentProps<typeof Button>, "onClick"> & {
  suggestion: string;
  onClick?: (suggestion: string) => void;
};

export const Suggestion = ({
  suggestion,
  onClick,
  className,
  children,
  ...props
}: SuggestionProps) => (
  <Button
    variant="outline"
    size="sm"
    className={cn("shrink-0 rounded-full text-xs font-normal border-light-border dark:border-dark-border", className)}
    onClick={() => onClick?.(suggestion)}
    {...props}
  >
    {children ?? suggestion}
  </Button>
);
