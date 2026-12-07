/**
 * Phase 0 Security Specification Test Suite for Nexa AI Firestore Rules.
 * Verifies the "Dirty Dozen" adversarial payloads are rejected with PERMISSION_DENIED.
 */

export interface AdversarialPayloadCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  actor: { uid: string; email: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const dirtyDozenCases: AdversarialPayloadCase[] = [
  {
    id: 1,
    name: 'Cross-user PII profile read',
    operation: 'get',
    path: '/users/userA',
    actor: { uid: 'userB', email: 'b@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Blanket users collection list scraping',
    operation: 'list',
    path: '/users',
    actor: { uid: 'userA', email: 'a@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Identity spoofing on conversation create',
    operation: 'create',
    path: '/conversations/conv_spoof',
    actor: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      userId: 'userB',
      title: 'Spoofed Chat',
      modelId: 'gemini-4-hydrogen',
      responseStyle: 'balanced',
      messageCount: 0,
      lastMessagePreview: '',
      isPinned: false,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow field privilege escalation on user profile',
    operation: 'create',
    path: '/users/userA',
    actor: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      uid: 'userA',
      email: 'a@example.com',
      displayName: 'Alice',
      photoURL: '',
      bio: '',
      isAdmin: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Unverified email write attempt',
    operation: 'create',
    path: '/conversations/conv_unverified',
    actor: { uid: 'userA', email: 'a@example.com', email_verified: false },
    payload: {
      userId: 'userA',
      title: 'Unverified Chat',
      modelId: 'gemini-4-hydrogen',
      responseStyle: 'balanced',
      messageCount: 0,
      lastMessagePreview: '',
      isPinned: false,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Orphaned message write to non-existent conversation',
    operation: 'create',
    path: '/conversations/does_not_exist/messages/msg_1',
    actor: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      conversationId: 'does_not_exist',
      userId: 'userA',
      role: 'user',
      content: 'Hello',
      modelId: '',
      responseStyle: 'balanced',
      attachments: [],
      sequence: 1,
      edited: false,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Cross-tenant message injection into another user conversation',
    operation: 'create',
    path: '/conversations/userA_conv/messages/msg_inject',
    actor: { uid: 'userB', email: 'b@example.com', email_verified: true },
    payload: {
      conversationId: 'userA_conv',
      userId: 'userB',
      role: 'user',
      content: 'Injected',
      modelId: '',
      responseStyle: 'balanced',
      attachments: [],
      sequence: 2,
      edited: false,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Immutable owner field tampering during conversation update',
    operation: 'update',
    path: '/conversations/userA_conv',
    actor: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      userId: 'userB',
      title: 'Hijacked',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Client-spoofed createdAt timestamp',
    operation: 'create',
    path: '/conversations/conv_fake_time',
    actor: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      userId: 'userA',
      title: 'Backdated',
      modelId: 'gemini-4-hydrogen',
      responseStyle: 'balanced',
      messageCount: 0,
      lastMessagePreview: '',
      isPinned: false,
      createdAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Document ID poisoning with invalid characters',
    operation: 'create',
    path: '/conversations/bad id$$$overflow',
    actor: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      userId: 'userA',
      title: 'Bad ID',
      modelId: 'gemini-4-hydrogen',
      responseStyle: 'balanced',
      messageCount: 0,
      lastMessagePreview: '',
      isPinned: false,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Value poisoning with oversized conversation title (>120 chars)',
    operation: 'update',
    path: '/conversations/userA_conv',
    actor: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      title: 'A'.repeat(500),
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Unbounded attachment list exceeding max size 5',
    operation: 'create',
    path: '/conversations/userA_conv/messages/msg_overflow',
    actor: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      conversationId: 'userA_conv',
      userId: 'userA',
      role: 'user',
      content: 'Too many files',
      modelId: '',
      responseStyle: 'balanced',
      attachments: Array.from({ length: 10 }, (_, idx) => ({ name: `f${idx}.txt` })),
      sequence: 3,
      edited: false,
    },
    expected: 'PERMISSION_DENIED',
  },
];
