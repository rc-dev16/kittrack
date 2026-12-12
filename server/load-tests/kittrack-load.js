import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Rate, Trend } from 'k6/metrics';

/**
 * KitTrack mixed read/write load test using pre-issued JWTs.
 * Provide BASE_URL, TOKENS_JSON (array of bearer tokens), ITEM_IDS_JSON (array of item IDs),
 * and HOT_ITEM_ID via environment variables.
 */
const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080/api/v1';
const TOKENS = JSON.parse(__ENV.TOKENS_JSON || '[]');
const ITEM_IDS = JSON.parse(__ENV.ITEM_IDS_JSON || '[]');
const HOT_ITEM_ID = __ENV.HOT_ITEM_ID || ITEM_IDS[0] || '';

const readDuration = new Trend('read_duration', true);
const writeDuration = new Trend('write_duration', true);
const conflictResponses = new Counter('expected_409_conflicts');
const contention503Responses = new Counter('expected_503_contention');
const unexpectedFailureRate = new Rate('unexpected_errors');

export const options = {
  scenarios: {
    mixed_load: {
      executor: 'ramping-vus',
      startVUs: 5,
      stages: [
        { duration: '20s', target: 10 },   // smoke
        { duration: '30s', target: 100 },  // ramp 100
        { duration: '30s', target: 500 },  // ramp 500
        { duration: '45s', target: 1000 }, // peak 1,000 VUs
        { duration: '15s', target: 1200 }, // short spike
        { duration: '20s', target: 0 },
      ],
      gracefulRampDown: '10s',
    },
    hot_item_contention: {
      executor: 'constant-vus',
      vus: 100,
      duration: '30s',
      startTime: '2m40s',
      exec: 'hotItemScenario',
    },
  },
  thresholds: {
    read_duration: ['p(95)<300'],
    write_duration: ['p(95)<800'],
    unexpected_errors: ['rate<0.01'],
  },
};

function randomToken() {
  if (TOKENS.length === 0) return '';
  return TOKENS[Math.floor(Math.random() * TOKENS.length)];
}

function randomItemId() {
  if (ITEM_IDS.length === 0) return '';
  return ITEM_IDS[Math.floor(Math.random() * ITEM_IDS.length)];
}

function futureDueDate() {
  return new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString();
}

export default function mixedWorkload() {
  const token = randomToken();
  const headers = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };

  const roll = Math.random();
  if (roll < 0.8) {
    // 80% Reads (catalog + my loans)
    const target = Math.random() < 0.7 ? `${BASE_URL}/items?page=1&limit=12` : `${BASE_URL}/loans/my?limit=10`;
    const res = http.get(target, { headers });
    readDuration.add(res.timings.duration);
    const ok = res.status === 200;
    unexpectedFailureRate.add(!ok);
    check(res, { 'read status 200': (r) => r.status === 200 });
  } else {
    // 20% Writes (borrow or return)
    const itemId = randomItemId();
    const res = http.post(
      `${BASE_URL}/loans`,
      JSON.stringify({ itemId, quantity: 1, dueDate: futureDueDate() }),
      {
        headers: {
          ...headers,
          'Idempotency-Key': `k6-${__VU}-${__ITER}-${Date.now()}`,
        },
      }
    );
    writeDuration.add(res.timings.duration);

    if (res.status === 409) conflictResponses.add(1);
    if (res.status === 503) contention503Responses.add(1);

    const expected = [201, 409, 503].includes(res.status);
    unexpectedFailureRate.add(!expected);

    if (res.status === 201) {
      const loanId = res.json('loan._id');
      if (loanId && Math.random() < 0.7) {
        const ret = http.post(`${BASE_URL}/loans/${loanId}/return`, null, { headers });
        writeDuration.add(ret.timings.duration);
        unexpectedFailureRate.add(![200, 409].includes(ret.status));
      }
    }
  }

  sleep(1 + Math.random() * 2);
}

export function hotItemScenario() {
  const token = randomToken();
  const res = http.post(
    `${BASE_URL}/loans`,
    JSON.stringify({ itemId: HOT_ITEM_ID, quantity: 1, dueDate: futureDueDate() }),
    {
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `k6-hot-${__VU}-${__ITER}-${Date.now()}`,
      },
    }
  );
  writeDuration.add(res.timings.duration);
  if (res.status === 409) conflictResponses.add(1);
  if (res.status === 503) contention503Responses.add(1);
  unexpectedFailureRate.add(![201, 409, 503].includes(res.status));
  sleep(1);
}
