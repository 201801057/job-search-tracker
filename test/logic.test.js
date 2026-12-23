const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../logic.js');
const job = (o = {}) => ({ ...L.normalise({ company: 'Acme', role: 'SDE II' }, '2026-01-01'), id: '1', ...o });

test('applying sets the date and a follow-up a week later, across a month end', () => {
  const j = L.moveStage(job(), 'applied', '2026-01-28');
  assert.equal(j.appliedOn, '2026-01-28');
  assert.equal(j.followUp, '2026-02-04');
  assert.equal(L.isDue(j, '2026-02-03'), false);
  assert.equal(L.isDue(j, '2026-02-04'), true);
});
test('a rejection straight after applying is sent but not a reply', () => {
  const j = L.moveStage(L.moveStage(job(), 'applied', '2026-01-02'), 'closed', '2026-01-05');
  assert.equal(L.wasSent(j), true); assert.equal(L.gotReply(j), false); assert.equal(j.followUp, '');
});
test('a rejection after an interview still counts as a reply', () => {
  let j = job();
  for (const s of ['applied', 'interview', 'closed']) j = L.moveStage(j, s, '2026-01-02');
  assert.equal(L.gotReply(j), true);
});
test('moving back undoes the later stage', () => {
  let j = L.moveStage(L.moveStage(job(), 'applied', '2026-01-02'), 'screening', '2026-01-03');
  j = L.moveStage(j, 'applied', '2026-01-04');
  assert.equal(L.gotReply(j), false); assert.equal(j.appliedOn, '2026-01-02');
  j = L.moveStage(j, 'saved', '2026-01-04');
  assert.equal(L.wasSent(j), false); assert.equal(j.followUp, '');
});
test('reply rates ignore unsent jobs', () => {
  const a = L.moveStage(job({ resume: 'A' }), 'applied', '2026-01-02');
  const b = L.moveStage(a, 'screening', '2026-01-03');
  assert.deepEqual(L.replyRates([a, b, job({ resume: 'A' })], 'resume'), [{ name: 'A', sent: 2, replies: 1, rate: 0.5 }]);
});
test('imports the older rows format and its own backup', () => {
  const old = L.parseImport(JSON.stringify({ key: 'x', rows: [{ company: 'Acme', title: 'SDE', status: 'Saved', deadline: '2026-01-09', url: 'javascript:alert(1)' }, {}] }));
  assert.equal(old.jobs.length, 1); assert.equal(old.jobs[0].role, 'SDE'); assert.equal(old.jobs[0].url, '');
  const j = L.moveStage(job(), 'applied', '2026-01-02');
  assert.deepEqual(L.parseImport(JSON.stringify({ jobs: [j] })).jobs[0], j);
  assert.throws(() => L.parseImport('{}'));
});
test('resume match separates look-alike names', () => {
  const r = L.matchResume('JavaScript, C++, K8s, CI/CD and Postgres. Azure a plus.', ['Java', 'C++', 'Kubernetes', 'CI/CD', 'PostgreSQL', 'Pega']);
  assert.deepEqual(r.have, ['C++', 'Kubernetes', 'CI/CD', 'PostgreSQL']);
  assert.deepEqual(r.missing, ['JavaScript', 'Azure']);
});
test('source is read from the link', () => {
  assert.equal(L.sourceFromUrl('https://in.linkedin.com/jobs/1'), 'LinkedIn');
  assert.equal(L.sourceFromUrl('https://careers.example.com/1'), 'Company site');
  assert.equal(L.sourceFromUrl('nope'), '');
});
test('csv escapes quotes and formulas', () => {
  const line = L.toCsv([job({ company: '=1+1', role: 'a "b"' })]).split('\r\n')[1];
  assert.ok(line.startsWith(`"'=1+1","a ""b"""`));
});
test('duplicates match on link or on company and role', () => {
  assert.ok(L.findDuplicate([job()], job({ id: '2', company: 'acme ' })));
  assert.equal(L.findDuplicate([job()], job()), undefined);
});
