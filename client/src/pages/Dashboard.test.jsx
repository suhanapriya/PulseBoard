import { fireEvent, screen } from '@testing-library/react';
import Dashboard from './Dashboard.jsx';
import { listMonitors } from '../api/monitors.js';
import { renderPage } from '../test/render.jsx';

vi.mock('../api/monitors.js', () => ({ listMonitors: vi.fn() }));

const monitor = (fields) => ({
  id: fields.name,
  url: `https://${fields.name.toLowerCase()}.example.com`,
  intervalSec: 60,
  isPaused: false,
  status: 'up',
  lastCheckedAt: null,
  ...fields,
});

describe('Dashboard', () => {
  beforeEach(() => vi.mocked(listMonitors).mockReset());

  it('lists monitors with a summary', async () => {
    vi.mocked(listMonitors).mockResolvedValue([
      monitor({ name: 'API', status: 'up' }),
      monitor({ name: 'Web', status: 'down' }),
      monitor({ name: 'Old', status: 'up', isPaused: true }),
    ]);
    renderPage(<Dashboard />);

    expect(await screen.findByText('API')).toBeInTheDocument();
    expect(screen.getByText('Web')).toBeInTheDocument();
    expect(screen.getByText('Paused', { selector: 'span' })).toBeInTheDocument(); // the badge

    const summary = (label) => screen.getByText(label, { selector: 'dt' }).nextSibling.textContent;
    expect(summary('Monitors')).toBe('3');
    expect(summary('Up')).toBe('1');
    expect(summary('Down')).toBe('1');
    expect(summary('Paused')).toBe('1');
  });

  it('links to the public status page', async () => {
    vi.mocked(listMonitors).mockResolvedValue([]);
    renderPage(<Dashboard />);

    expect(await screen.findByRole('link', { name: '/status/alice-1a2b' })).toHaveAttribute(
      'href',
      '/status/alice-1a2b',
    );
  });

  it('shows an empty state for a new user', async () => {
    vi.mocked(listMonitors).mockResolvedValue([]);
    renderPage(<Dashboard />);

    expect(await screen.findByText('No monitors yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Add your first monitor' })).toBeInTheDocument();
  });

  it('shows an error with a retry button', async () => {
    vi.mocked(listMonitors)
      .mockRejectedValueOnce(new Error('Cannot reach the server. Is the API running?'))
      .mockResolvedValueOnce([monitor({ name: 'API' })]);
    renderPage(<Dashboard />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server');

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('API')).toBeInTheDocument();
  });
});
