// Starting values for a new monitor. Also the list of fields the form edits.
export const EMPTY_MONITOR = {
  name: '',
  url: '',
  method: 'GET',
  intervalSec: 60,
  timeoutMs: 5000,
  expectedStatus: 200,
  failureThreshold: 3,
};
