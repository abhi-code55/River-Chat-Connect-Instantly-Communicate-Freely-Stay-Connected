import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import type { ModelOptionId, ResponseStyleId } from '../config/constants';
import {
  clearConversationMessagesDoc,
  createConversationDoc,
  createMessageDoc,
  deleteAllConversationsForUser,
  deleteConversationWithMessagesDoc,
  deleteMessageDoc,
  deleteMessagesBatch,
  editUserMessageDoc,
  renameConversationDoc,
  subscribeConversationMessages,
  subscribeUserConversations,
  togglePinConversationDoc,
  updateAssistantMessageDoc,
  updateConversationActivityDoc,
  updateConversationPreferencesDoc,
} from '../services/firestoreService';
import {
  generateAutoTitle,
  streamChatCompletion,
  stripAttachmentPayloadsForPrompt,
} from '../services/apiService';
import type { ChatMessage, Conversation, PendingAttachment } from '../types/chat';
import { generateSafeId } from '../utils/format';

interface ChatContextValue {
  conversations: Conversation[];
  activeConversationId: string | null;
  activeConversation: Conversation | null;
  messages: ChatMessage[];
  activeModel: ModelOptionId;
  activeStyle: ResponseStyleId;
  isGenerating: boolean;
  isLoadingConversations: boolean;
  isLoadingMessages: boolean;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  setActiveModel: (model: ModelOptionId) => Promise<void>;
  setActiveStyle: (style: ResponseStyleId) => Promise<void>;
  createNewChat: () => void;
  selectConversation: (id: string) => void;
  sendMessage: (text: string, attachments?: PendingAttachment[]) => Promise<void>;
  stopGeneration: () => void;
  regenerateMessage: (assistantMessageId: string) => Promise<void>;
  editAndResendMessage: (userMessageId: string, newText: string) => Promise<void>;
  deleteMessage: (messageId: string) => Promise<void>;
  clearActiveConversation: () => Promise<void>;
  renameConversation: (id: string, title: string) => Promise<void>;
  togglePinConversation: (id: string, pinned: boolean) => Promise<void>;
  deleteConversation: (id: string) => Promise<void>;
  clearAllConversations: () => Promise<void>;
}

const ChatContext = createContext<ChatContextValue | null>(null);

export function ChatProvider({ children }: { children: React.ReactNode }) {
  const { user, settings, isVerified } = useAuth();
  const { addToast } = useToast();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [persistedMessages, setPersistedMessages] = useState<ChatMessage[]>([]);
  const [ephemeralMessages, setEphemeralMessages] = useState<ChatMessage[]>([]);
  const [streamingMessage, setStreamingMessage] = useState<ChatMessage | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isLoadingConversations, setIsLoadingConversations] = useState(false);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [draftModel, setDraftModel] = useState<ModelOptionId>(settings.modelId);
  const [draftStyle, setDraftStyle] = useState<ResponseStyleId>(settings.responseStyle);

  const abortControllerRef = useRef<AbortController | null>(null);
  const activeConvIdRef = useRef<string | null>(null);
  activeConvIdRef.current = activeConversationId;

  // Keep draft defaults synced with user settings when on a fresh chat
  useEffect(() => {
    if (!activeConversationId) {
      setDraftModel(settings.modelId);
      setDraftStyle(settings.responseStyle);
    }
  }, [settings.modelId, settings.responseStyle, activeConversationId]);

  // Subscribe to user conversations
  useEffect(() => {
    if (!user || !isVerified) {
      setConversations([]);
      setActiveConversationId(null);
      setPersistedMessages([]);
      setEphemeralMessages([]);
      setIsLoadingConversations(false);
      return;
    }

    setIsLoadingConversations(true);
    const unsub = subscribeUserConversations(
      user.uid,
      (list) => {
        setConversations(list);
        setIsLoadingConversations(false);
      },
      (err) => {
        setIsLoadingConversations(false);
        addToast({
          type: 'error',
          title: 'Could not sync chat history',
          description: err.message.slice(0, 140),
        });
      }
    );

    return unsub;
  }, [user, isVerified, addToast]);

  // Subscribe to messages for the active persisted conversation
  useEffect(() => {
    if (!user || !isVerified || !activeConversationId) {
      setPersistedMessages([]);
      setIsLoadingMessages(false);
      return;
    }

    setIsLoadingMessages(true);
    const unsub = subscribeConversationMessages(
      user.uid,
      activeConversationId,
      (list) => {
        setPersistedMessages(list);
        setIsLoadingMessages(false);
      },
      (err) => {
        setIsLoadingMessages(false);
        addToast({
          type: 'error',
          title: 'Could not load messages',
          description: err.message.slice(0, 140),
        });
      }
    );

    return unsub;
  }, [user, isVerified, activeConversationId, addToast]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) || null,
    [conversations, activeConversationId]
  );

  const activeModel: ModelOptionId = activeConversation?.modelId || draftModel;
  const activeStyle: ResponseStyleId = activeConversation?.responseStyle || draftStyle;

  const baseMessages = activeConversationId ? persistedMessages : ephemeralMessages;

  const messages = useMemo(() => {
    if (!streamingMessage) return baseMessages;
    const exists = baseMessages.some((m) => m.id === streamingMessage.id);
    if (exists) {
      return baseMessages.map((m) => (m.id === streamingMessage.id ? streamingMessage : m));
    }
    return [...baseMessages, streamingMessage];
  }, [baseMessages, streamingMessage]);

  const stopGeneration = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);

  const createNewChat = useCallback(() => {
    stopGeneration();
    setStreamingMessage(null);
    setActiveConversationId(null);
    setPersistedMessages([]);
    setEphemeralMessages([]);
    setDraftModel(settings.modelId);
    setDraftStyle(settings.responseStyle);
  }, [settings.modelId, settings.responseStyle, stopGeneration]);

  const selectConversation = useCallback(
    (id: string) => {
      if (id === activeConversationId) return;
      stopGeneration();
      setStreamingMessage(null);
      setEphemeralMessages([]);
      setActiveConversationId(id);
    },
    [activeConversationId, stopGeneration]
  );

  const setActiveModel = useCallback(
    async (model: ModelOptionId) => {
      setDraftModel(model);
      if (activeConversationId) {
        await updateConversationPreferencesDoc(activeConversationId, model, activeStyle);
      }
    },
    [activeConversationId, activeStyle]
  );

  const setActiveStyle = useCallback(
    async (style: ResponseStyleId) => {
      setDraftStyle(style);
      if (activeConversationId) {
        await updateConversationPreferencesDoc(activeConversationId, activeModel, style);
      }
    },
    [activeConversationId, activeModel]
  );

  const runAssistantStream = useCallback(
    async (params: {
      conversationId: string | null;
      historyForApi: Array<{
        role: 'user' | 'assistant';
        content: string;
        attachments?: ReturnType<typeof stripAttachmentPayloadsForPrompt>;
      }>;
      modelId: ModelOptionId;
      responseStyle: ResponseStyleId;
      assistantMessageId: string;
      sequence: number;
      isRegenerate?: boolean;
      newMessageCount?: number;
    }) => {
      if (!user) return;
      stopGeneration();
      const controller = new AbortController();
      abortControllerRef.current = controller;
      setIsGenerating(true);

      const initialDraft: ChatMessage = {
        id: params.assistantMessageId,
        conversationId: params.conversationId || 'ephemeral',
        userId: user.uid,
        role: 'assistant',
        content: '',
        modelId: params.modelId,
        responseStyle: params.responseStyle,
        attachments: [],
        sequence: params.sequence,
        edited: false,
        createdAt: new Date(),
        updatedAt: new Date(),
        isStreaming: true,
      };
      setStreamingMessage(initialDraft);

      let finalContent = '';
      let streamError: string | undefined;

      try {
        finalContent = await streamChatCompletion({
          messages: params.historyForApi,
          modelId: params.modelId,
          responseStyle: params.responseStyle,
          language: settings.language,
          customInstructions: settings.customInstructions,
          stream: settings.streamResponses,
          signal: controller.signal,
          onChunk: (accumulated) => {
            finalContent = accumulated;
            setStreamingMessage((prev) =>
              prev ? { ...prev, content: accumulated, isStreaming: true } : prev
            );
          },
        });
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') {
          // User pressed Stop; preserve partial content
        } else {
          streamError = err instanceof Error ? err.message : 'Unable to generate response.';
          addToast({
            type: 'error',
            title: 'AI response failed',
            description: streamError,
          });
        }
      } finally {
        abortControllerRef.current = null;
        setIsGenerating(false);
      }

      const contentToSave = finalContent.trim()
        ? finalContent
        : streamError
          ? `**Error:** ${streamError}`
          : '_Generation stopped before any output was received._';

      if (params.conversationId) {
        try {
          if (params.isRegenerate) {
            await updateAssistantMessageDoc(
              params.conversationId,
              params.assistantMessageId,
              contentToSave,
              params.modelId,
              params.responseStyle
            );
          } else {
            await createMessageDoc(user.uid, params.conversationId, {
              id: params.assistantMessageId,
              role: 'assistant',
              content: contentToSave,
              modelId: params.modelId,
              responseStyle: params.responseStyle,
              attachments: [],
              sequence: params.sequence,
            });
          }

          await updateConversationActivityDoc(params.conversationId, {
            messageCount: params.newMessageCount ?? baseMessages.length + 1,
            lastMessagePreview: contentToSave.replace(/[#*_`>\n]+/g, ' ').slice(0, 180),
          });
        } catch (err) {
          addToast({
            type: 'error',
            title: 'Could not save response',
            description: err instanceof Error ? err.message.slice(0, 120) : 'Database error.',
          });
        }
      } else {
        // Ephemeral (history off) mode
        const savedMsg: ChatMessage = {
          ...initialDraft,
          content: contentToSave,
          isStreaming: false,
          error: streamError,
          updatedAt: new Date(),
        };
        setEphemeralMessages((prev) => {
          const exists = prev.some((m) => m.id === savedMsg.id);
          return exists ? prev.map((m) => (m.id === savedMsg.id ? savedMsg : m)) : [...prev, savedMsg];
        });
      }

      setStreamingMessage(null);
    },
    [user, settings, stopGeneration, addToast, baseMessages.length]
  );

  const sendMessage = useCallback(
    async (text: string, attachments: PendingAttachment[] = []) => {
      if (!user || !isVerified) {
        addToast({
          type: 'error',
          title: 'Email verification required',
          description: 'Please verify your email address to chat with River Chat.',
        });
        return;
      }

      const trimmed = text.trim();
      if (!trimmed && attachments.length === 0) return;

      const modelId = activeModel;
      const responseStyle = activeStyle;
      const isPersisted = settings.saveHistory;
      let targetConversationId = activeConversationId;
      let isFirstMessageInChat = false;

      if (isPersisted && !targetConversationId) {
        const provisionalTitle =
          trimmed.slice(0, 60) || attachments[0]?.name || 'New conversation';
        const created = await createConversationDoc(user.uid, {
          title: provisionalTitle,
          modelId,
          responseStyle,
        });
        targetConversationId = created.id;
        setActiveConversationId(created.id);
        isFirstMessageInChat = true;
      }

      const priorMessages = activeConversationId ? persistedMessages : ephemeralMessages;
      const nextSeq =
        priorMessages.length > 0
          ? Math.max(...priorMessages.map((m) => m.sequence)) + 1
          : 1;

      const attachmentMetas = attachments.map((att) => ({
        name: att.name,
        mimeType: att.mimeType,
        size: att.size,
        kind: att.kind,
        previewDataUrl: att.previewDataUrl || '',
      }));

      const userMessageId = generateSafeId('msg');
      const userMessageObj: ChatMessage = {
        id: userMessageId,
        conversationId: targetConversationId || 'ephemeral',
        userId: user.uid,
        role: 'user',
        content: trimmed,
        modelId,
        responseStyle,
        attachments: attachmentMetas,
        sequence: nextSeq,
        edited: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      if (targetConversationId) {
        await createMessageDoc(user.uid, targetConversationId, {
          id: userMessageId,
          role: 'user',
          content: trimmed,
          modelId,
          responseStyle,
          attachments: attachmentMetas,
          sequence: nextSeq,
        });
        await updateConversationActivityDoc(targetConversationId, {
          messageCount: priorMessages.length + 1,
          lastMessagePreview: trimmed || `Attached ${attachments[0]?.name || 'file'}`,
        });

        // Auto-generate crisp AI title in the background for brand new chats
        if (isFirstMessageInChat && trimmed) {
          const convIdForTitle = targetConversationId;
          void generateAutoTitle(trimmed)
            .then((generatedTitle) => {
              if (generatedTitle) {
                return renameConversationDoc(convIdForTitle, generatedTitle);
              }
            })
            .catch(() => {
              // Keep provisional title silently
            });
        }
      } else {
        setEphemeralMessages((prev) => [...prev, userMessageObj]);
      }

      const historyForApi = [
        ...priorMessages.map((m) => ({
          role: m.role,
          content: m.content,
        })),
        {
          role: 'user' as const,
          content: trimmed,
          attachments: stripAttachmentPayloadsForPrompt(attachments),
        },
      ];

      await runAssistantStream({
        conversationId: targetConversationId,
        historyForApi,
        modelId,
        responseStyle,
        assistantMessageId: generateSafeId('msg'),
        sequence: nextSeq + 1,
        newMessageCount: priorMessages.length + 2,
      });
    },
    [
      user,
      isVerified,
      activeModel,
      activeStyle,
      settings.saveHistory,
      activeConversationId,
      persistedMessages,
      ephemeralMessages,
      addToast,
      runAssistantStream,
    ]
  );

  const regenerateMessage = useCallback(
    async (assistantMessageId: string) => {
      if (!user || isGenerating) return;
      const idx = baseMessages.findIndex((m) => m.id === assistantMessageId);
      if (idx <= 0) return;

      const target = baseMessages[idx];
      if (target.role !== 'assistant') return;

      const historyBefore = baseMessages.slice(0, idx).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      await runAssistantStream({
        conversationId: activeConversationId,
        historyForApi: historyBefore,
        modelId: activeModel,
        responseStyle: activeStyle,
        assistantMessageId: target.id,
        sequence: target.sequence,
        isRegenerate: true,
        newMessageCount: baseMessages.length,
      });
    },
    [user, isGenerating, baseMessages, activeConversationId, activeModel, activeStyle, runAssistantStream]
  );

  const editAndResendMessage = useCallback(
    async (userMessageId: string, newText: string) => {
      if (!user || isGenerating) return;
      const trimmed = newText.trim();
      if (!trimmed) return;

      const idx = baseMessages.findIndex((m) => m.id === userMessageId);
      if (idx === -1) return;

      const target = baseMessages[idx];
      if (target.role !== 'user') return;

      const subsequentMessages = baseMessages.slice(idx + 1);
      const historyBefore = baseMessages.slice(0, idx);

      if (activeConversationId) {
        await editUserMessageDoc(activeConversationId, userMessageId, trimmed);
        if (subsequentMessages.length > 0) {
          await deleteMessagesBatch(
            activeConversationId,
            subsequentMessages.map((m) => m.id)
          );
        }
        await updateConversationActivityDoc(activeConversationId, {
          messageCount: historyBefore.length + 1,
          lastMessagePreview: trimmed,
        });
      } else {
        setEphemeralMessages([
          ...historyBefore,
          { ...target, content: trimmed, edited: true, updatedAt: new Date() },
        ]);
      }

      const historyForApi = [
        ...historyBefore.map((m) => ({ role: m.role, content: m.content })),
        { role: 'user' as const, content: trimmed },
      ];

      await runAssistantStream({
        conversationId: activeConversationId,
        historyForApi,
        modelId: activeModel,
        responseStyle: activeStyle,
        assistantMessageId: generateSafeId('msg'),
        sequence: target.sequence + 1,
        newMessageCount: historyBefore.length + 2,
      });
    },
    [user, isGenerating, baseMessages, activeConversationId, activeModel, activeStyle, runAssistantStream]
  );

  const deleteMessage = useCallback(
    async (messageId: string) => {
      if (isGenerating) return;
      if (activeConversationId) {
        await deleteMessageDoc(activeConversationId, messageId);
        const remaining = persistedMessages.filter((m) => m.id !== messageId);
        const last = remaining[remaining.length - 1];
        await updateConversationActivityDoc(activeConversationId, {
          messageCount: remaining.length,
          lastMessagePreview: last?.content.slice(0, 180) || '',
        });
      } else {
        setEphemeralMessages((prev) => prev.filter((m) => m.id !== messageId));
      }
      addToast({ type: 'info', title: 'Message deleted' });
    },
    [isGenerating, activeConversationId, persistedMessages, addToast]
  );

  const clearActiveConversation = useCallback(async () => {
    stopGeneration();
    setStreamingMessage(null);
    if (user && activeConversationId) {
      await clearConversationMessagesDoc(user.uid, activeConversationId);
    } else {
      setEphemeralMessages([]);
    }
    addToast({ type: 'info', title: 'Conversation cleared' });
  }, [stopGeneration, user, activeConversationId, addToast]);

  const renameConversation = useCallback(
    async (id: string, title: string) => {
      await renameConversationDoc(id, title);
      addToast({ type: 'success', title: 'Conversation renamed' });
    },
    [addToast]
  );

  const togglePinConversation = useCallback(
    async (id: string, pinned: boolean) => {
      await togglePinConversationDoc(id, pinned);
      addToast({
        type: 'info',
        title: pinned ? 'Pinned conversation' : 'Unpinned conversation',
      });
    },
    [addToast]
  );

  const deleteConversation = useCallback(
    async (id: string) => {
      if (!user) return;
      if (activeConvIdRef.current === id) {
        stopGeneration();
        setStreamingMessage(null);
        setActiveConversationId(null);
        setPersistedMessages([]);
      }
      await deleteConversationWithMessagesDoc(user.uid, id);
      addToast({ type: 'info', title: 'Conversation deleted' });
    },
    [user, stopGeneration, addToast]
  );

  const clearAllConversations = useCallback(async () => {
    if (!user) return;
    stopGeneration();
    setStreamingMessage(null);
    setActiveConversationId(null);
    setPersistedMessages([]);
    setEphemeralMessages([]);
    await deleteAllConversationsForUser(user.uid);
    addToast({ type: 'info', title: 'All chat history cleared' });
  }, [user, stopGeneration, addToast]);

  return (
    <ChatContext.Provider
      value={{
        conversations,
        activeConversationId,
        activeConversation,
        messages,
        activeModel,
        activeStyle,
        isGenerating,
        isLoadingConversations,
        isLoadingMessages,
        searchQuery,
        setSearchQuery,
        setActiveModel,
        setActiveStyle,
        createNewChat,
        selectConversation,
        sendMessage,
        stopGeneration,
        regenerateMessage,
        editAndResendMessage,
        deleteMessage,
        clearActiveConversation,
        renameConversation,
        togglePinConversation,
        deleteConversation,
        clearAllConversations,
      }}
    >
      {children}
    </ChatContext.Provider>
  );
}

export function useChat(): ChatContextValue {
  const ctx = useContext(ChatContext);
  if (!ctx) {
    throw new Error('useChat must be used within a ChatProvider');
  }
  return ctx;
}
