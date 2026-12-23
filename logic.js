/* Pure functions, no DOM. Shared by the page and by `node --test`. */
(function (root) {
  const LINE = ['saved', 'applied', 'screening', 'interview', 'offer'];
  const STAGES = [...LINE, 'closed'];
  const LABEL = { saved: 'Saved', applied: 'Applied', screening: 'Screening', interview: 'Interview', offer: 'Offer', closed: 'Closed' };
  const FOLLOW_UP_DAYS = 7;

  const pad = (n) => String(n).padStart(2, '0');
  const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => isoDate(new Date());
  const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
  function addDays(date, n) {
    const [y, m, d] = date.split('-').map(Number);
    return isoDate(new Date(y, m - 1, d + n));
  }
  const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

  function safeUrl(s) {
    try {
      const u = new URL(String(s || '').trim());
      return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : '';
    } catch { return ''; }
  }

  function sourceFromUrl(s) {
    const url = safeUrl(s);
    if (!url) return '';
    const host = new URL(url).hostname;
    const known = { linkedin: 'LinkedIn', instahyre: 'Instahyre', naukri: 'Naukri', indeed: 'Indeed', wellfound: 'Wellfound', cutshort: 'Cutshort', hirist: 'Hirist', foundit: 'Foundit' };
    for (const part of host.split('.')) if (known[part]) return known[part];
    return 'Company site';
  }

  const text = (v, max = 500) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim().slice(0, max) : '');

  /* Accepts this app's own jobs and the older {rows:[{title,status}]} export. */
  function normalise(raw, now = today()) {
    if (!raw || typeof raw !== 'object') return null;
    const company = text(raw.company, 120);
    const role = text(raw.role || raw.title, 200);
    if (!company && !role) return null;
    const wanted = text(raw.stage || raw.status).toLowerCase();
    const alias = { interviewing: 'interview', offered: 'offer', rejected: 'closed', withdrawn: 'closed', wishlist: 'saved' };
    const stage = STAGES.includes(wanted) ? wanted : alias[wanted] || 'saved';
    const date = (v) => (isDate(v) ? v : '');
    let history = Array.isArray(raw.history)
      ? raw.history.filter((h) => h && STAGES.includes(h.stage) && isDate(h.date)).map((h) => ({ stage: h.stage, date: h.date }))
      : [];
    if (!history.length || history[history.length - 1].stage !== stage) history.push({ stage, date: now });
    const url = safeUrl(raw.url);
    return {
      id: text(raw.id, 60), company, role, url, stage, history,
      location: text(raw.location, 160), resume: text(raw.resume, 120),
      source: text(raw.source, 80) || sourceFromUrl(url),
      notes: text(raw.notes, 5000), deadline: date(raw.deadline),
      appliedOn: stage === 'saved' ? '' : date(raw.appliedOn),
      followUp: date(raw.followUp),
    };
  }

  function moveStage(job, stage, date = today()) {
    if (job.stage === stage) return job;
    const target = LINE.indexOf(stage);
    let history = job.history;
    // Moving back means the later stage was a mistake, so it must not count in the stats.
    if (target >= 0) history = history.filter((h) => h.stage !== 'closed' && LINE.indexOf(h.stage) < target);
    const next = { ...job, stage, history: [...history, { stage, date }] };
    if (stage === 'saved') { next.appliedOn = ''; next.followUp = ''; }
    else if (stage === 'closed') next.followUp = '';
    else if (!job.appliedOn) { next.appliedOn = date; next.followUp = job.followUp || addDays(date, FOLLOW_UP_DAYS); }
    return next;
  }

  const wasSent = (j) => Boolean(j.appliedOn) || j.history.some((h) => LINE.indexOf(h.stage) >= 1);
  const gotReply = (j) => j.history.some((h) => LINE.indexOf(h.stage) >= 2);
  const isDue = (j, now = today()) => j.stage !== 'closed' && Boolean(j.followUp) && j.followUp <= now;
  const deadlineIn = (j, now = today()) => (j.stage === 'saved' && j.deadline ? daysBetween(now, j.deadline) : null);

  function replyRates(jobs, key) {
    const groups = new Map();
    for (const j of jobs.filter(wasSent)) {
      const name = j[key] || 'Not recorded';
      const g = groups.get(name) || { name, sent: 0, replies: 0 };
      g.sent += 1;
      if (gotReply(j)) g.replies += 1;
      groups.set(name, g);
    }
    return [...groups.values()].map((g) => ({ ...g, rate: g.replies / g.sent }))
      .sort((a, b) => b.rate - a.rate || b.sent - a.sent);
  }

  const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const findDuplicate = (jobs, job) => jobs.find((j) => j.id !== job.id &&
    ((job.url && j.url === job.url) || (same(j.company, job.company) && same(j.role, job.role))));

  /* Terms looked for in a job description. First name is shown, the rest are aliases. */
  const TERMS = [
    ['Java'], ['Spring Boot', 'SpringBoot'], ['Hibernate'], ['JPA'], ['Python'], ['Node.js', 'NodeJS', 'Node'], ['C++'], ['JavaScript'], ['TypeScript'], ['Golang'], ['Kotlin'], ['Scala'], ['Rust'], ['C#'], ['.NET'],
    ['React', 'React.js', 'ReactJS'], ['Angular'], ['Vue', 'Vue.js'], ['HTML'], ['CSS'],
    ['System design'], ['Distributed systems', 'distributed system'], ['Microservices', 'microservice', 'micro-services'], ['REST APIs', 'RESTful APIs', 'REST API', 'RESTful', 'REST'], ['GraphQL'], ['gRPC'], ['Event-driven architecture', 'event-driven', 'event driven'],
    ['SQL'], ['MySQL'], ['PostgreSQL', 'Postgres'], ['Oracle'], ['NoSQL'], ['MongoDB', 'Mongo'], ['DynamoDB'], ['Cassandra'], ['Redis'], ['Elasticsearch', 'Elastic Search'],
    ['Kafka'], ['RabbitMQ'], ['Pub/Sub', 'PubSub'], ['BigQuery'], ['Dataflow'], ['Spark'], ['Flink'], ['Airflow'], ['Snowflake'],
    ['AWS', 'Amazon Web Services'], ['Google Cloud', 'GCP'], ['Azure'], ['Docker'], ['Kubernetes', 'K8s'], ['Terraform'], ['Helm'], ['Jenkins'], ['CI/CD', 'CICD'], ['GitHub Actions'], ['Linux'],
    ['Prometheus'], ['Grafana'], ['Datadog'], ['Observability'], ['JUnit'], ['Mockito'], ['Jest'], ['Unit testing', 'unit tests'], ['Git'], ['Gradle'], ['Maven'],
    ['Data structures', 'algorithms'], ['Object-oriented programming', 'object-oriented', 'object oriented', 'OOP'], ['LLMs', 'LLM', 'large language models'], ['Generative AI', 'GenAI', 'Gen AI'], ['RAG', 'retrieval-augmented generation'], ['Machine learning'],
  ];
  function mentions(body, term) {
    const esc = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?<![A-Za-z0-9])${esc}(?![A-Za-z0-9+#])`, 'i').test(body);
  }
  function matchResume(description, skills) {
    const list = skills.map((s) => s.trim()).filter(Boolean);
    const namesOf = (skill) => TERMS.find((t) => t.some((n) => same(n, skill))) || [skill];
    const have = []; const covered = new Set();
    for (const skill of list) {
      const names = namesOf(skill);
      if (covered.has(names[0])) continue;
      covered.add(names[0]);
      if (names.some((n) => mentions(description, n))) have.push(names[0]);
    }
    const missing = TERMS.filter((t) => !covered.has(t[0]) && t.some((n) => mentions(description, n))).map((t) => t[0]);
    return { have, missing };
  }

  function parseImport(json) {
    const data = JSON.parse(json);
    const rows = Array.isArray(data) ? data : data.jobs || data.rows;
    if (!Array.isArray(rows)) throw new Error('No list of jobs in this file');
    return { jobs: rows.map((r) => normalise(r)).filter(Boolean), skills: Array.isArray(data.skills) ? data.skills.map((s) => text(s, 60)).filter(Boolean) : null };
  }

  function toCsv(jobs) {
    const cols = ['company', 'role', 'location', 'stage', 'appliedOn', 'followUp', 'deadline', 'resume', 'source', 'url', 'notes'];
    const cell = (v) => {
      let s = String(v ?? '');
      if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // stops spreadsheets running it as a formula
      return `"${s.replace(/"/g, '""')}"`;
    };
    return [cols.join(','), ...jobs.map((j) => cols.map((c) => cell(j[c])).join(','))].join('\r\n');
  }

  const api = { LINE, STAGES, LABEL, FOLLOW_UP_DAYS, today, addDays, daysBetween, safeUrl, sourceFromUrl, normalise, moveStage, wasSent, gotReply, isDue, deadlineIn, replyRates, findDuplicate, matchResume, parseImport, toCsv };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(globalThis);
