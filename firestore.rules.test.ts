/**
 * Security Rule Verification Spec (Phase 0 Red Team Suite)
 * Documents the 12 Dirty Dozen assertions enforced by firestore.rules.
 */
export const DIRTY_DOZEN_ASSERTIONS = [
  { id: 1, path: '/users/u1', op: 'get', auth: null, expected: 'PERMISSION_DENIED' },
  { id: 2, path: '/users/victim/private/info', op: 'get', auth: { uid: 'attacker', email_verified: true }, expected: 'PERMISSION_DENIED' },
  { id: 3, path: '/users/u1', op: 'create', auth: { uid: 'u1', email_verified: false }, expected: 'PERMISSION_DENIED' },
  { id: 4, path: '/users/u1/alerts/a1', op: 'create', auth: { uid: 'u1', email_verified: true }, payload: { ownerId: 'victim' }, expected: 'PERMISSION_DENIED' },
  { id: 5, path: '/users/u1', op: 'update', auth: { uid: 'u1', email_verified: true }, payload: { ghostAdmin: true }, expected: 'PERMISSION_DENIED' },
  { id: 6, path: `/users/u1/holdings/${'x'.repeat(250)}`, op: 'create', auth: { uid: 'u1', email_verified: true }, expected: 'PERMISSION_DENIED' },
  { id: 7, path: '/users/u1', op: 'update', auth: { uid: 'u1', email_verified: true }, payload: { watchlistIdsSize: 31 }, expected: 'PERMISSION_DENIED' },
  { id: 8, path: '/orders/ord1', op: 'create', auth: { uid: 'u1', email_verified: true }, payload: { createdAt: 'client_fake_ts' }, expected: 'PERMISSION_DENIED' },
  { id: 9, path: '/orders', op: 'list', auth: { uid: 'u1', email_verified: true }, query: 'unfiltered', expected: 'PERMISSION_DENIED' },
  { id: 10, path: '/orders/ord1', op: 'update', auth: { uid: 'u1', email_verified: true }, payload: { status: 'refunded' }, expected: 'PERMISSION_DENIED' },
  { id: 11, path: '/admins/attacker', op: 'create', auth: { uid: 'attacker', email_verified: true }, expected: 'PERMISSION_DENIED' },
  { id: 12, path: '/users/u1', op: 'update', auth: { uid: 'u1', email_verified: true }, payload: { isPro: true, plan: 'pro' }, note: 'Rejected without atomic order write', expected: 'PERMISSION_DENIED' },
] as const;
