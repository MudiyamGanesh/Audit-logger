"use client";

import * as React from "react";
import {
  createContext,
  useContext,
  useRef,
  useState,
  type ComponentProps,
  type HTMLAttributes,
  type PropsWithChildren,
} from "react";
import {
  ArrowUpIcon,
  Loader2Icon,
  PaperclipIcon,
  PlusIcon,
  SquareIcon,
  XIcon,
} from "lucide-react";
import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentMedia,
  AttachmentTitle,
} from "@/components/ui/attachment";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from "@/components/ui/input-group";
import { cn } from "@/lib/utils";

export interface AttachmentsContext {
  files: Array<{ id: string; name: string; size?: number; type?: string }>;
  addFile: (file: { id: string; name: string; size?: number; type?: string }) => void;
  removeFile: (id: string) => void;
  clearFiles: () => void;
}

export interface TextInputContext {
  value: string;
  setValue: (value: string) => void;
}

export interface PromptInputControllerProps {
  status?: "idle" | "streaming" | "submitting" | "error";
  onSubmit?: (text: string, files?: any[]) => void;
}

const AttachmentsCtx = createContext<AttachmentsContext | null>(null);
const ControllerCtx = createContext<PromptInputControllerProps>({ status: "idle" });

export const usePromptInputController = () => useContext(ControllerCtx);
export const useProviderAttachments = () => useContext(AttachmentsCtx);
export const usePromptInputAttachments = () => useContext(AttachmentsCtx);

export interface ReferencedSourcesContext {
  sources: any[];
}
export const LocalReferencedSourcesContext = createContext<ReferencedSourcesContext>({ sources: [] });
export const usePromptInputReferencedSources = () => useContext(LocalReferencedSourcesContext);

export type PromptInputProviderProps = PropsWithChildren<{
  status?: "idle" | "streaming" | "submitting" | "error";
  onSubmit?: (text: string, files?: any[]) => void;
}>;

export const PromptInputProvider = ({
  status = "idle",
  onSubmit,
  children,
}: PromptInputProviderProps) => {
  const [files, setFiles] = useState<Array<{ id: string; name: string }>>([]);

  const addFile = (file: { id: string; name: string }) => {
    setFiles((prev) => [...prev, file]);
  };

  const removeFile = (id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
  };

  const clearFiles = () => setFiles([]);

  return (
    <ControllerCtx.Provider value={{ status, onSubmit }}>
      <AttachmentsCtx.Provider value={{ files, addFile, removeFile, clearFiles }}>
        {children}
      </AttachmentsCtx.Provider>
    </ControllerCtx.Provider>
  );
};

export type PromptInputProps = ComponentProps<"form"> & {
  status?: "idle" | "streaming" | "submitting" | "error";
  onSend?: (text: string, files?: any[]) => void;
};

export const PromptInput = ({
  status = "idle",
  onSend,
  className,
  children,
  onSubmit,
  ...props
}: PromptInputProps) => {
  const formRef = useRef<HTMLFormElement>(null);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    if (onSubmit) {
      onSubmit(e);
      return;
    }
    e.preventDefault();
    const textarea = formRef.current?.querySelector("textarea");
    if (textarea && textarea.value.trim()) {
      onSend?.(textarea.value.trim());
      textarea.value = "";
    }
  };

  return (
    <PromptInputProvider status={status} onSubmit={onSend}>
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        className={cn("w-full max-w-3xl mx-auto", className)}
        {...props}
      >
        <InputGroup className="w-full shadow-sm">{children}</InputGroup>
      </form>
    </PromptInputProvider>
  );
};

export type PromptInputBodyProps = HTMLAttributes<HTMLDivElement>;
export const PromptInputBody = ({ className, ...props }: PromptInputBodyProps) => (
  <div className={cn("flex flex-col w-full", className)} {...props} />
);

export type PromptInputTextareaProps = ComponentProps<typeof InputGroupTextarea>;

export const PromptInputTextarea = ({
  className,
  onKeyDown,
  ...props
}: PromptInputTextareaProps) => {
  return (
    <InputGroupTextarea
      className={cn("p-3 font-sans text-sm", className)}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          e.currentTarget.form?.requestSubmit();
        }
        onKeyDown?.(e);
      }}
      {...props}
    />
  );
};

export type PromptInputHeaderProps = HTMLAttributes<HTMLDivElement>;

export const PromptInputHeader = ({
  className,
  ...props
}: PromptInputHeaderProps) => {
  const attachments = usePromptInputAttachments();
  if (!attachments || attachments.files.length === 0) return null;

  return (
    <div
      className={cn("flex flex-wrap gap-2 px-3 pt-2.5 border-b border-light-border dark:border-dark-border", className)}
      {...props}
    >
      {attachments.files.map((file) => (
        <Attachment key={file.id} size="sm">
          <AttachmentMedia>
            <PaperclipIcon className="size-3 text-muted-foreground" />
          </AttachmentMedia>
          <AttachmentContent>
            <AttachmentTitle>{file.name}</AttachmentTitle>
          </AttachmentContent>
          <AttachmentActions>
            <AttachmentAction
              aria-label={`Remove ${file.name}`}
              onClick={() => attachments.removeFile(file.id)}
            >
              <XIcon className="size-3" />
            </AttachmentAction>
          </AttachmentActions>
        </Attachment>
      ))}
    </div>
  );
};

export type PromptInputFooterProps = HTMLAttributes<HTMLDivElement>;

export const PromptInputFooter = ({
  className,
  children,
  ...props
}: PromptInputFooterProps) => (
  <InputGroupAddon
    align="block-end"
    className={cn("px-3 py-2 flex items-center justify-between", className)}
    {...props}
  >
    {children}
  </InputGroupAddon>
);

export type PromptInputToolsProps = HTMLAttributes<HTMLDivElement>;
export const PromptInputTools = ({
  className,
  ...props
}: PromptInputToolsProps) => (
  <div className={cn("flex items-center gap-1.5", className)} {...props} />
);

export type PromptInputActionMenuTriggerProps = ComponentProps<
  typeof InputGroupButton
>;

export const PromptInputActionMenuTrigger = ({
  className,
  ...props
}: PromptInputActionMenuTriggerProps) => (
  <InputGroupButton
    size="icon-sm"
    variant="outline"
    className={cn("rounded-full border-light-border dark:border-dark-border", className)}
    aria-label="Actions"
    {...props}
  >
    <PlusIcon className="size-4" />
  </InputGroupButton>
);

export type PromptInputSubmitProps = ComponentProps<typeof InputGroupButton>;

export const PromptInputSubmit = ({
  className,
  disabled,
  ...props
}: PromptInputSubmitProps) => {
  const { status } = usePromptInputController();
  const isStreaming = status === "streaming";
  const isSubmitting = status === "submitting";

  return (
    <InputGroupButton
      type="submit"
      size="icon-sm"
      variant="default"
      className={cn("ml-auto rounded-full bg-brand-accent hover:bg-brand-accent/90 text-white shadow-sm", className)}
      disabled={disabled || isSubmitting}
      aria-label="Send"
      {...props}
    >
      {isStreaming ? (
        <SquareIcon className="size-3.5 fill-current" />
      ) : isSubmitting ? (
        <Loader2Icon className="size-4 animate-spin" />
      ) : (
        <ArrowUpIcon className="size-4" />
      )}
    </InputGroupButton>
  );
};

// Passthroughs for optional select / hover / tab subcomponents
export const PromptInputSelect = (props: any) => <div {...props} />;
export const PromptInputSelectTrigger = (props: any) => <div {...props} />;
export const PromptInputSelectContent = (props: any) => <div {...props} />;
export const PromptInputSelectItem = (props: any) => <div {...props} />;
export const PromptInputSelectValue = (props: any) => <div {...props} />;
export const PromptInputHoverCard = (props: any) => <div {...props} />;
export const PromptInputHoverCardTrigger = (props: any) => <div {...props} />;
export const PromptInputHoverCardContent = (props: any) => <div {...props} />;
export const PromptInputTabsList = (props: any) => <div {...props} />;
export const PromptInputTab = (props: any) => <div {...props} />;
export const PromptInputTabLabel = (props: any) => <div {...props} />;
export const PromptInputTabBody = (props: any) => <div {...props} />;
export const PromptInputTabItem = (props: any) => <div {...props} />;
export const PromptInputCommand = (props: any) => <div {...props} />;
export const PromptInputCommandInput = (props: any) => <div {...props} />;
export const PromptInputCommandList = (props: any) => <div {...props} />;
export const PromptInputCommandEmpty = (props: any) => <div {...props} />;
export const PromptInputCommandGroup = (props: any) => <div {...props} />;
export const PromptInputCommandItem = (props: any) => <div {...props} />;
export const PromptInputCommandSeparator = (props: any) => <div {...props} />;
export const PromptInputActionAddAttachments = (props: any) => <div {...props} />;
export const PromptInputActionAddScreenshot = (props: any) => <div {...props} />;
export const PromptInputActionMenu = (props: any) => <div {...props} />;
export const PromptInputActionMenuContent = (props: any) => <div {...props} />;
export const PromptInputActionMenuItem = (props: any) => <div {...props} />;
export const PromptInputButton = (props: any) => <InputGroupButton {...props} />;
