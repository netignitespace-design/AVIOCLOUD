import { handlePortalLoginRequest } from '../server/portalRoutes.js';

const response = () => {
  const value: any = { code: 200, body: null };
  value.status = (code: number) => (value.code = code, value);
  value.json = (body: any) => (value.body = body, value);
  return value;
};

async function main() {
  let signInCalls = 0;
  const session = {
    access_token: 'access-token-test',
    refresh_token: 'refresh-token-test',
    expires_at: 1999999999,
    expires_in: 3600,
    token_type: 'bearer',
  };
  const authClient = {
    auth: {
      signInWithPassword: async ({ email, password }: any) => {
        signInCalls++;
        if (email !== 'person@example.com' || password !== 'correct-password') {
          return { data: { user: null, session: null }, error: { message: 'Invalid login credentials' } };
        }
        return { data: { user: { id: 'auth-user-id', email }, session }, error: null };
      },
    },
  };
  const profile = { id: 'auth-user-id', role: 'client', availableRoles: ['client', 'affiliate'] };
  const deps = { authClient, profileResolver: async () => profile } as any;
  let passed = 0;
  const check = (ok: boolean, label: string) => {
    if (!ok) throw new Error(label);
    passed++;
    console.log('PASS ' + label);
  };

  let res = response();
  await handlePortalLoginRequest({ body: {} } as any, res, deps);
  check(res.code === 400 && signInCalls === 0, 'missing credentials are rejected before Auth');

  res = response();
  await handlePortalLoginRequest({ body: { email: 'person@example.com', password: 'wrong-password' } } as any, res, deps);
  check(res.code === 401 && res.body.error === 'Invalid email address or password.', 'invalid credentials return a generic error');

  res = response();
  await handlePortalLoginRequest({ body: { email: ' Person@Example.com ', password: 'correct-password' } } as any, res, deps);
  check(res.code === 200 && res.body.user === profile, 'valid credentials return the authoritative profile');
  check(res.body.session.access_token === session.access_token, 'access token is returned for browser session hydration');
  check(res.body.session.refresh_token === session.refresh_token, 'refresh token is returned for persistent session refresh');
  check(!('token' in res.body), 'legacy access-token-only response is not emitted');

  const unconfirmedClient = {
    auth: { signInWithPassword: async () => ({ data: { user: null, session: null }, error: { message: 'Email not confirmed' } }) },
  };
  res = response();
  await handlePortalLoginRequest({ body: { email: 'person@example.com', password: 'correct-password' } } as any, res, { authClient: unconfirmedClient, profileResolver: async () => profile } as any);
  check(res.code === 401 && res.body.error === 'Invalid email address or password.', 'unconfirmed accounts do not reveal account existence');

  console.log(passed + ' protected-login checks passed.');
}
main().catch((error) => { console.error(error); process.exit(1); });
