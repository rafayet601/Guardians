/** @jest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, createElement as mockCreateElement, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import ScreeningScreen from '../../app/adopt/screening';
import { submitScreening, uploadScreeningDoc } from '@/api/screening';
import { createAccountCacheBoundary } from '@/lib/accountCache';
import { notify } from '@/lib/dialog';
import type { AdopterScreening } from '@/types/models';

let mockUserId = 'alice';
let mockScreening: AdopterScreening | null = null;
let mockAllowSubmissions = true;
const mockRefetch = jest.fn();
const mockVerify = jest.fn();
const mockRouter = { back: jest.fn() };

jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('@/constants/screening', () => ({
  SCREENING_ID_RETENTION: 'ID photo retention policy',
  get SCREENING_SUBMISSIONS_ENABLED() {
    return mockAllowSubmissions;
  },
}));
jest.mock('@/providers/AuthProvider', () => ({ useAuth: () => ({ user: { id: mockUserId } }) }));
jest.mock('@/hooks/useScreening', () => ({
  useMyScreening: () => ({ data: mockScreening, isLoading: false, refetch: mockRefetch }),
  useSubmitScreening: () => ({ isPending: false }),
  useStartIdVerification: () => ({ mutateAsync: mockVerify }),
}));
jest.mock('@/api/screening', () => ({ submitScreening: jest.fn(), uploadScreeningDoc: jest.fn() }));
jest.mock('@/lib/dialog', () => ({
  choosePhotoSource: jest.fn(async () => 'library'),
  notify: jest.fn(),
}));
jest.mock('@/lib/pushPrompt', () => ({ requestPushPrompt: jest.fn() }));
jest.mock('expo-image-picker', () => ({
  MediaTypeOptions: { Images: 'Images' },
  launchImageLibraryAsync: jest.fn(async () => ({
    canceled: false,
    assets: [{ uri: 'file://private-id', mimeType: 'image/jpeg', base64: 'private-image' }],
  })),
}));
jest.mock('react-native', () => {
  const actual = jest.requireActual('react-native');
  return Object.create(actual, {
    StyleSheet: { value: { create: (styles: unknown) => styles } },
    View: {
      value: ({ children }: { children: ReactNode }) => mockCreateElement('div', {}, children),
    },
    Switch: {
      value: ({
        value,
        onValueChange,
        accessibilityLabel,
      }: {
        value: boolean;
        onValueChange: (value: boolean) => void;
        accessibilityLabel: string;
      }) =>
        mockCreateElement('input', {
          type: 'checkbox',
          checked: value,
          'aria-label': accessibilityLabel,
          onChange: () => onValueChange(!value),
        }),
    },
  });
});
jest.mock('@/components/ui', () => ({
  Loading: () => mockCreateElement('div', {}, 'Loading'),
  Screen: ({ children }: { children: ReactNode }) => mockCreateElement('div', {}, children),
  Card: ({ children }: { children: ReactNode }) => mockCreateElement('div', {}, children),
  Text: ({ children }: { children: ReactNode }) => mockCreateElement('div', {}, children),
  Button: ({ title, onPress }: { title: string; onPress: () => void }) =>
    mockCreateElement('button', { onClick: onPress }, title),
  Input: ({
    label,
    value,
    onChangeText,
  }: {
    label: string;
    value: string;
    onChangeText: (value: string) => void;
  }) =>
    mockCreateElement('input', {
      'aria-label': label,
      value,
      onChange: (event: { target: { value: string } }) => onChangeText(event.target.value),
    }),
}));

let root: Root;
let container: HTMLDivElement;
let client: QueryClient;
let changeAccount: ReturnType<typeof createAccountCacheBoundary>;

function renderScreen() {
  root.render(
    <QueryClientProvider client={client}>
      <ScreeningScreen />
    </QueryClientProvider>,
  );
}

function button(title: string): HTMLButtonElement {
  const found = [...container.querySelectorAll('button')].find(
    (element) => element.textContent === title,
  );
  if (!found) throw new Error(`Button not found: ${title}`);
  return found;
}

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
beforeEach(async () => {
  jest.clearAllMocks();
  mockAllowSubmissions = true;
  mockUserId = 'alice';
  mockScreening = {
    user_id: 'alice',
    full_name: 'Alice Private',
    dob: '1990-01-01',
    phone: '555-0100',
    address_line: '123 Private Street',
    city: 'Portland',
    postal: '97201',
    housing: 'own',
    household_adults: 1,
    household_children: 0,
    other_pets: false,
    hours_alone: 4,
    home_visit_consent: true,
    cruelty_attestation: true,
    status: 'pending',
    id_status: 'pending',
    id_doc_paths: ['alice/existing.jpg'],
    reasons: [],
  } as unknown as AdopterScreening;
  client = new QueryClient();
  changeAccount = createAccountCacheBoundary(client);
  changeAccount('alice');
  container = document.createElement('div');
  root = createRoot(container);
  await act(async () => renderScreen());
});
afterEach(() => {
  act(() => root.unmount());
  client.clear();
});

async function submitExistingAnswers() {
  await act(async () => {
    container.querySelector<HTMLInputElement>('[aria-label^="I consent to"]')?.click();
    button('Submit background check').click();
  });
  expect(submitScreening).toHaveBeenCalledTimes(1);
}

test.each(['approved', 'rejected'] as const)(
  'a submission returned as %s does not restart verification',
  async (status) => {
    const decided: AdopterScreening = {
      ...mockScreening!,
      status,
      id_status: status === 'approved' ? 'verified' : 'failed',
    };
    jest.mocked(submitScreening).mockResolvedValueOnce(decided);
    mockRefetch.mockResolvedValueOnce({ isSuccess: true, data: decided });
    await submitExistingAnswers();
    expect(mockVerify).not.toHaveBeenCalled();
    expect(notify).toHaveBeenCalledWith(
      expect.stringContaining(status === 'approved' ? 'Cleared' : 'Could not approve'),
      status === 'approved' ? undefined : expect.any(String),
    );
  },
);

test('a moderator decision during verification takes precedence over a stale session error', async () => {
  jest.mocked(submitScreening).mockResolvedValueOnce(mockScreening!);
  mockVerify.mockRejectedValueOnce(new Error('Screening already reviewed'));
  mockRefetch.mockResolvedValueOnce({
    isSuccess: true,
    data: { ...mockScreening, status: 'approved', id_status: 'verified', id_doc_paths: [] },
  });
  await submitExistingAnswers();
  expect(mockVerify).toHaveBeenCalledWith(['alice/existing.jpg']);
  expect(notify).toHaveBeenCalledWith(expect.stringContaining('Cleared'), undefined);
  expect(mockRouter.back).not.toHaveBeenCalled();
});

test('paused screening keeps direct links read-only and preserves current clearance', async () => {
  mockAllowSubmissions = false;
  await act(async () => renderScreen());
  expect(container.textContent).toContain('waiting for review');
  expect(container.textContent).toContain('renewals are paused');
  expect(container.textContent).not.toContain('Alice Private');
  expect(container.querySelector('input')).toBeNull();
  expect(container.textContent).not.toContain('Submit background check');
  expect(container.textContent).not.toContain('Add ID photo');

  mockScreening = {
    ...mockScreening!,
    status: 'approved',
    id_status: 'verified',
    expires_at: '2099-01-01T00:00:00Z',
    id_doc_paths: [],
  };
  await act(async () => renderScreen());
  expect(container.textContent).toContain('Cleared');
  expect(container.textContent).toContain('Valid until');
  mockScreening = { ...mockScreening, expires_at: '2001-01-01T00:00:00Z' };
  await act(async () => renderScreen());
  expect(container.textContent).toContain('clearance has expired');

  mockScreening = null;
  await act(async () => renderScreen());
  expect(container.textContent).toContain('No screening on file');
  expect(container.querySelector('input')).toBeNull();
  expect(uploadScreeningDoc).not.toHaveBeenCalled();
  expect(submitScreening).not.toHaveBeenCalled();
});

test('account changes discard locally retained legal identity and ID document selections', async () => {
  expect(container.querySelector<HTMLInputElement>('[aria-label="Full legal name"]')?.value).toBe(
    'Alice Private',
  );
  await act(async () => button('📷 Add ID photo').click());
  expect(container.textContent).toContain('1/2 added');
  await act(async () => {
    changeAccount('bob');
    mockUserId = 'bob';
    mockScreening = null;
    renderScreen();
  });
  expect(container.querySelector<HTMLInputElement>('[aria-label="Full legal name"]')?.value).toBe(
    '',
  );
  expect(container.textContent).not.toContain('1/2 added');
});

test('an ID upload finishing after an account switch cannot submit the previous person questionnaire', async () => {
  let finishUpload!: (path: string) => void;
  jest.mocked(uploadScreeningDoc).mockReturnValue(
    new Promise((resolve) => {
      finishUpload = resolve;
    }),
  );
  await act(async () => button('📷 Add ID photo').click());
  await act(async () => {
    container.querySelector<HTMLInputElement>('[aria-label^="I consent to"]')?.click();
    button('Submit background check').click();
  });
  expect(uploadScreeningDoc).toHaveBeenCalledWith(
    'alice',
    expect.objectContaining({ base64: 'private-image' }),
  );
  await act(async () => {
    changeAccount('bob');
    mockUserId = 'bob';
    mockScreening = null;
    renderScreen();
    finishUpload('alice/new-id.jpg');
  });
  expect(submitScreening).not.toHaveBeenCalled();
  expect(mockVerify).not.toHaveBeenCalled();
  expect(mockRefetch).not.toHaveBeenCalled();
  expect(mockRouter.back).not.toHaveBeenCalled();
});
