import { firebaseServerConfig } from '../config/env.ts';

const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${firebaseServerConfig.projectId}/databases/${firebaseServerConfig.firestoreDatabaseId}/documents`;

interface FirestoreValue {
  stringValue?: string;
  integerValue?: string;
  booleanValue?: boolean;
  timestampValue?: string;
}

interface FirestoreDocument {
  name?: string;
  fields?: Record<string, FirestoreValue>;
}

export interface ConversationSummary {
  id: string;
  userId: string;
  title: string;
  modelId: string;
  responseStyle: string;
  messageCount: number;
  lastMessagePreview: string;
  isPinned: boolean;
  createdAt: string;
  updatedAt: string;
}

function extractId(docName?: string): string {
  if (!docName) return '';
  const segments = docName.split('/');
  return segments[segments.length - 1] || '';
}

function parseConversationDoc(doc: FirestoreDocument): ConversationSummary {
  const f = doc.fields || {};
  return {
    id: extractId(doc.name),
    userId: f.userId?.stringValue || '',
    title: f.title?.stringValue || 'Untitled conversation',
    modelId: f.modelId?.stringValue || 'gemini-4-hydrogen',
    responseStyle: f.responseStyle?.stringValue || 'balanced',
    messageCount: Number(f.messageCount?.integerValue || '0'),
    lastMessagePreview: f.lastMessagePreview?.stringValue || '',
    isPinned: Boolean(f.isPinned?.booleanValue),
    createdAt: f.createdAt?.timestampValue || '',
    updatedAt: f.updatedAt?.timestampValue || '',
  };
}

export async function listUserConversations(uid: string, token: string): Promise<ConversationSummary[]> {
  const response = await fetch(`${FIRESTORE_BASE}:runQuery`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'conversations' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'userId' },
            op: 'EQUAL',
            value: { stringValue: uid },
          },
        },
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Firestore list failed (${response.status}): ${errText.slice(0, 200)}`);
  }

  const rows = (await response.json()) as Array<{ document?: FirestoreDocument }>;
  return rows
    .filter((row) => Boolean(row.document))
    .map((row) => parseConversationDoc(row.document!))
    .sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
}

export async function deleteUserConversation(conversationId: string, token: string): Promise<void> {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(conversationId)) {
    throw new Error('Invalid conversation ID.');
  }
  const response = await fetch(`${FIRESTORE_BASE}/conversations/${encodeURIComponent(conversationId)}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok && response.status !== 404) {
    const errText = await response.text();
    throw new Error(`Firestore delete failed (${response.status}): ${errText.slice(0, 200)}`);
  }
}

export async function updateConversationTitleViaRest(
  conversationId: string,
  title: string,
  token: string
): Promise<void> {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(conversationId)) {
    throw new Error('Invalid conversation ID.');
  }
  const docPath = `projects/${firebaseServerConfig.projectId}/databases/${firebaseServerConfig.firestoreDatabaseId}/documents/conversations/${conversationId}`;
  const response = await fetch(`${FIRESTORE_BASE}:commit`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      writes: [
        {
          update: {
            name: docPath,
            fields: {
              title: { stringValue: title.trim().slice(0, 120) },
            },
          },
          updateMask: { fieldPaths: ['title'] },
          updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
        },
      ],
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Firestore update failed (${response.status}): ${errText.slice(0, 200)}`);
  }
}
