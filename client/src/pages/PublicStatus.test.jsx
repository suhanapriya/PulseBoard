import { screen } from '@testing-library/react';
import PublicStatus from './PublicStatus.jsx';
import { getStatusPage } from '../api/status.js';
import { renderPage } from '../test/render.jsx';

vi.mock('../api/status.js', () => ({ getStatusPage: vi.fn() }));

const days = (uptimes) =>
  uptimes.map((uptimePercent, i) => ({
    date: `2026-12-${String(i + 1).padStart(2, '0')}`,
    uptimePercent,
  }));

const statusPage = (fields = {}) => ({
  page: { name: 'Alice', slug: 'alice-1a2b' },
  overall: 'operational',
  generatedAt: new Date().toISOString(),
  monitors: [
    {
      name: 'API',
      status: 'up',
      lastCheckedAt: null,
      uptime24h: 99.95,
      daily: days([null, 100, 98]),
    },
  ],
  recentIncidents: [],
  ...fields,
});

const open = () =>
  renderPage(<PublicStatus />, {
    path: '/status/:slug',
    route: '/status/alice-1a2b',
    auth: { user: null },
  });

describe('Public status page', () => {
  // Every test sets getStatusPage's response itself.

  it('shows the overall status, monitors and uptime bars without logging in', async () => {
    vi.mocked(getStatusPage).mockResolvedValue(statusPage());
    open();

    expect(await screen.findByText('All systems operational')).toBeInTheDocument();
    expect(getStatusPage).toHaveBeenCalledWith('alice-1a2b');
    expect(screen.getByRole('heading', { name: 'Alice' })).toBeInTheDocument();
    expect(screen.getByText('99.95% in the last 24 h')).toBeInTheDocument();
    expect(screen.getByTitle('2026-12-01: no data')).toBeInTheDocument();
    // readable by screen readers, not only as a hover tooltip
    expect(screen.getByRole('listitem', { name: '2026-12-03: 98.00%' })).toBeInTheDocument();
    expect(screen.getByText('No incidents reported.')).toBeInTheDocument();
  });

  it.each([
    ['degraded', 'Some systems are down'],
    ['down', 'All systems are down'],
    ['unknown', 'Waiting for the first checks'],
  ])('overall "%s" shows "%s"', async (overall, text) => {
    vi.mocked(getStatusPage).mockResolvedValue(statusPage({ overall }));
    open();
    expect(await screen.findByText(text)).toBeInTheDocument();
  });

  it('lists ongoing and resolved incidents', async () => {
    vi.mocked(getStatusPage).mockResolvedValue(
      statusPage({
        recentIncidents: [
          {
            id: '1',
            monitorName: 'Web',
            startedAt: '2026-12-14T10:00:00Z',
            resolvedAt: null,
            durationMs: null,
          },
          {
            id: '2',
            monitorName: 'API',
            startedAt: '2026-12-13T10:00:00Z',
            resolvedAt: '2026-12-13T10:12:00Z',
            durationMs: 12 * 60 * 1000,
          },
        ],
      }),
    );
    open();

    expect(await screen.findByText('is down')).toBeInTheDocument();
    expect(screen.getByText('was down for 12m')).toBeInTheDocument();
  });

  it('shows a friendly message for an unknown page', async () => {
    vi.mocked(getStatusPage).mockImplementation(async () => {
      throw Object.assign(new Error('Status page not found'), { status: 404 });
    });
    open();

    expect(
      await screen.findByRole('heading', { name: 'Status page not found' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });
});
