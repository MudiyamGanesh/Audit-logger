"use client";

import * as React from "react";
import type { ComponentProps } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export type ModelSelectorProps = ComponentProps<typeof DropdownMenu>;

export const ModelSelector = (props: ModelSelectorProps) => (
  <DropdownMenu {...props} />
);

export type ModelSelectorTriggerProps = ComponentProps<
  typeof DropdownMenuTrigger
>;

export const ModelSelectorTrigger = (props: ModelSelectorTriggerProps) => (
  <DropdownMenuTrigger {...props} />
);

export type ModelSelectorContentProps = ComponentProps<
  typeof DropdownMenuContent
>;

export const ModelSelectorContent = ({
  className,
  ...props
}: ModelSelectorContentProps) => (
  <DropdownMenuContent
    className={cn(
      "w-64 rounded-xl border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 text-light-text-primary dark:text-dark-text-primary shadow-xl p-1.5",
      className
    )}
    {...props}
  />
);

export type ModelSelectorListProps = ComponentProps<
  typeof DropdownMenuRadioGroup
>;

export const ModelSelectorList = (props: ModelSelectorListProps) => (
  <DropdownMenuRadioGroup {...props} />
);

export type ModelSelectorGroupProps = ComponentProps<
  typeof DropdownMenuGroup
> & {
  heading?: React.ReactNode;
};

export const ModelSelectorGroup = ({
  heading,
  children,
  ...props
}: ModelSelectorGroupProps) => (
  <DropdownMenuGroup {...props}>
    {heading && (
      <DropdownMenuLabel className="px-2 py-1 text-xs font-medium text-muted-foreground">
        {heading}
      </DropdownMenuLabel>
    )}
    {children}
  </DropdownMenuGroup>
);

export type ModelSelectorItemProps = ComponentProps<
  typeof DropdownMenuRadioItem
> & {
  closeOnClick?: boolean;
};

export const ModelSelectorItem = ({
  className,
  closeOnClick = true,
  children,
  ...props
}: ModelSelectorItemProps) => (
  <DropdownMenuRadioItem
    className={cn(
      "cursor-pointer text-xs rounded-lg py-2 px-2.5 hover:bg-light-surface-2 dark:hover:bg-dark-surface-2 focus:bg-light-surface-2 dark:focus:bg-dark-surface-2 data-[state=checked]:bg-brand-accent/10 data-[state=checked]:text-brand-accent text-light-text-primary dark:text-dark-text-primary transition-colors",
      className
    )}
    {...props}
  >
    {children}
  </DropdownMenuRadioItem>
);

export type ModelSelectorSeparatorProps = ComponentProps<
  typeof DropdownMenuSeparator
>;

export const ModelSelectorSeparator = (props: ModelSelectorSeparatorProps) => (
  <DropdownMenuSeparator className="my-1 border-light-border dark:border-dark-border" {...props} />
);

export type ModelSelectorShortcutProps = ComponentProps<
  typeof DropdownMenuShortcut
>;

export const ModelSelectorShortcut = (props: ModelSelectorShortcutProps) => (
  <DropdownMenuShortcut {...props} />
);

export type ModelSelectorLogoProps = ComponentProps<"div">;

export const ModelSelectorLogo = ({
  className,
  children,
  ...props
}: ModelSelectorLogoProps) => (
  <div
    className={cn(
      "flex size-4 shrink-0 items-center justify-center mr-1.5",
      className
    )}
    {...props}
  >
    {children}
  </div>
);

export type ModelSelectorLogoGroupProps = ComponentProps<"div">;

export const ModelSelectorLogoGroup = ({
  className,
  ...props
}: ModelSelectorLogoGroupProps) => (
  <div className={cn("flex items-center gap-1", className)} {...props} />
);

export type ModelSelectorNameProps = ComponentProps<"span">;

export const ModelSelectorName = ({
  className,
  ...props
}: ModelSelectorNameProps) => (
  <span className={cn("font-medium truncate", className)} {...props} />
);

// Fallbacks kept for backwards compatibility if referenced
export const ModelSelectorDialog = (props: any) => <div {...props} />;
export const ModelSelectorInput = (props: any) => <div {...props} />;
export const ModelSelectorEmpty = (props: any) => <div {...props} />;
