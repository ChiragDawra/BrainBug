import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AxiosError, AxiosHeaders } from 'axios';

vi.mock('../services/api', async (importOriginal) => {
  const real = await importOriginal<typeof import('../services/api')>();
  return {
    ...real,
    analyzeCode: vi.fn(),
    loginRequest: vi.fn(),
    meRequest: vi.fn(),
  };
});

import * as api from '../services/api';
import { Analyze } from '../components/pages/Analyze';
import { SignIn } from '../components/pages/SignIn';
import { RequireAuth } from '../components/RequireAuth';
import { AuthProvider } from '../contexts/AuthContext';

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
});

describe('Analyze page', () => {
  it('sends the code and shows the bug, the repeat warning and the checks', async () => {
    vi.mocked(api.analyzeCode).mockResolvedValue({
      saved: true,
      id: 'b1',
      language: 'Python',
      source: 'static',
      aiError: null,
      analysis: {
        hasBug: true,
        bugType: 'Division by Zero',
        rootCause: 'Line 2: divides by len(xs).',
        recommendation: 'Guard empty input.',
        suggestedFix: 'if not xs: return 0',
      },
      repeat: { bugType: 'Division by Zero', count: 2 },
      findings: [{ rule: 'py-div-len', bugType: 'Division by Zero', severity: 'high', line: 2, message: 'Divides by len.' }],
      qualityScore: 7.6,
    });
    render(
      <MemoryRouter>
        <Analyze />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByLabelText('Code'), { target: { value: 'return sum(xs) / len(xs)' } });
    fireEvent.change(screen.getByLabelText('File path (optional)'), { target: { value: 'app/stats.py' } });
    fireEvent.click(screen.getByRole('button', { name: /analyze/i }));

    expect(await screen.findByTestId('analysis-result')).toBeInTheDocument();
    expect(api.analyzeCode).toHaveBeenCalledWith({ code: 'return sum(xs) / len(xs)', filePath: 'app/stats.py', language: undefined });
    expect(screen.getAllByText('Division by Zero').length).toBeGreaterThan(0);
    expect(screen.getByText(/2 earlier times/)).toBeInTheDocument();
    expect(screen.getByText('Saved to your bug history.')).toBeInTheDocument();
  });

  it("shows the server's error message", async () => {
    const err = new AxiosError('fail', '413', undefined, undefined, {
      status: 413,
      statusText: '',
      headers: {},
      config: { headers: new AxiosHeaders() },
      data: { error: 'Code is too long' },
    });
    vi.mocked(api.analyzeCode).mockRejectedValue(err);
    render(
      <MemoryRouter>
        <Analyze />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByLabelText('Code'), { target: { value: 'x' } });
    fireEvent.click(screen.getByRole('button', { name: /analyze/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Code is too long');
  });
});

describe('auth', () => {
  it('sends signed-out visitors to sign in', () => {
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/dashboard']}>
          <Routes>
            <Route path="/dashboard" element={<RequireAuth><p>secret</p></RequireAuth>} />
            <Route path="/signin" element={<p>sign-in page</p>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );
    expect(screen.getByText('sign-in page')).toBeInTheDocument();
    expect(screen.queryByText('secret')).not.toBeInTheDocument();
  });

  it('stores the token on sign-in and shows wrong-password errors', async () => {
    const wrong = new AxiosError('fail', '401', undefined, undefined, {
      status: 401,
      statusText: '',
      headers: {},
      config: { headers: new AxiosHeaders() },
      data: { error: 'Email or password is incorrect' },
    });
    vi.mocked(api.loginRequest).mockRejectedValueOnce(wrong).mockResolvedValueOnce({
      token: 'tok',
      user: { id: 'u1', name: 'Dev', email: 'dev@example.com' },
    });
    render(
      <AuthProvider>
        <MemoryRouter initialEntries={['/signin']}>
          <Routes>
            <Route path="/signin" element={<SignIn />} />
            <Route path="/dashboard" element={<p>dashboard</p>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'dev@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'badpassword' } });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Email or password is incorrect');

    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByText('dashboard')).toBeInTheDocument();
    await waitFor(() => expect(localStorage.getItem('brainbug.token')).toBe('tok'));
  });
});
