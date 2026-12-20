// @vitest-environment jsdom
/*
 * Where each user lands after signing in, through the real AuthProvider, RequireAuth and
 * Login. Only Firebase and the /me call are stubbed.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const fake = vi.hoisted(() => ({ user: null, notify: null, meError: null }));

const PROFILES = {
  'a@one.test': { role: 'admin', tenant_id: 'one', is_demo: false },
  'b@two.test': { role: 'editor', tenant_id: 'two', is_demo: false },
  'demo@demo.test': { role: 'editor', tenant_id: 'demo', is_demo: true },
};

vi.mock('../firebase', () => ({ auth: {}, isFirebaseConfigured: true }));
vi.mock('firebase/auth', () => {
  const setUser = async (user) => {
    fake.user = user;
    await fake.notify?.(user);
  };
  return {
    onAuthStateChanged: (_auth, callback) => {
      fake.notify = callback;
      callback(fake.user);
      return () => {
        fake.notify = null;
      };
    },
    signInWithEmailAndPassword: (_auth, email) => setUser({ uid: `uid-${email}`, email }),
    signOut: () => setUser(null),
    sendPasswordResetEmail: vi.fn(),
  };
});
vi.mock('../api/client', () => ({
  authApi: {
    me: async () => {
      if (fake.meError) throw fake.meError;
      return { data: { email: fake.user.email, ...PROFILES[fake.user.email] } };
    },
  },
}));

const JOB_URL = '/jobs/job-1?tab=candidates';
let location;

async function openApp(url, { signedInAs, demoButton = false } = {}) {
  vi.stubEnv('VITE_DEMO_EMAIL', demoButton ? 'demo@demo.test' : '');
  vi.stubEnv('VITE_DEMO_PASSWORD', demoButton ? 'secret' : '');
  vi.resetModules(); // Login reads the demo env values when it loads
  const { AuthProvider, useAuth } = await import('./AuthContext');
  const { default: RequireAuth } = await import('./RequireAuth');
  const { default: Login } = await import('../pages/Login');

  function TrackLocation() {
    location = useLocation();
    return null;
  }
  function Page() {
    return <button onClick={useAuth().logout}>sign out</button>;
  }

  fake.user = signedInAs ? { uid: `uid-${signedInAs}`, email: signedInAs } : null;
  render(
    <MemoryRouter initialEntries={[url]}>
      <TrackLocation />
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route element={<RequireAuth />}>
            <Route path="/" element={<Page />} />
            <Route path="/jobs/:jobId" element={<Page />} />
          </Route>
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

const currentUrl = () => location.pathname + location.search;
const expectLoginPage = () => waitFor(() => expect(currentUrl()).toBe('/login'));

async function signOutFromPage() {
  fireEvent.click(await screen.findByText('sign out'));
  await expectLoginPage();
}

async function signInAs(email) {
  await waitFor(() => expect(document.querySelector('button[type="submit"]').disabled).toBe(false));
  fireEvent.change(document.querySelector('input[type="email"]'), { target: { value: email } });
  fireEvent.change(document.querySelector('input[type="password"]'), { target: { value: 'secret' } });
  fireEvent.submit(document.querySelector('form'));
  await screen.findByText('sign out'); // a protected page is showing
}

beforeEach(() => {
  fake.user = null;
  fake.notify = null;
  fake.meError = null;
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

test('the same user returns to the page they were on', async () => {
  await openApp(JOB_URL, { signedInAs: 'a@one.test' });
  await signOutFromPage();
  await signInAs('a@one.test');
  expect(currentUrl()).toBe(JOB_URL);
});

test("another user lands on home, not on the previous user's page", async () => {
  await openApp(JOB_URL, { signedInAs: 'a@one.test' });
  await signOutFromPage();
  await signInAs('b@two.test');
  expect(currentUrl()).toBe('/');
});

test('the demo button lands on home', async () => {
  await openApp(JOB_URL, { signedInAs: 'a@one.test', demoButton: true });
  await signOutFromPage();
  fireEvent.click(screen.getByRole('button', { name: /הדגמה/ }));
  await screen.findByText('sign out');
  expect(currentUrl()).toBe('/');
});

test('another user lands on home when the server signed the previous one out', async () => {
  fake.meError = new Error('server unreachable');
  await openApp(JOB_URL, { signedInAs: 'a@one.test' });
  await expectLoginPage();
  fake.meError = null;
  await signInAs('b@two.test');
  expect(currentUrl()).toBe('/');
});

test('a link opened while signed out still opens after signing in', async () => {
  await openApp(JOB_URL);
  await expectLoginPage();
  await signInAs('b@two.test');
  expect(currentUrl()).toBe(JOB_URL);
});

test('the demo lands on home even from a link opened while signed out', async () => {
  await openApp(JOB_URL);
  await expectLoginPage();
  await signInAs('demo@demo.test');
  expect(currentUrl()).toBe('/');
});
