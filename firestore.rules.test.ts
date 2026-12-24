/**
 * Security rules specification test cases for VibeGlobe.
 * Documents the 12 adversarial "Dirty Dozen" checks enforced by firestore.rules.
 */

export interface RuleTestCase {
  id: number;
  name: string;
  actorUid: string | null;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'ALLOW' | 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_RULE_TESTS: RuleTestCase[] = [
  {
    id: 1,
    name: 'Cross-user profile read',
    actorUid: 'userB',
    operation: 'get',
    path: '/users/userA',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-user profile hijack on create',
    actorUid: 'userB',
    operation: 'create',
    path: '/users/userA',
    payload: { uid: 'userA', displayName: 'Hijack', country: 'US', interests: [], safeMode: true, autoRequeue: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Identity spoofing on create',
    actorUid: 'userA',
    operation: 'create',
    path: '/users/userA',
    payload: { uid: 'userB', displayName: 'Spoof', country: 'US', interests: [], safeMode: true, autoRequeue: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Ghost privilege field on create',
    actorUid: 'userA',
    operation: 'create',
    path: '/users/userA',
    payload: { uid: 'userA', displayName: 'Alex', country: 'US', interests: [], safeMode: true, autoRequeue: false, isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Ghost field on update',
    actorUid: 'userA',
    operation: 'update',
    path: '/users/userA',
    payload: { verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Immutable uid/createdAt tampering',
    actorUid: 'userA',
    operation: 'update',
    path: '/users/userA',
    payload: { uid: 'userZ', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Forged client timestamp on create',
    actorUid: 'userA',
    operation: 'create',
    path: '/users/userA',
    payload: { uid: 'userA', displayName: 'Alex', country: 'US', interests: [], safeMode: true, autoRequeue: false, createdAt: '2020-01-01T00:00:00Z', updatedAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Oversized display name or invalid country code',
    actorUid: 'userA',
    operation: 'update',
    path: '/users/userA',
    payload: { displayName: 'x'.repeat(500), country: 'XX' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Unbounded or disallowed interests array',
    actorUid: 'userA',
    operation: 'update',
    path: '/users/userA',
    payload: { interests: ['Coding', 'Music', 'Travel', 'Gaming', 'Movies', 'Books', 'Tech'] },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Cross-user block list snooping',
    actorUid: 'userB',
    operation: 'list',
    path: '/users/userA/blockedUsers',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Self-block or mismatched blockedUserId',
    actorUid: 'userA',
    operation: 'create',
    path: '/users/userA/blockedUsers/userA',
    payload: { ownerUid: 'userA', blockedUserId: 'userA', displayName: 'Me', reason: 'spam', note: '' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Poisoned path ID or oversized report note',
    actorUid: 'userA',
    operation: 'create',
    path: `/users/userA/blockedUsers/${'a'.repeat(200)}`,
    payload: { ownerUid: 'userA', blockedUserId: 'a'.repeat(200), displayName: 'Bad', reason: 'abuse', note: 'n'.repeat(1000) },
    expected: 'PERMISSION_DENIED',
  },
];
