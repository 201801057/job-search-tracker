(function () {
  const L = window.Logic;
  const KEY = 'next-stop-v1';
  const DEFAULT_SKILLS = ['Java', 'Spring Boot', 'Hibernate', 'JPA', 'Python', 'Node.js', 'C++', 'System design', 'Distributed systems', 'Microservices', 'REST APIs', 'Event-driven architecture', 'Claude Code', 'GitHub Copilot', 'LLMs', 'SQL', 'MySQL', 'PostgreSQL', 'NoSQL', 'MongoDB', 'DynamoDB', 'Redis', 'Elasticsearch', 'Object-oriented programming', 'Data structures', 'Unit testing', 'JUnit', 'Jest', 'Git', 'Gradle', 'Kafka', 'AWS', 'Google Cloud', 'Pub/Sub', 'Dataflow', 'BigQuery', 'Docker', 'Kubernetes', 'Jenkins', 'CI/CD'];
  const $ = (id) => document.getElementById(id);
  const el = (tag, props = {}, ...kids) => {
    const n = Object.assign(document.createElement(tag), props);
    n.append(...kids.filter((k) => k !== null && k !== undefined));
    return n;
  };
  const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const niceDate = (d) => new Date(`${d}T00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

  let state = load();
  let editing = null;
  let movedId = null;
  let toastTimer;

  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && Array.isArray(s.jobs)) return { jobs: s.jobs.map((j) => L.normalise(j)).filter(Boolean), skills: s.skills || DEFAULT_SKILLS };
    } catch { /* unreadable or blocked storage: start empty */ }
    return { jobs: [], skills: DEFAULT_SKILLS };
  }
  function commit(jobs, message) {
    const before = state.jobs;
    state = { ...state, jobs };
    save();
    render();
    if (message) toast(message, () => { state = { ...state, jobs: before }; save(); render(); });
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch { toast('This browser blocked saving. Download a backup before you leave.'); }
  }
  function toast(message, undo) {
    clearTimeout(toastTimer);
    const t = $('toast'); const b = t.querySelector('button');
    t.querySelector('span').textContent = message;
    b.hidden = !undo;
    b.onclick = () => { t.hidden = true; undo(); };
    t.hidden = false;
    toastTimer = setTimeout(() => { t.hidden = true; }, 7000);
  }

  function move(id, stage) {
    const job = state.jobs.find((j) => j.id === id);
    if (!job || job.stage === stage) return;
    movedId = id;
    commit(state.jobs.map((j) => (j.id === id ? L.moveStage(j, stage) : j)), `${job.company} moved to ${L.LABEL[stage]}`);
  }

  function status(job) {
    const left = L.deadlineIn(job);
    if (left !== null) {
      if (left < 0) return { text: `Deadline passed ${niceDate(job.deadline)}`, late: true };
      return { text: left === 0 ? 'Apply today' : `Apply by ${niceDate(job.deadline)}`, late: left <= 2 };
    }
    if (L.isDue(job)) return { text: 'Follow up now', late: true };
    if (job.followUp && job.stage !== 'closed') return { text: `Follow up ${niceDate(job.followUp)}` };
    if (job.appliedOn) return { text: `Applied ${niceDate(job.appliedOn)}` };
    return null;
  }

  function card(job) {
    const s = status(job);
    const select = el('select', { ariaLabel: `Stage for ${job.company}, ${job.role}` });
    for (const st of L.STAGES) select.append(el('option', { value: st, textContent: L.LABEL[st], selected: st === job.stage }));
    select.onchange = () => move(job.id, select.value);
    const node = el('article', { className: `card${movedId === job.id ? ' moved' : ''}`, draggable: true },
      el('h3', {}, el('button', { type: 'button', textContent: job.role || 'Untitled role', onclick: () => openForm(job) })),
      el('p', { textContent: [job.company, job.location].filter(Boolean).join(', ') }),
      job.resume ? el('p', { textContent: `Resume: ${job.resume}` }) : null,
      s ? el('span', { className: `when${s.late ? ' late' : ''}`, textContent: s.text }) : null,
      el('div', { className: 'card-foot' }, select,
        job.url ? el('a', { href: job.url, target: '_blank', rel: 'noopener noreferrer', textContent: 'Open job', ariaLabel: `Open the ${job.company} job page` }) : null));
    node.ondragstart = (e) => { e.dataTransfer.setData('text/plain', job.id); e.dataTransfer.effectAllowed = 'move'; node.classList.add('dragging'); };
    node.ondragend = () => node.classList.remove('dragging');
    return node;
  }

  function headline(jobs, due) {
    const live = jobs.filter((j) => j.stage !== 'closed');
    const count = (s) => jobs.filter((j) => j.stage === s).length;
    if (!jobs.length) return ['Where to next?', 'Add the jobs you’re interested in, then move them along the line as things happen.'];
    if (due.length) return [`${plural(due.length, 'job needs', 'jobs need')} a follow-up`, 'A short message to the recruiter is enough.'];
    if (count('offer')) return [`${plural(count('offer'), 'offer')} on the table`, 'Check the reply-by date before you negotiate.'];
    if (count('interview')) return [`${plural(count('interview'), 'interview')} in progress`, 'Open a job to read your notes before the call.'];
    if (!jobs.some(L.wasSent)) return [`${plural(live.length, 'job')} saved, none sent yet`, 'Pick the strongest match and send that one first.'];
    return [`${plural(live.length, 'job')} on the line`, count('saved') ? `${plural(count('saved'), 'saved job')} still to send.` : 'Everything you saved has been sent. Time to add more.'];
  }

  function renderBoard() {
    const { jobs } = state;
    const due = jobs.filter((j) => L.isDue(j)).sort((a, b) => a.followUp.localeCompare(b.followUp));
    [$('headline').textContent, $('subline').textContent] = headline(jobs, due);
    $('due').replaceChildren(...due.slice(0, 5).map((j) => el('li', {}, el('span', { textContent: `${j.company}, ${j.role}` }),
      el('button', { className: 'link', textContent: 'Done', ariaLabel: `Followed up with ${j.company}`, onclick: () => {
        const next = L.addDays(L.today(), L.FOLLOW_UP_DAYS);
        commit(state.jobs.map((x) => (x.id === j.id ? { ...x, followUp: next } : x)), `Next follow-up with ${j.company}: ${niceDate(next)}`);
      } }))));
    $('empty').hidden = jobs.length > 0;

    const furthest = Math.max(-1, ...jobs.map((j) => L.LINE.indexOf(j.stage)));
    const soonest = (j) => (j.stage === 'saved' ? j.deadline : j.followUp) || '9999';
    $('board').replaceChildren(...L.LINE.map((stage, i) => {
      const here = jobs.filter((j) => j.stage === stage).sort((a, b) => soonest(a).localeCompare(soonest(b)));
      const col = el('section', { className: ['column', i <= furthest && 'reached', i === furthest && 'furthest', here.length && 'has-jobs', stage === 'offer' && 'end'].filter(Boolean).join(' '), ariaLabel: L.LABEL[stage] },
        el('div', { className: 'station' }, el('div', { className: 'dot', textContent: here.length }), el('h2', { textContent: L.LABEL[stage] })),
        el('div', { className: 'cards' }, ...here.map(card)));
      dropTarget(col, stage);
      return col;
    }));

    const closed = jobs.filter((j) => j.stage === 'closed');
    $('closed').hidden = !jobs.length;
    $('closed').querySelector('summary').textContent = `Closed (${closed.length})`;
    $('closed').querySelector('.closed-list').replaceChildren(...closed.map(card));
    movedId = null;
  }
  function dropTarget(node, stage) {
    node.ondragover = (e) => { e.preventDefault(); node.classList.add('over'); };
    node.ondragleave = (e) => { if (!node.contains(e.relatedTarget)) node.classList.remove('over'); };
    node.ondrop = (e) => { e.preventDefault(); node.classList.remove('over'); move(e.dataTransfer.getData('text/plain'), stage); };
  }

  function renderReplies() {
    const sent = state.jobs.filter(L.wasSent);
    const replies = sent.filter(L.gotReply).length;
    $('reply-headline').textContent = sent.length ? `${replies} of ${plural(sent.length, 'application')} got a reply` : 'No applications sent yet';
    for (const key of ['resume', 'source']) {
      const rows = L.replyRates(state.jobs, key);
      $(`rate-${key}`).replaceChildren(...(rows.length ? rows.map((r) => {
        const bar = el('i'); bar.style.width = `${r.rate * 100}%`;
        return el('div', { className: 'rate' },
          el('div', { className: 'rate-top' }, el('span', { textContent: r.name }), el('b', { textContent: `${Math.round(r.rate * 100)}%` })),
          el('div', { className: 'track' }, bar),
          el('small', { textContent: `${plural(r.replies, 'reply', 'replies')} from ${r.sent} sent${r.sent < 10 ? '. Too few to judge yet.' : ''}` }));
      }) : [el('p', { className: 'none', textContent: 'Fills in once you move a job to Applied.' })]));
    }
  }

  function renderMatch() {
    const jd = $('jd').value; const out = $('match-out');
    if (!jd.trim()) { out.replaceChildren(el('h2', { textContent: 'Your match will show here' }), el('p', { className: 'none', textContent: 'The description stays in this browser and isn’t saved.' })); return; }
    const { have, missing } = L.matchResume(jd, state.skills);
    const total = have.length + missing.length;
    const chips = (list, cls) => el('ul', { className: `chips ${cls}` }, ...list.map((t) => el('li', { textContent: t })));
    out.replaceChildren(
      el('p', { className: 'score', textContent: total ? `Your resume covers ${have.length} of the ${plural(total, 'skill')} found` : 'No known skills found in this text' }),
      ...(have.length ? [el('h3', { textContent: 'On your resume: make these easy to spot' }), chips(have, '')] : []),
      ...(missing.length ? [el('h3', { textContent: 'Not on your resume: add only if true' }), chips(missing, 'gap')] : []));
  }

  function render() { renderBoard(); renderReplies(); renderMatch(); }

  /* Form */
  const form = $('form');
  const f = form.elements;
  for (const st of L.STAGES) f.stage.append(el('option', { value: st, textContent: L.LABEL[st] }));
  function syncStage() {
    const saved = f.stage.value === 'saved';
    form.querySelectorAll('[data-sent]').forEach((n) => { n.hidden = saved; });
    form.querySelectorAll('[data-saved]').forEach((n) => { n.hidden = !saved; });
    if (!saved && !f.appliedOn.value) f.appliedOn.value = L.today();
    if (!['saved', 'closed'].includes(f.stage.value) && !f.followUp.value && !(editing && editing.appliedOn)) f.followUp.value = L.addDays(f.appliedOn.value, L.FOLLOW_UP_DAYS);
  }
  function openForm(job) {
    editing = job || null;
    form.reset();
    $('form-error').hidden = true;
    $('dialog-title').textContent = job ? 'Edit job' : 'Add job';
    $('delete').hidden = !job;
    for (const k of ['url', 'company', 'role', 'location', 'stage', 'resume', 'source', 'appliedOn', 'followUp', 'deadline', 'notes']) f[k].value = job ? job[k] : k === 'stage' ? 'saved' : '';
    for (const [id, key, base] of [['resumes', 'resume', []], ['sources', 'source', ['LinkedIn', 'Instahyre', 'Naukri', 'Referral', 'Company site']]]) {
      $(id).replaceChildren(...[...new Set([...base, ...state.jobs.map((j) => j[key]).filter(Boolean)])].map((value) => el('option', { value })));
    }
    syncStage();
    $('dialog').showModal();
  }
  f.stage.onchange = syncStage;
  f.url.onchange = () => { if (!f.source.value) f.source.value = L.sourceFromUrl(f.url.value); };
  $('cancel').onclick = () => $('dialog').close();
  $('delete').onclick = () => { $('dialog').close(); commit(state.jobs.filter((j) => j.id !== editing.id), `${editing.company} deleted`); };
  let warned = '';
  form.onsubmit = (e) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(form));
    const fail = (msg, field) => { $('form-error').textContent = msg; $('form-error').hidden = false; if (field) f[field].focus(); };
    if (!v.company.trim()) return fail('Enter the company name.', 'company');
    if (!v.role.trim()) return fail('Enter the role.', 'role');
    if (v.url.trim() && !L.safeUrl(v.url)) return fail('That link doesn’t look right. It should start with https://', 'url');
    const base = editing || { ...L.normalise({ company: v.company, role: v.role }), id: newId() };
    const { stage, ...details } = v;
    const next = L.moveStage({ ...base, ...details, company: v.company.trim(), role: v.role.trim(), url: L.safeUrl(v.url), resume: v.resume.trim(), source: v.source.trim() || L.sourceFromUrl(v.url) }, stage);
    const twin = L.findDuplicate(state.jobs, next);
    const mark = `${next.company}|${next.role}|${next.url}`;
    if (twin && warned !== mark) { warned = mark; return fail(`You already have ${twin.role} at ${twin.company} (${L.LABEL[twin.stage]}). Save again to keep both.`); }
    warned = '';
    $('dialog').close();
    commit(editing ? state.jobs.map((j) => (j.id === next.id ? next : j)) : [...state.jobs, next], `${next.company} saved`);
  };

  /* Files */
  const download = (name, type, body) => {
    const a = el('a', { href: URL.createObjectURL(new Blob([body], { type })), download: name });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  $('backup').onclick = () => download(`next-stop-${L.today()}.json`, 'application/json', JSON.stringify(state, null, 2));
  $('csv').onclick = () => download(`next-stop-${L.today()}.csv`, 'text/csv', `\ufeff${L.toCsv(state.jobs)}`);
  $('import').onclick = $('empty-import').onclick = () => $('file').click();
  $('file').onchange = async () => {
    const file = $('file').files[0]; $('file').value = '';
    if (!file) return;
    try {
      const got = L.parseImport(await file.text());
      const jobs = [...state.jobs]; let added = 0;
      for (const j of got.jobs) { const job = { ...j, id: newId() }; if (!L.findDuplicate(jobs, job)) { jobs.push(job); added += 1; } }
      if (got.skills) { state.skills = got.skills; $('skills').value = state.skills.join(', '); }
      const skipped = got.jobs.length - added;
      commit(jobs, `${plural(added, 'job')} imported${skipped ? `, ${skipped} already here` : ''}`);
    } catch { toast('Couldn’t read that file. Choose a JSON backup from this site.'); }
  };
  $('clear').onclick = () => { if (state.jobs.length && confirm(`Delete all ${plural(state.jobs.length, 'job')} from this browser?`)) commit([], 'All jobs deleted'); };
  $('empty-sample').onclick = () => {
    const ago = (n) => L.addDays(L.today(), -n);
    const make = (company, role, location, resume, source, path, extra = {}) => {
      let j = { ...L.normalise({ company, role, location, resume, source, ...extra }, ago(24)), id: newId() };
      for (const [stage, n] of path) j = L.moveStage(j, stage, ago(n));
      return j;
    };
    commit([
      make('Northwind Pay', 'Senior Backend Engineer', 'Bengaluru', 'Backend', 'LinkedIn', [], { deadline: ago(-2) }),
      make('Bluefin Cloud', 'Java Platform Engineer', 'Pune', 'Backend AI', 'Company site', []),
      make('Orchard Labs', 'SDE II', 'Hyderabad', 'Backend', 'LinkedIn', [['applied', 9]]),
      make('Kite & Co', 'Software Engineer, APIs', 'Remote', 'Backend AI', 'Instahyre', [['applied', 3]]),
      make('Tallis Health', 'Senior Software Engineer', 'Bengaluru', 'Backend AI', 'Referral', [['applied', 12], ['screening', 1]], { followUp: ago(-4) }),
      make('Meridian Maps', 'Backend Engineer II', 'Gurugram', 'Backend AI', 'Referral', [['applied', 20], ['interview', 2]], { followUp: ago(-3) }),
      make('Cobalt Retail', 'Java Developer', 'Pune', 'Backend', 'Naukri', [['applied', 21], ['closed', 10]]),
    ], 'Sample jobs added');
  };

  /* Tabs */
  const tabs = [...document.querySelectorAll('[role=tab]')];
  function show(tab, focus) {
    for (const t of tabs) { const on = t === tab; t.ariaSelected = String(on); t.tabIndex = on ? 0 : -1; $(t.getAttribute('aria-controls')).hidden = !on; }
    if (focus) tab.focus();
  }
  tabs.forEach((t, i) => {
    t.onclick = () => show(t);
    t.onkeydown = (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) show(tabs[(i + d + tabs.length) % tabs.length], true); };
  });
  $('add').onclick = $('empty-add').onclick = () => openForm();
  $('jd').oninput = renderMatch;
  $('skills').value = state.skills.join(', ');
  $('skills').oninput = () => { state.skills = $('skills').value.split(','); save(); renderMatch(); };
  // Another tab of the site changed the data: show it here instead of overwriting it later.
  window.addEventListener('storage', (e) => { if (e.key === KEY) { state = load(); render(); } });
  render();
})();
