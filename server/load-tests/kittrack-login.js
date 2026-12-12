import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080/api/v1';
const TEST_EMAIL = __ENV.TEST_EMAIL || 'member1@kittrack.local';
const TEST_PASSWORD = __ENV.TEST_PASSWORD || 'MemberPass123!';

export const options = {
  vus: 20,
  duration: '30s',
  thresholds: {
    http_req_duration: ['p(95)<1500'],
  },
};

export default function loginTest() {
  const res = http.post(
    `${BASE_URL}/auth/login`,
    JSON.stringify({ email: TEST_EMAIL, password: TEST_PASSWORD }),
    { headers: { 'Content-Type': 'application/json' } }
  );

  check(res, {
    'login 200 or 429 rate-limited': (r) => r.status === 200 || r.status === 429,
  });

  sleep(1);
}
