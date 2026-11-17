import { handleChangePasswordRequest } from '../server/portalRoutes.js';

const userId = '11111111-1111-4111-8111-111111111111';
const response = () => { const value: any = { code: 200, body: null }; value.status = (code: number) => (value.code = code, value); value.json = (body: any) => (value.body = body, value); return value; };

async function main() {
  let updateCount = 0;
  let accepted = false;
  let authUserId = userId;
  const req: any = { clientUser: { id: userId, email: 'client@example.com' }, token: 'test-token', body: { currentPassword: 'current-value', newPassword: 'new-value-123' } };
  const deps: any = {
    verifyClient: { auth: { getUser: async () => ({ data: { user: { id: userId } }, error: null }) } },
    passwordVerifier: { auth: { signInWithPassword: async () => accepted ? ({ data: { user: { id: authUserId } }, error: null }) : ({ data: { user: null }, error: { message: 'invalid' } }) } },
    supabaseAdmin: { auth: { admin: { updateUserById: async () => { updateCount++; return { error: null }; } } } },
  };
  let count = 0;
  const check = (ok: boolean, label: string) => { if (!ok) throw new Error(label); count++; console.log('PASS ' + label); };
  let res = response();
  await handleChangePasswordRequest({ ...req, body: { newPassword: 'new-value-123' } }, res, deps);
  check(res.code === 400 && updateCount === 0, 'missing current password is rejected');
  res = response();
  await handleChangePasswordRequest(req, res, deps);
  check(res.code === 401 && updateCount === 0, 'incorrect current password is rejected');
  accepted = true; authUserId = '22222222-2222-4222-8222-222222222222'; res = response();
  await handleChangePasswordRequest(req, res, deps);
  check(res.code === 401 && updateCount === 0, 'credentials for a different Auth user are rejected');
  authUserId = userId; res = response();
  await handleChangePasswordRequest(req, res, deps);
  check(res.code === 200 && updateCount === 1, 'correct current password permits password update');
  res = response();
  await handleChangePasswordRequest({ ...req, body: { currentPassword: 'same', newPassword: 'same' } }, res, deps);
  check(res.code === 400 && updateCount === 1, 'new password must differ from current password');
  console.log(count + ' password-change security checks passed.');
}
main().catch((error) => { console.error(error); process.exit(1); });
