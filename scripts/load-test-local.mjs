import { createHmac } from 'node:crypto';
const args = new Map(process.argv.slice(2).map((value, index, values) => value.startsWith('--') ? [value.slice(2), values[index + 1]] : [String(index), value]));
const users = Number(args.get('users') || 100);
const iterations = Number(args.get('iterations') || 3);
const baseUrl = args.get('base-url') || 'http://127.0.0.1:8787';
const parsedBase = new URL(baseUrl);
if (!['127.0.0.1', 'localhost', '[::1]'].includes(parsedBase.hostname) || parsedBase.protocol !== 'http:') throw new Error('Safety stop: localhost only; remote/production URLs are forbidden.');
if (!Number.isInteger(users) || users < 1 || users > 500 || !Number.isInteger(iterations) || iterations < 1 || iterations > 10) throw new Error('Allowed range: 1–500 virtual users and 1–10 iterations per user.');
const botToken = 'local-load-test-token-not-a-real-secret';
const samples = [];
let successes = 0;
let errors = 0;
const statuses = {};
function makeInitData(userId) {
  const params = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify({ id: userId, first_name: 'Load', username: 'load_' + userId }) });
  const dataCheckString = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, value]) => key + '=' + value).join('\n');
  const secretKey = createHmac('sha256', 'WebAppData').update(botToken).digest();
  params.set('hash', createHmac('sha256', secretKey).update(dataCheckString).digest('hex'));
  return params.toString();
}
async function measuredRequest(path, init) {
  const started = performance.now();
  try {
    const response = await fetch(new URL(path, baseUrl), init);
    samples.push(performance.now() - started);
    statuses[response.status] = (statuses[response.status] || 0) + 1;
    if (response.ok) successes += 1; else errors += 1;
    return response;
  } catch {
    samples.push(performance.now() - started);
    errors += 1;
    statuses.network_error = (statuses.network_error || 0) + 1;
    return null;
  }
}
const startedAt = new Date().toISOString();
const wallStart = performance.now();
await Promise.all(Array.from({ length: users }, async (_, index) => {
  const userId = 7000000000 + users * (iterations + 1) + index;
  const authorization = 'tma ' + makeInitData(userId);
  for (let iteration = 0; iteration < iterations; iteration += 1) {
    const read = await measuredRequest('/api/v1/sync', { method: 'GET', headers: { Authorization: authorization } });
    if (!read || !read.ok) continue;
    const current = await read.json();
    const stamp = new Date(Date.now() - iteration * 86400000).toISOString();
    const payload = {
      v: 4,
      peptides: Array.from({ length: 20 }, (_, item) => ({ id: 'peptide-' + item, name: 'Synthetic compound ' + item, category: 'test', halfLifeHours: 36 })),
      injections: Array.from({ length: 60 }, (_, item) => ({ id: 'injection-' + item, peptideId: 'peptide-' + (item % 20), date: stamp, dose: 1.5 + (item % 5) * 0.25, unit: 'mg', route: 'subcutaneous', site: ['left', 'right'][item % 2], note: 'Synthetic load-test record with a representative journal note; no real user or medical data.' })),
      settings: { theme: 'system', loadTest: true, units: 'mg', language: 'ru' },
      vials: Array.from({ length: 10 }, (_, item) => ({ id: 'vial-' + item, peptideId: 'peptide-' + (item % 20), concentration: 10, remaining: 5.5, unit: 'mg' })),
      courses: Array.from({ length: 5 }, (_, item) => ({ id: 'course-' + item, name: 'Synthetic course ' + item, startDate: stamp, status: 'active' })),
      templates: Array.from({ length: 10 }, (_, item) => ({ id: 'template-' + item, name: 'Synthetic schedule ' + item, intervalDays: 3 })),
      diary: Array.from({ length: 30 }, (_, item) => ({ id: 'diary-' + item, date: stamp, text: 'Synthetic diary entry for local performance testing only.' }))
    };
    await measuredRequest('/api/v1/sync', { method: 'PUT', headers: { Authorization: authorization, 'Content-Type': 'application/json' }, body: JSON.stringify({ revision: Number(current.revision) || 0, payload }) });
  }
}));
samples.sort((a, b) => a - b);
const percentile = p => samples.length ? samples[Math.min(samples.length - 1, Math.ceil(samples.length * p) - 1)] : 0;
const totalMs = performance.now() - wallStart;
const report = { test: { virtualUsers: users, iterationsPerUser: iterations, startedAt, finishedAt: new Date().toISOString() }, requests: { total: samples.length, successful: successes, errors, statuses }, latencyMs: { average: samples.length ? samples.reduce((sum, value) => sum + value, 0) / samples.length : 0, p50: percentile(0.50), p95: percentile(0.95), max: samples.at(-1) || 0 }, durationMs: totalMs, requestsPerSecond: totalMs > 0 ? samples.length / (totalMs / 1000) : 0 };
console.log(JSON.stringify(report, null, 2));
if (errors > 0 || successes !== samples.length) process.exitCode = 1;
