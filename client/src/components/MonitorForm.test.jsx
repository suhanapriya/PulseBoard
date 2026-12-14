import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import MonitorForm from './MonitorForm.jsx';
import StatusBadge from './StatusBadge.jsx';

const fill = (label, value) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Create monitor' }));

describe('MonitorForm', () => {
  it('shows validation errors and does not submit', async () => {
    const onSubmit = vi.fn();
    render(<MonitorForm submitLabel="Create monitor" onSubmit={onSubmit} />);

    fill('URL', 'ftp://example.com');
    fill('Timeout (ms)', '');
    submit();

    expect(await screen.findByText('Name is required')).toBeInTheDocument();
    expect(screen.getByText('URL must start with http:// or https://')).toBeInTheDocument();
    expect(screen.getByText('Timeout must be a number')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits numbers as numbers, with defaults for untouched fields', async () => {
    const onSubmit = vi.fn().mockResolvedValue();
    render(<MonitorForm submitLabel="Create monitor" onSubmit={onSubmit} />);

    fill('Name', 'Example');
    fill('URL', 'https://example.com/health');
    fill('Check every', '300');
    submit();

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toEqual({
      name: 'Example',
      url: 'https://example.com/health',
      method: 'GET',
      intervalSec: 300,
      timeoutMs: 5000,
      expectedStatus: 200,
      failureThreshold: 3,
    });
  });

  it("shows the server's field errors under the right field", async () => {
    const serverError = Object.assign(new Error('Request validation failed'), {
      details: [
        { field: 'url', message: 'Local and private network addresses cannot be monitored' },
      ],
    });
    render(
      <MonitorForm
        submitLabel="Create monitor"
        onSubmit={vi.fn().mockRejectedValue(serverError)}
      />,
    );

    fill('Name', 'Router');
    fill('URL', 'http://192.168.1.1');
    submit();

    expect(
      await screen.findByText('Local and private network addresses cannot be monitored'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('URL')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('URL')).toHaveFocus();
  });

  it('shows other server errors above the button', async () => {
    const serverError = new Error('You can have at most 20 monitors');
    render(
      <MonitorForm
        submitLabel="Create monitor"
        onSubmit={vi.fn().mockRejectedValue(serverError)}
      />,
    );

    fill('Name', 'One too many');
    fill('URL', 'https://example.com');
    submit();

    expect(await screen.findByRole('alert')).toHaveTextContent('You can have at most 20 monitors');
  });
});

describe('StatusBadge', () => {
  it.each([
    ['up', false, 'Up'],
    ['down', false, 'Down'],
    ['pending', false, 'Pending'],
    ['down', true, 'Paused'],
  ])('status %s (paused: %s) shows "%s"', (status, isPaused, label) => {
    render(<StatusBadge status={status} isPaused={isPaused} />);
    expect(screen.getByText(label)).toBeInTheDocument();
  });
});
