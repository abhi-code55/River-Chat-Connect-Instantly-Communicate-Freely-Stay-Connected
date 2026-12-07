import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../config/firebase';
import {
  BLUEPRINT_LIMITS,
  DEFAULT_USER_SETTINGS,
  type ModelOptionId,
  type ResponseStyleId,
  type ThemePreference,
} from '../config/constants';
import type {
  AttachmentMeta,
  ChatMessage,
  Conversation,
  UserProfile,
  UserSettings,
} from '../types/chat';
import { generateSafeId } from '../utils/format';

function toDate(val: unknown): Date | null {
  if (val instanceof Timestamp) return val.toDate();
  if (val instanceof Date) return val;
  return null;
}

function clampString(val: string | undefined | null, max: number): string {
  return (val || '').trim().slice(0, max);
}

function sanitizeAttachmentsForFirestore(attachments: AttachmentMeta[]): AttachmentMeta[] {
  return attachments.slice(0, BLUEPRINT_LIMITS.MAX_ATTACHMENTS).map((att) => ({
    name: clampString(att.name, 120) || 'attachment',
    mimeType: clampString(att.mimeType, 80) || 'application/octet-stream',
    size: Math.max(0, Math.floor(Number(att.size) || 0)),
    kind: att.kind === 'image' ? 'image' : att.kind === 'pdf' ? 'pdf' : 'text',
    previewDataUrl:
      typeof att.previewDataUrl === 'string' && att.previewDataUrl.length <= 24000
        ? att.previewDataUrl
        : '',
  }));
}

export async function ensureUserDocuments(user: User): Promise<{
  profile: UserProfile;
  settings: UserSettings;
}> {
  const userPath = `users/${user.uid}`;
  const settingsPath = `userSettings/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  const settingsRef = doc(db, 'userSettings', user.uid);

  let profileSnap;
  try {
    profileSnap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }

  let profile: UserProfile;
  if (!profileSnap.exists()) {
    const safeName =
      clampString(user.displayName, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX) ||
      clampString(user.email?.split('@')[0], BLUEPRINT_LIMITS.DISPLAY_NAME_MAX) ||
      'River User';
    const safeEmail = clampString(user.email, 254) || 'user@riverchat.local';
    const safePhoto = clampString(user.photoURL, BLUEPRINT_LIMITS.PHOTO_URL_MAX);

    const payload = {
      uid: user.uid,
      email: safeEmail,
      displayName: safeName,
      photoURL: safePhoto,
      bio: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(userRef, payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, userPath);
    }
    profile = {
      uid: user.uid,
      email: safeEmail,
      displayName: safeName,
      photoURL: safePhoto,
      bio: '',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } else {
    const data = profileSnap.data();
    profile = {
      uid: String(data.uid || user.uid),
      email: String(data.email || user.email || ''),
      displayName: String(data.displayName || user.displayName || 'River User'),
      photoURL: String(data.photoURL || ''),
      bio: String(data.bio || ''),
      createdAt: toDate(data.createdAt),
      updatedAt: toDate(data.updatedAt),
    };
  }

  let settingsSnap;
  try {
    settingsSnap = await getDoc(settingsRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, settingsPath);
  }

  let settings: UserSettings;
  if (!settingsSnap.exists()) {
    const storedTheme = localStorage.getItem('nexa_theme') as ThemePreference | null;
    const initialTheme: ThemePreference =
      storedTheme === 'light' || storedTheme === 'dark' || storedTheme === 'system'
        ? storedTheme
        : DEFAULT_USER_SETTINGS.theme;

    const payload = {
      userId: user.uid,
      theme: initialTheme,
      language: DEFAULT_USER_SETTINGS.language,
      responseStyle: DEFAULT_USER_SETTINGS.responseStyle,
      modelId: DEFAULT_USER_SETTINGS.modelId,
      enterToSend: DEFAULT_USER_SETTINGS.enterToSend,
      saveHistory: DEFAULT_USER_SETTINGS.saveHistory,
      streamResponses: DEFAULT_USER_SETTINGS.streamResponses,
      customInstructions: DEFAULT_USER_SETTINGS.customInstructions,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(settingsRef, payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, settingsPath);
    }
    settings = {
      ...DEFAULT_USER_SETTINGS,
      userId: user.uid,
      theme: initialTheme,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } else {
    const data = settingsSnap.data();
    settings = {
      userId: String(data.userId || user.uid),
      theme: (data.theme as ThemePreference) || 'system',
      language: String(data.language || 'English'),
      responseStyle: (data.responseStyle as ResponseStyleId) || 'balanced',
      modelId: (data.modelId as ModelOptionId) || 'gemini-4-hydrogen',
      enterToSend: Boolean(data.enterToSend ?? true),
      saveHistory: Boolean(data.saveHistory ?? true),
      streamResponses: Boolean(data.streamResponses ?? true),
      customInstructions: String(data.customInstructions || ''),
      createdAt: toDate(data.createdAt),
      updatedAt: toDate(data.updatedAt),
    };
  }

  return { profile, settings };
}

export async function updateUserProfileDoc(
  uid: string,
  updates: { displayName?: string; photoURL?: string; bio?: string }
): Promise<void> {
  const path = `users/${uid}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (updates.displayName !== undefined) {
    payload.displayName =
      clampString(updates.displayName, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX) || 'River User';
  }
  if (updates.photoURL !== undefined) {
    payload.photoURL = clampString(updates.photoURL, BLUEPRINT_LIMITS.PHOTO_URL_MAX);
  }
  if (updates.bio !== undefined) {
    payload.bio = clampString(updates.bio, BLUEPRINT_LIMITS.BIO_MAX);
  }

  try {
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateUserSettingsDoc(
  uid: string,
  updates: Partial<
    Pick<
      UserSettings,
      | 'theme'
      | 'language'
      | 'responseStyle'
      | 'modelId'
      | 'enterToSend'
      | 'saveHistory'
      | 'streamResponses'
      | 'customInstructions'
    >
  >
): Promise<void> {
  const path = `userSettings/${uid}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (updates.theme !== undefined) payload.theme = updates.theme;
  if (updates.language !== undefined) {
    payload.language = clampString(updates.language, BLUEPRINT_LIMITS.LANGUAGE_MAX) || 'English';
  }
  if (updates.responseStyle !== undefined) payload.responseStyle = updates.responseStyle;
  if (updates.modelId !== undefined) payload.modelId = updates.modelId;
  if (updates.enterToSend !== undefined) payload.enterToSend = Boolean(updates.enterToSend);
  if (updates.saveHistory !== undefined) payload.saveHistory = Boolean(updates.saveHistory);
  if (updates.streamResponses !== undefined) payload.streamResponses = Boolean(updates.streamResponses);
  if (updates.customInstructions !== undefined) {
    payload.customInstructions = clampString(
      updates.customInstructions,
      BLUEPRINT_LIMITS.CUSTOM_INSTRUCTIONS_MAX
    );
  }

  try {
    await updateDoc(doc(db, 'userSettings', uid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export function subscribeUserConversations(
  uid: string,
  onData: (conversations: Conversation[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(collection(db, 'conversations'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: Conversation[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          userId: String(d.userId || uid),
          title: String(d.title || 'New conversation'),
          modelId: (d.modelId as ModelOptionId) || 'gemini-4-hydrogen',
          responseStyle: (d.responseStyle as ResponseStyleId) || 'balanced',
          messageCount: Number(d.messageCount || 0),
          lastMessagePreview: String(d.lastMessagePreview || ''),
          isPinned: Boolean(d.isPinned),
          createdAt: toDate(d.createdAt),
          updatedAt: toDate(d.updatedAt),
        };
      });

      list.sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        const aTime = a.updatedAt?.getTime() ?? a.createdAt?.getTime() ?? 0;
        const bTime = b.updatedAt?.getTime() ?? b.createdAt?.getTime() ?? 0;
        return bTime - aTime;
      });
      onData(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'conversations');
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeConversationMessages(
  uid: string,
  conversationId: string,
  onData: (messages: ChatMessage[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = `conversations/${conversationId}/messages`;
  const q = query(collection(db, 'conversations', conversationId, 'messages'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: ChatMessage[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          conversationId: String(d.conversationId || conversationId),
          userId: String(d.userId || uid),
          role: d.role === 'assistant' ? 'assistant' : 'user',
          content: String(d.content || ''),
          modelId: String(d.modelId || ''),
          responseStyle: String(d.responseStyle || ''),
          attachments: Array.isArray(d.attachments) ? (d.attachments as AttachmentMeta[]) : [],
          sequence: Number(d.sequence || 0),
          edited: Boolean(d.edited),
          createdAt: toDate(d.createdAt),
          updatedAt: toDate(d.updatedAt),
        };
      });

      list.sort((a, b) => {
        if (a.sequence !== b.sequence) return a.sequence - b.sequence;
        const aTime = a.createdAt?.getTime() ?? 0;
        const bTime = b.createdAt?.getTime() ?? 0;
        return aTime - bTime;
      });
      onData(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createConversationDoc(
  uid: string,
  params: { title: string; modelId: ModelOptionId; responseStyle: ResponseStyleId }
): Promise<Conversation> {
  const id = generateSafeId('conv');
  const path = `conversations/${id}`;
  const safeTitle =
    clampString(params.title, BLUEPRINT_LIMITS.CONVERSATION_TITLE_MAX) || 'New conversation';

  try {
    await setDoc(doc(db, 'conversations', id), {
      userId: uid,
      title: safeTitle,
      modelId: params.modelId,
      responseStyle: params.responseStyle,
      messageCount: 0,
      lastMessagePreview: '',
      isPinned: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }

  return {
    id,
    userId: uid,
    title: safeTitle,
    modelId: params.modelId,
    responseStyle: params.responseStyle,
    messageCount: 0,
    lastMessagePreview: '',
    isPinned: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

export async function renameConversationDoc(conversationId: string, title: string): Promise<void> {
  const path = `conversations/${conversationId}`;
  const safeTitle = clampString(title, BLUEPRINT_LIMITS.CONVERSATION_TITLE_MAX) || 'Untitled chat';
  try {
    await updateDoc(doc(db, 'conversations', conversationId), {
      title: safeTitle,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function togglePinConversationDoc(
  conversationId: string,
  isPinned: boolean
): Promise<void> {
  const path = `conversations/${conversationId}`;
  try {
    await updateDoc(doc(db, 'conversations', conversationId), {
      isPinned: Boolean(isPinned),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateConversationPreferencesDoc(
  conversationId: string,
  modelId: ModelOptionId,
  responseStyle: ResponseStyleId
): Promise<void> {
  const path = `conversations/${conversationId}`;
  try {
    await updateDoc(doc(db, 'conversations', conversationId), {
      modelId,
      responseStyle,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateConversationActivityDoc(
  conversationId: string,
  params: { title?: string; messageCount: number; lastMessagePreview: string }
): Promise<void> {
  const path = `conversations/${conversationId}`;
  const payload: Record<string, unknown> = {
    messageCount: Math.max(0, Math.min(10000, Math.floor(params.messageCount))),
    lastMessagePreview: clampString(
      params.lastMessagePreview.replace(/\s+/g, ' '),
      BLUEPRINT_LIMITS.MESSAGE_PREVIEW_MAX
    ),
    updatedAt: serverTimestamp(),
  };
  if (params.title !== undefined) {
    payload.title =
      clampString(params.title, BLUEPRINT_LIMITS.CONVERSATION_TITLE_MAX) || 'New conversation';
  }
  try {
    await updateDoc(doc(db, 'conversations', conversationId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function createMessageDoc(
  uid: string,
  conversationId: string,
  params: {
    id?: string;
    role: 'user' | 'assistant';
    content: string;
    modelId: string;
    responseStyle: string;
    attachments?: AttachmentMeta[];
    sequence: number;
  }
): Promise<string> {
  const msgId = params.id || generateSafeId('msg');
  const path = `conversations/${conversationId}/messages/${msgId}`;
  const safeContent = (params.content || '').slice(0, BLUEPRINT_LIMITS.MESSAGE_CONTENT_MAX);

  try {
    await setDoc(doc(db, 'conversations', conversationId, 'messages', msgId), {
      conversationId,
      userId: uid,
      role: params.role,
      content: safeContent,
      modelId: clampString(params.modelId, 64),
      responseStyle: clampString(params.responseStyle, 24),
      attachments: sanitizeAttachmentsForFirestore(params.attachments || []),
      sequence: Math.max(0, Math.min(100000, Math.floor(params.sequence))),
      edited: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }

  return msgId;
}

export async function editUserMessageDoc(
  conversationId: string,
  messageId: string,
  content: string
): Promise<void> {
  const path = `conversations/${conversationId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'conversations', conversationId, 'messages', messageId), {
      content: content.slice(0, BLUEPRINT_LIMITS.MESSAGE_CONTENT_MAX),
      edited: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateAssistantMessageDoc(
  conversationId: string,
  messageId: string,
  content: string,
  modelId: string,
  responseStyle: string
): Promise<void> {
  const path = `conversations/${conversationId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'conversations', conversationId, 'messages', messageId), {
      content: content.slice(0, BLUEPRINT_LIMITS.MESSAGE_CONTENT_MAX),
      modelId: clampString(modelId, 64),
      responseStyle: clampString(responseStyle, 24),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteMessageDoc(conversationId: string, messageId: string): Promise<void> {
  const path = `conversations/${conversationId}/messages/${messageId}`;
  try {
    await deleteDoc(doc(db, 'conversations', conversationId, 'messages', messageId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function deleteMessagesBatch(
  conversationId: string,
  messageIds: string[]
): Promise<void> {
  if (messageIds.length === 0) return;
  const path = `conversations/${conversationId}/messages`;
  try {
    for (let i = 0; i < messageIds.length; i += 400) {
      const batch = writeBatch(db);
      for (const id of messageIds.slice(i, i + 400)) {
        batch.delete(doc(db, 'conversations', conversationId, 'messages', id));
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function clearConversationMessagesDoc(
  uid: string,
  conversationId: string
): Promise<void> {
  const path = `conversations/${conversationId}/messages`;
  try {
    const q = query(
      collection(db, 'conversations', conversationId, 'messages'),
      where('userId', '==', uid)
    );
    const snap = await getDocs(q);
    await deleteMessagesBatch(
      conversationId,
      snap.docs.map((d) => d.id)
    );
    await updateConversationActivityDoc(conversationId, {
      title: 'New conversation',
      messageCount: 0,
      lastMessagePreview: '',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function deleteConversationWithMessagesDoc(
  uid: string,
  conversationId: string
): Promise<void> {
  const msgPath = `conversations/${conversationId}/messages`;
  const convPath = `conversations/${conversationId}`;
  try {
    const q = query(
      collection(db, 'conversations', conversationId, 'messages'),
      where('userId', '==', uid)
    );
    const snap = await getDocs(q);
    await deleteMessagesBatch(
      conversationId,
      snap.docs.map((d) => d.id)
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, msgPath);
  }

  try {
    await deleteDoc(doc(db, 'conversations', conversationId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, convPath);
  }
}

export async function deleteAllConversationsForUser(uid: string): Promise<void> {
  const q = query(collection(db, 'conversations'), where('userId', '==', uid));
  let snap;
  try {
    snap = await getDocs(q);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'conversations');
  }
  for (const convDoc of snap.docs) {
    await deleteConversationWithMessagesDoc(uid, convDoc.id);
  }
}

export async function deleteAllUserDocuments(uid: string): Promise<void> {
  await deleteAllConversationsForUser(uid);
  try {
    await deleteDoc(doc(db, 'userSettings', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `userSettings/${uid}`);
  }
  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
  }
}

export async function exportUserConversationsJson(uid: string): Promise<string> {
  const q = query(collection(db, 'conversations'), where('userId', '==', uid));
  let convSnap;
  try {
    convSnap = await getDocs(q);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'conversations');
  }

  const exported: Array<Record<string, unknown>> = [];
  for (const cDoc of convSnap.docs) {
    const cData = cDoc.data();
    const mQ = query(
      collection(db, 'conversations', cDoc.id, 'messages'),
      where('userId', '==', uid)
    );
    let mSnap;
    try {
      mSnap = await getDocs(mQ);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `conversations/${cDoc.id}/messages`);
    }

    const messages = mSnap.docs
      .map((m) => {
        const md = m.data();
        return {
          id: m.id,
          role: md.role,
          content: md.content,
          modelId: md.modelId,
          responseStyle: md.responseStyle,
          sequence: md.sequence,
          createdAt: toDate(md.createdAt)?.toISOString() || null,
        };
      })
      .sort((a, b) => Number(a.sequence) - Number(b.sequence));

    exported.push({
      id: cDoc.id,
      title: cData.title,
      modelId: cData.modelId,
      responseStyle: cData.responseStyle,
      isPinned: cData.isPinned,
      createdAt: toDate(cData.createdAt)?.toISOString() || null,
      updatedAt: toDate(cData.updatedAt)?.toISOString() || null,
      messages,
    });
  }

  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      application: 'River Chat',
      conversations: exported,
    },
    null,
    2
  );
}
