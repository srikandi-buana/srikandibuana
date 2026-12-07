export function isLetterDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '1900-01-01') return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function parseLetterCorrection(form: FormData) {
  const get = (key: string) => String(form.get(key) ?? '').trim();
  const id = get('id');
  const version = get('version');
  const subject = get('subject').replace(/\s+/g, ' ');
  const counterpart = get('counterpart').replace(/\s+/g, ' ');
  const number = get('number');
  const assignee = get('assignee');
  const date = get('letter_date');
  const reason = get('reason');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id) ||
      !version || version.length > 64 || !Number.isFinite(Date.parse(version)) ||
      subject.length < 3 || subject.length > 300 || counterpart.length < 2 || counterpart.length > 200 ||
      number.length > 100 || /[\r\n]/.test(number) || assignee.length < 2 || assignee.length > 120 ||
      !isLetterDate(date) || reason.length < 10 || reason.length > 1000) return null;
  return { id, version, subject, counterpart, number, assignee, date, reason };
}
