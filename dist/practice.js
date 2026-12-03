function weeklyPanel() {
  const monday = new Date();
  monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7);
  const start = day(monday);
  const minutes = data.logs.filter(log => log.date >= start && log.date <= day())
    .reduce((sum, log) => sum + log.min, 0);
  const percent = Math.round(minutes / (60 * data.weeklyHours) * 100);
  const due = data.mistakes.filter(item => !item.done && item.date <= day()).length;
  return '<section class="panel weekly">' + head('This week', btn('Edit goal', 'settings', 'textbtn')) +
    '<div class="spread"><strong>' + Math.floor(minutes / 60) + 'h ' + minutes % 60 +
    'm of ' + data.weeklyHours + 'h</strong><small>Monday–Sunday</small></div>' +
    '<div class="bar"><i style="width:' + Math.min(100, percent) + '%"></i></div>' +
    btn(due + (due === 1 ? ' mistake due for review' : ' mistakes due for review'), 'Mistake log', 'textbtn') + '</section>';
}

function practicePage() {
  const results = [...data.mocks].reverse().sort((a,b) => b.date.localeCompare(a.date));
  const rows = results.map(mock => '<div class="row"><div class="grow"><strong>' + esc(mock.title) +
    '</strong><small>' + esc(mock.date) + '</small></div><span class="tag">' + mock.score + ' / 100</span></div>');
  const subjectsByAccuracy = names.map(subject => {
    const sessions = data.logs.filter(log => log.subject === subject);
    const attempts = sessions.reduce((sum, log) => sum + log.attempt, 0);
    const correct = sessions.reduce((sum, log) => sum + log.correct, 0);
    return {subject, attempts, correct};
  }).filter(row => row.attempts).sort((a,b) => a.correct/a.attempts - b.correct/b.attempts);
  const accuracy = subjectsByAccuracy.map(row => '<div class="row"><div class="grow"><strong>' + row.subject +
    '</strong><small>' + row.correct + ' correct out of ' + row.attempts + ' attempted</small></div><b>' +
    Math.round(100 * row.correct / row.attempts) + '%</b></div>');
  return '<div class="grid"><section class="panel">' + head('Full-length mocks') +
    (rows.length ? '<p>Personal best <strong>' + results.reduce((best, m) => Math.max(best, m.score), -Infinity) +
    ' / 100</strong></p>' + rows.join('') : '<p class="empty">Log your first full-length mock to track your scores over time.</p>') +
    '</section><section class="panel">' + head('Accuracy by subject') +
    (accuracy.length ? '<small>Lowest accuracy first</small>' + accuracy.join('') :
    '<p class="empty">Log questions attempted and answered correctly in a study session to see which subjects need practice.</p>') + '</section></div>';
}

function preferencesForm(type) {
  const close = '<button type="button" class="close" aria-label="Close" data-act="close">×</button>';
  form.dataset.type = type;
  if (type === 'mock') {
    form.innerHTML = head('Log a full-length mock', close) +
      field('Test name', '<input required name="title" maxlength="180" placeholder="e.g. Practice paper 1">') +
      field('Net marks out of 100', '<input required type="number" min="-33.33" max="100" step="0.01" name="score">') +
      field('Test date', '<input required type="date" name="date" max="' + day() + '" value="' + day() + '">') +
      '<button class="btn">Save score</button>';
  } else {
    form.innerHTML = head('Study settings', close) +
      field('Weekly study goal (hours)', '<input required name="hours" type="number" min="1" max="168" value="' + data.weeklyHours + '">') +
      '<button class="btn">Save goal</button><hr><h3>Progress backup</h3><p>Your progress stays in this browser profile. Export a backup to move to another device or domain.</p>' +
      '<div class="backup-actions"><button type="button" class="btn secondary" data-act="backup">Export backup</button>' +
      '<button type="button" class="btn secondary" data-act="restore">Restore backup</button></div>';
  }
  dlg.showModal();
}

function downloadBackup() {
  const blob = new Blob([JSON.stringify({format:'gatepace-1', data}, null, 2)], {type:'application/json'});
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'gatepace-' + day() + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function validateBackup(file) {
  const value = file?.data;
  const textField = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
  const count = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
  const date = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().startsWith(value);
  const subjectDate = row => row && names.includes(row.subject) && date(row.date);
  const list = (rows, predicate) => Array.isArray(rows) && rows.every(predicate);
  const topicKeys = new Set(names.flatMap(s => subjects[s].map(t => s + '|' + t)));
  if (file?.format !== 'gatepace-1' || !value || !count(value.weeklyHours, 1, 168) ||
      !value.topics || typeof value.topics !== 'object' || Array.isArray(value.topics) ||
      !Object.entries(value.topics).every(([key, flag]) => topicKeys.has(key) && typeof flag === 'boolean') ||
      !list(value.tasks, r => subjectDate(r) && textField(r.title,180) && count(r.min,1,10000) && typeof r.done === 'boolean') ||
      !list(value.logs, r => subjectDate(r) && count(r.min,1,10000) && count(r.attempt,0,10000) && count(r.correct,0,r.attempt)) ||
      !list(value.mistakes, r => subjectDate(r) && textField(r.title,180) && textField(r.fix,1500) && typeof r.done === 'boolean') ||
      !list(value.mocks, r => r && date(r.date) && textField(r.title,180) && Number.isFinite(r.score) && r.score >= -33.33 && r.score <= 100)) {
    throw Error('Invalid Gatepace backup');
  }
  return Object.fromEntries(Object.keys(defaults).map(key => [key, value[key]]));
}

document.getElementById('backup-file').onchange = async event => {
  const input = event.target;
  const file = input.files[0];
  if (!file) return;
  try {
    const restored = validateBackup(JSON.parse(await file.text()));
    if (!confirm('Replace the progress in this browser with this backup?')) return;
    localStorage.setItem(key, JSON.stringify(restored));
    Object.assign(data, restored);
    dlg.close();
    render();
  } catch {
    alert('Could not restore the backup. Check the file and available browser storage.');
  } finally {
    input.value = '';
  }
};
