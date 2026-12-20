/**
 * Security rules specification matrix for StockBook Firestore rules.
 * Mirrors the Dirty Dozen payloads in security_spec.md.
 */

export interface RulesTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED' | 'ALLOW';
}

export const DIRTY_DOZEN_CASES: RulesTestCase[] = [
  {
    id: 1,
    name: 'Cross-user read on profile',
    operation: 'get',
    path: '/users/userA',
    auth: { uid: 'userB', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'List users scraping',
    operation: 'list',
    path: '/users',
    auth: { uid: 'userA', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Unverified email write',
    operation: 'create',
    path: '/users/userA/dailyCounts/2026-12-19',
    auth: { uid: 'userA', email_verified: false },
    payload: { ownerId: 'userA', dateKey: '2026-12-19', grandTotal: 10 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Owner spoofing on create',
    operation: 'create',
    path: '/users/userA/dailyCounts/2026-12-19',
    auth: { uid: 'userA', email_verified: true },
    payload: { ownerId: 'userB', dateKey: '2026-12-19', grandTotal: 10 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow field on create',
    operation: 'create',
    path: '/users/userA/dailyCounts/2026-12-19',
    auth: { uid: 'userA', email_verified: true },
    payload: { ownerId: 'userA', dateKey: '2026-12-19', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Shadow field on update',
    operation: 'update',
    path: '/users/userA/dailyCounts/2026-12-19',
    auth: { uid: 'userA', email_verified: true },
    payload: { isVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Immutable field tampering',
    operation: 'update',
    path: '/users/userA/dailyCounts/2026-12-19',
    auth: { uid: 'userA', email_verified: true },
    payload: { ownerId: 'userB', dateKey: '2026-12-20' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Client-forged timestamp',
    operation: 'create',
    path: '/users/userA/dailyCounts/2026-12-19',
    auth: { uid: 'userA', email_verified: true },
    payload: { ownerId: 'userA', dateKey: '2026-12-19', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Malformed dateKey ID poisoning',
    operation: 'create',
    path: '/users/userA/dailyCounts/' + 'a'.repeat(150),
    auth: { uid: 'userA', email_verified: true },
    payload: { ownerId: 'userA' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Unbounded array flooding',
    operation: 'create',
    path: '/users/userA/dailyCounts/2026-12-19',
    auth: { uid: 'userA', email_verified: true },
    payload: { ownerId: 'userA', odItems: Array.from({ length: 41 }, (_, i) => ({ id: String(i) })) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Oversized notes string',
    operation: 'update',
    path: '/users/userA/dailyCounts/2026-12-19',
    auth: { uid: 'userA', email_verified: true },
    payload: { notes: 'x'.repeat(501) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Type poisoning on grandTotal',
    operation: 'update',
    path: '/users/userA/dailyCounts/2026-12-19',
    auth: { uid: 'userA', email_verified: true },
    payload: { grandTotal: -5 },
    expected: 'PERMISSION_DENIED',
  },
];
