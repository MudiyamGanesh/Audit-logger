"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface MessageScrollerContextValue {
  viewportRef: React.RefObject<HTMLDivElement | null>;
  isAtBottom: boolean;
  setIsAtBottom: (atBottom: boolean) => void;
  autoScroll: boolean;
  scrollToBottom: (behavior?: ScrollBehavior) => void;
  scrollToEnd: (behavior?: ScrollBehavior) => void;
  scrollToStart: (behavior?: ScrollBehavior) => void;
  scrollToMessage: (id: string, behavior?: ScrollBehavior) => void;
  registerAnchor: (id: string, el: HTMLElement) => void;
  unregisterAnchor: (id: string) => void;
}

const MessageScrollerContext = React.createContext<MessageScrollerContextValue | null>(null);

export function useMessageScroller() {
  const context = React.useContext(MessageScrollerContext);
  if (!context) {
    throw new Error("useMessageScroller must be used within a MessageScrollerProvider");
  }
  return context;
}

export interface MessageScrollerProviderProps {
  children: React.ReactNode;
  autoScroll?: boolean;
  defaultScrollPosition?: "start" | "end" | "last-anchor";
}

export function MessageScrollerProvider({
  children,
  autoScroll = true,
  defaultScrollPosition = "end",
}: MessageScrollerProviderProps) {
  const viewportRef = React.useRef<HTMLDivElement | null>(null);
  const [isAtBottom, setIsAtBottom] = React.useState(true);
  const anchorsRef = React.useRef<Map<string, HTMLElement>>(new Map());

  const registerAnchor = React.useCallback((id: string, el: HTMLElement) => {
    anchorsRef.current.set(id, el);
  }, []);

  const unregisterAnchor = React.useCallback((id: string) => {
    anchorsRef.current.delete(id);
  }, []);

  const scrollToBottom = React.useCallback((behavior: ScrollBehavior = "smooth") => {
    const el = viewportRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior });
      setIsAtBottom(true);
    }
  }, []);

  const scrollToEnd = React.useCallback((behavior: ScrollBehavior = "smooth") => {
    scrollToBottom(behavior);
  }, [scrollToBottom]);

  const scrollToStart = React.useCallback((behavior: ScrollBehavior = "smooth") => {
    const el = viewportRef.current;
    if (el) {
      el.scrollTo({ top: 0, behavior });
    }
  }, []);

  const scrollToMessage = React.useCallback((id: string, behavior: ScrollBehavior = "smooth") => {
    const target = anchorsRef.current.get(id);
    if (target && viewportRef.current) {
      target.scrollIntoView({ behavior, block: "nearest" });
    }
  }, []);

  return (
    <MessageScrollerContext.Provider
      value={{
        viewportRef,
        isAtBottom,
        setIsAtBottom,
        autoScroll,
        scrollToBottom,
        scrollToEnd,
        scrollToStart,
        scrollToMessage,
        registerAnchor,
        unregisterAnchor,
      }}
    >
      {children}
    </MessageScrollerContext.Provider>
  );
}

export interface MessageScrollerProps extends React.HTMLAttributes<HTMLDivElement> {}

export const MessageScroller = React.forwardRef<HTMLDivElement, MessageScrollerProps>(
  ({ className, children, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={cn(
          "relative flex flex-col flex-1 h-full min-h-0 w-full overflow-hidden",
          className
        )}
        {...props}
      >
        {children}
      </div>
    );
  }
);
MessageScroller.displayName = "MessageScroller";

export interface MessageScrollerViewportProps extends React.HTMLAttributes<HTMLDivElement> {}

export const MessageScrollerViewport = React.forwardRef<HTMLDivElement, MessageScrollerViewportProps>(
  ({ className, children, onScroll, ...props }, forwardedRef) => {
    const { viewportRef, autoScroll, isAtBottom, setIsAtBottom } = useMessageScroller();

    React.useImperativeHandle(forwardedRef, () => viewportRef.current!);

    const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
      const el = e.currentTarget;
      const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
      const atBottom = distanceFromBottom <= 48;
      setIsAtBottom(atBottom);
      onScroll?.(e);
    };

    React.useEffect(() => {
      const el = viewportRef.current;
      if (!el || !autoScroll) return;

      const observer = new MutationObserver(() => {
        if (isAtBottom) {
          el.scrollTop = el.scrollHeight;
        }
      });

      observer.observe(el, { childList: true, subtree: true, characterData: true });

      return () => observer.disconnect();
    }, [autoScroll, isAtBottom, viewportRef]);

    return (
      <div
        ref={viewportRef}
        onScroll={handleScroll}
        className={cn(
          "relative flex-1 overflow-y-auto overflow-x-hidden w-full h-full overscroll-contain scrollbar-none",
          className
        )}
        {...props}
      >
        {children}
      </div>
    );
  }
);
MessageScrollerViewport.displayName = "MessageScrollerViewport";

export interface MessageScrollerContentProps extends React.HTMLAttributes<HTMLDivElement> {}

export const MessageScrollerContent = React.forwardRef<HTMLDivElement, MessageScrollerContentProps>(
  ({ className, children, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={cn("flex flex-col gap-4 p-4 min-h-full", className)}
        {...props}
      >
        {children}
      </div>
    );
  }
);
MessageScrollerContent.displayName = "MessageScrollerContent";

export interface MessageScrollerItemProps extends React.HTMLAttributes<HTMLDivElement> {
  messageId?: string;
  scrollAnchor?: boolean;
}

export const MessageScrollerItem = React.forwardRef<HTMLDivElement, MessageScrollerItemProps>(
  ({ className, messageId, scrollAnchor, children, ...props }, ref) => {
    const { registerAnchor, unregisterAnchor } = useMessageScroller();
    const itemRef = React.useRef<HTMLDivElement | null>(null);

    React.useEffect(() => {
      if (messageId && itemRef.current) {
        registerAnchor(messageId, itemRef.current);
        return () => unregisterAnchor(messageId);
      }
    }, [messageId, registerAnchor, unregisterAnchor]);

    return (
      <div
        ref={(el) => {
          itemRef.current = el;
          if (typeof ref === "function") ref(el);
          else if (ref) (ref as React.MutableRefObject<HTMLDivElement | null>).current = el;
        }}
        data-message-id={messageId}
        data-scroll-anchor={scrollAnchor ? "true" : undefined}
        className={cn("w-full", className)}
        {...props}
      >
        {children}
      </div>
    );
  }
);
MessageScrollerItem.displayName = "MessageScrollerItem";

export interface MessageScrollerButtonProps extends React.ComponentProps<typeof Button> {}

export const MessageScrollerButton = React.forwardRef<HTMLButtonElement, MessageScrollerButtonProps>(
  ({ className, onClick, ...props }, ref) => {
    const { isAtBottom, scrollToBottom } = useMessageScroller();

    if (isAtBottom) return null;

    return (
      <Button
        ref={ref}
        type="button"
        variant="outline"
        size="icon"
        onClick={(e) => {
          scrollToBottom();
          onClick?.(e);
        }}
        className={cn(
          "absolute bottom-4 right-4 z-20 h-8 w-8 rounded-full shadow-md bg-light-surface-1 dark:bg-dark-surface-1 border-light-border dark:border-dark-border text-light-text-secondary dark:text-dark-text-secondary hover:text-light-text-primary dark:hover:text-dark-text-primary transition-all",
          className
        )}
        aria-label="Scroll to bottom"
        {...props}
      >
        <ChevronDown className="h-4 w-4" />
      </Button>
    );
  }
);
MessageScrollerButton.displayName = "MessageScrollerButton";
