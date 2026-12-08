import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Copy,
  Check,
  RotateCcw,
  Download,
  ChevronDown,
  History,
  ShieldAlert,
  FileText,
  CheckCircle
} from 'lucide-react';
import { GenerativeUIRenderer } from '../components/GenerativeUIRenderer';
import { sendAgentChat, getAgentStatus, MODEL_MAP } from '../api/agentApi';
import { useAuth } from '../../../context/AuthContext';
import { useToast } from '../../../context/ToastContext';
import { useDemo, useAppNavigate } from '../../demo/DemoContext';
import { getDemoAgentReply } from '../../demo/demoMockData';
import { cn } from '../../../utils/cn';
import {
  Suggestions,
  Suggestion
} from '@/components/ai-elements/suggestion';
import {
  ModelSelector,
  ModelSelectorTrigger,
  ModelSelectorContent,
  ModelSelectorList,
  ModelSelectorGroup,
  ModelSelectorItem
} from '@/components/ai-elements/model-selector';
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
  ConversationEmptyState,
  ConversationDownload,
  MessageScrollerItem
} from '@/components/ai-elements/conversation';
import {
  PromptInput,
  PromptInputTextarea,
  PromptInputSubmit,
  PromptInputFooter
} from '@/components/ai-elements/prompt-input';
import {
  Reasoning,
  ReasoningTrigger,
  ReasoningContent
} from '@/components/ai-elements/reasoning';

const GROQ_PROMPT_MODELS = [
  {
    name: 'GPT OSS 120B',
    description: 'Deep reasoning & full audit correlation (Groq)',
    efforts: ['Low', 'Medium', 'High'],
    defaultEffort: 'High'
  },
  {
    name: 'GPT OSS 20B',
    description: 'Fast reasoning for rapid audit queries (Groq)'
  },
  {
    name: 'Qwen 3.8 27B',
    description: 'Multi-lingual and structured analysis (Groq)'
  }
];

const AUDITOR_QUICK_STARTERS = [
  {
    title: 'Analyze Audit Activity',
    prompt: 'Summarize the latest audit log events and identify any high-risk operations.',
    icon: History,
    tag: 'Telemetry'
  },
  {
    title: 'Privilege & Account Audit',
    prompt: 'Check for recent user invitations, role changes, or account suspensions.',
    icon: ShieldAlert,
    tag: 'Governance'
  },
  {
    title: 'Document Version Review',
    prompt: 'Show me recently modified documents and their status classifications.',
    icon: FileText,
    tag: 'Documents'
  },
  {
    title: 'SOC 2 Compliance Check',
    prompt: 'Provide an audit compliance evaluation against SOC 2 Trust Services Criteria.',
    icon: CheckCircle,
    tag: 'Compliance'
  }
];

const USER_QUICK_STARTERS = [
  {
    title: 'Document Catalog',
    prompt: 'Show me accessible published documents and their status classifications.',
    icon: FileText,
    tag: 'Documents'
  },
  {
    title: 'Draft & Review Queue',
    prompt: 'Show me documents currently in draft or under review.',
    icon: History,
    tag: 'Workflow'
  },
  {
    title: 'SOC 2 Guidelines',
    prompt: 'Provide document compliance guidance according to SOC 2 Trust Services Criteria.',
    icon: CheckCircle,
    tag: 'Compliance'
  },
  {
    title: 'Classification Standards',
    prompt: 'What are the data classification boundaries for internal documents?',
    icon: ShieldAlert,
    tag: 'Policy'
  }
];

export function AgentPage() {
  const navigate = useAppNavigate();
  const { user } = useAuth();
  const demo = useDemo();
  const { showToast } = useToast();
  const isAuditorOrAdmin = user?.role === 'AUDITOR' || user?.role === 'ADMIN';
  const quickStarters = isAuditorOrAdmin ? AUDITOR_QUICK_STARTERS : USER_QUICK_STARTERS;
  const [messages, setMessages] = useState([]);
  const [isResponding, setIsResponding] = useState(false);
  const [selectedModel, setSelectedModel] = useState('GPT OSS 120B');
  const [includeContext, setIncludeContext] = useState(true);
  const [copiedId, setCopiedId] = useState(null);

  const abortControllerRef = useRef(null);

  useEffect(() => {
    if (!demo.isDemoMode) {
      getAgentStatus().catch(() => {});
    }
  }, [demo.isDemoMode]);

  const handleCopyMessage = (id, text) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    showToast('Copied to clipboard', 'info');
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleClearHistory = () => {
    setMessages([]);
    showToast('Chat session reset', 'info');
  };

  const handleSendMessage = async (text, modelName, options = {}) => {
    if (!text || !text.trim()) return;

    const userMessageId = `user-${Date.now()}`;
    const userMsg = {
      id: userMessageId,
      role: 'user',
      content: text.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    const updatedMessages = [...messages, userMsg];
    setMessages(updatedMessages);
    setIsResponding(true);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const historyPayload = updatedMessages.map((m) => ({
        role: m.role,
        content: m.content
      }));

      const activeModelId = MODEL_MAP[modelName || selectedModel] || 'openai/gpt-oss-120b';

      let response;
      if (demo.isDemoMode) {
        await new Promise((r) => setTimeout(r, 380));
        const demoReply = getDemoAgentReply(text.trim(), demo.demoRole, demo);
        response = {
          message: { content: demoReply.message, genUi: null },
          model: demoReply.model,
          contextIncluded: includeContext,
          toolCalls: demoReply.toolCalls,
          provider: 'Demo Sandbox AI',
        };
      } else {
        response = await sendAgentChat({
          messages: historyPayload,
          model: activeModelId,
          includeContext,
          effort: options?.effort || null,
          signal: options?.signal || controller.signal
        });
      }

      const assistantMsg = {
        id: `agent-${Date.now()}`,
        role: 'assistant',
        content: response.message.content,
        genUi: response.message.genUi || null,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        model: response.model,
        contextIncluded: response.contextIncluded,
        toolCalls: response.toolCalls || [],
        provider: response.provider
      };

      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      if (err.name === 'AbortError') {
        setMessages((prev) => [
          ...prev,
          {
            id: `aborted-${Date.now()}`,
            role: 'assistant',
            content: '*Investigation cancelled by operator.*',
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          }
        ]);
      } else {
        showToast(err.message || 'Failed to communicate with AI agent', 'error');
        setMessages((prev) => [
          ...prev,
          {
            id: `error-${Date.now()}`,
            role: 'assistant',
            content: `**Agent Communication Error:** ${err.message || 'Could not complete query. Please check network connectivity.'}`,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          }
        ]);
      }
    } finally {
      setIsResponding(false);
      abortControllerRef.current = null;
    }
  };

  const handleStop = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
  };

  return (
    <div className="flex flex-col h-full w-full max-w-4xl mx-auto min-h-0 px-2 sm:px-4">
      {/* Thread Action Controls (visible only when conversation is active) */}
      {messages.length > 0 && (
        <div className="flex items-center justify-end gap-1.5 pb-2 px-1 text-xs text-light-text-secondary dark:text-dark-text-secondary animate-in fade-in duration-200">
          <ConversationDownload
            messages={messages}
            variant="ghost"
            size="sm"
            className="h-7 w-7 p-0 flex items-center justify-center rounded-btn text-light-text-muted hover:text-light-text-primary dark:text-dark-text-muted dark:hover:text-dark-text-primary hover:bg-light-surface-2 dark:hover:bg-dark-surface-2 transition-colors border border-transparent hover:border-light-border dark:hover:border-dark-border"
            title="Download transcript"
            aria-label="Download transcript"
          >
            <Download className="w-3.5 h-3.5" />
          </ConversationDownload>

          <button
            type="button"
            onClick={handleClearHistory}
            className="h-7 w-7 p-0 flex items-center justify-center rounded-btn text-light-text-muted hover:text-light-text-primary dark:text-dark-text-muted dark:hover:text-dark-text-primary hover:bg-light-surface-2 dark:hover:bg-dark-surface-2 transition-colors border border-transparent hover:border-light-border dark:hover:border-dark-border"
            title="Reset conversation"
            aria-label="Reset conversation"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Message Scroller Conversation Thread */}
      <Conversation className="flex-1 min-h-0 w-full">
        <ConversationContent className="max-w-4xl mx-auto space-y-4">
          {messages.length === 0 ? (
            <ConversationEmptyState
              title={isAuditorOrAdmin ? "What would you like to investigate?" : "What would you like to review?"}
              description={
                isAuditorOrAdmin
                  ? "The Security Agent can analyze live audit telemetry, scan for anomalous privilege spikes, correlate forensic evidence, and check SOC 2 compliance."
                  : "The AI Assistant can help you review accessible documents, verify draft statuses, and provide document compliance guidance."
              }
            />
          ) : (
            messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <MessageScrollerItem
                  key={msg.id}
                  messageId={msg.id}
                  scrollAnchor={isUser}
                >
                  <div
                    className={cn(
                      'flex group w-full',
                      isUser ? 'justify-end' : 'justify-start'
                    )}
                  >
                    {isUser ? (
                      /* User Message Bubble */
                      <div className="relative rounded-2xl px-4 py-3 text-xs leading-relaxed shadow-sm font-medium max-w-[85%] sm:max-w-[70%] bg-brand-accent text-white">
                        <div className="whitespace-pre-wrap font-sans leading-relaxed text-xs">
                          {msg.content}
                        </div>
                      </div>
                    ) : (
                      /* Agent Response Card */
                      <div className="relative rounded-2xl p-4 text-xs leading-relaxed shadow-sm w-full max-w-4xl bg-light-surface-1 dark:bg-dark-surface-1 border border-light-border dark:border-dark-border text-light-text-primary dark:text-dark-text-primary">
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(msg.id, msg.content)}
                          className="absolute top-2.5 right-2.5 opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded-btn hover:bg-light-surface-2 dark:hover:bg-dark-surface-2 text-light-text-muted dark:text-dark-text-muted"
                          title="Copy response"
                        >
                          {copiedId === msg.id ? (
                            <Check className="w-3.5 h-3.5 text-brand-accent" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>

                        <GenerativeUIRenderer
                          content={msg.content}
                          genUi={msg.genUi}
                          toolCalls={msg.toolCalls}
                          contextIncluded={msg.contextIncluded}
                          model={msg.model}
                          onNavigate={navigate}
                        />
                      </div>
                    )}
                  </div>
                </MessageScrollerItem>
              );
            })
          )}

          {/* Live Investigation Progress State */}
          {isResponding && (
            <MessageScrollerItem messageId="streaming-response">
              <div className="flex justify-start animate-in fade-in duration-200 w-full max-w-4xl">
                <div className="flex-1 max-w-lg rounded-2xl border border-light-border dark:border-dark-border bg-light-surface-1 dark:bg-dark-surface-1 p-3.5 shadow-sm space-y-2">
                  <div className="flex items-center justify-between border-b border-light-border dark:border-dark-border pb-1.5">
                    <div className="flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-brand-accent animate-pulse" />
                      <span className="text-[11px] font-mono font-medium text-light-text-primary dark:text-dark-text-primary">
                        Investigating...
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleStop}
                      className="text-[10px] font-mono text-red-500 hover:underline"
                    >
                      Stop
                    </button>
                  </div>

                  <Reasoning isStreaming={true} defaultOpen={true}>
                    <ReasoningTrigger />
                    <ReasoningContent>
                      Querying live audit trail, analyzing active incidents, and synthesizing verified findings...
                    </ReasoningContent>
                  </Reasoning>
                </div>
              </div>
            </MessageScrollerItem>
          )}
        </ConversationContent>

        <ConversationScrollButton />
      </Conversation>

      {/* Suggestions Row (shown only when there is no user interaction yet) */}
      {messages.length === 0 && (
        <div className="w-full max-w-3xl mx-auto mb-2 flex justify-center">
          <Suggestions className="justify-center">
            {quickStarters.map((s, idx) => (
              <Suggestion
                key={idx}
                suggestion={s.prompt}
                onClick={(text) => handleSendMessage(text, selectedModel)}
              >
                {s.title}
              </Suggestion>
            ))}
          </Suggestions>
        </div>
      )}

      {/* Prompt Input Bar (Centered) with Model Selector in Footer */}
      <div className="relative pt-1 pb-1 w-full shrink-0">
        <PromptInput
          status={isResponding ? "streaming" : "idle"}
          onSend={(text) => handleSendMessage(text, selectedModel)}
          className="w-full max-w-3xl mx-auto shadow-sm"
        >
          <PromptInputTextarea
            placeholder={
              isAuditorOrAdmin
                ? "Ask AI Agent anything about audit logs, documents, incidents..."
                : "Ask AI Agent about documents, drafts, or compliance guidance..."
            }
          />
          <PromptInputFooter className="px-3 py-2 flex items-center justify-between">
            <ModelSelector value={selectedModel} onValueChange={(val) => setSelectedModel(val)}>
              <ModelSelectorTrigger className="flex items-center gap-1.5 px-3 py-1.5 h-8 rounded-full text-xs font-mono font-medium text-light-text-primary dark:text-dark-text-primary bg-light-surface-2 dark:bg-dark-surface-2 hover:bg-light-surface-3 dark:hover:bg-dark-surface-3 border border-light-border dark:border-dark-border shadow-sm transition-colors">
                <span>{selectedModel}</span>
                <ChevronDown className="w-3.5 h-3.5 opacity-60" />
              </ModelSelectorTrigger>
              <ModelSelectorContent align="start">
                <ModelSelectorList value={selectedModel} onValueChange={(val) => setSelectedModel(val)}>
                  <ModelSelectorGroup heading="Inference Models">
                    {GROQ_PROMPT_MODELS.map((m) => (
                      <ModelSelectorItem key={m.name} value={m.name}>
                        <div className="flex flex-col gap-0.5 text-left">
                          <span className="font-medium">{m.name}</span>
                          <span className="text-[10px] text-muted-foreground">{m.description}</span>
                        </div>
                      </ModelSelectorItem>
                    ))}
                  </ModelSelectorGroup>
                </ModelSelectorList>
              </ModelSelectorContent>
            </ModelSelector>

            <PromptInputSubmit />
          </PromptInputFooter>
        </PromptInput>
      </div>
    </div>
  );
}

export default AgentPage;
