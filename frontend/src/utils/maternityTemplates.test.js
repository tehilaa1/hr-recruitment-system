import { describe, expect, it } from 'vitest';
import {
  buildMaternityMessage,
  buildTeamsAnnouncement,
  insertNoteIntoMessage,
  messageHasNote,
} from './maternityTemplates';

const record = { name: 'דנה לוי', company: '  אופק\nטכנולוגיות ', notes: '' };

describe('company in messages', () => {
  it('shows the company in both email types, on one line', () => {
    for (const type of ['initial', 'full']) {
      expect(buildMaternityMessage(type, record, null).body).toContain('אופק טכנולוגיות');
    }
  });

  it('drops the company line when there is no company', () => {
    for (const company of ['', '   ', undefined]) {
      const { body } = buildMaternityMessage('full', { ...record, company }, null);
      expect(body).not.toContain('• חברה:');
      expect(body).not.toContain('{company}');
      expect(body).not.toMatch(/\n{3,}/);
    }
  });

  it('signs the Teams announcement with the company, without notes', () => {
    const withNote = { ...record, notes: 'הערה פנימית' };
    const text = buildTeamsAnnouncement(withNote, null);
    expect(text).toContain('מכל הצוות באופק טכנולוגיות');
    expect(text).not.toContain('הערה פנימית');
    const noCompany = buildTeamsAnnouncement({ ...withNote, company: '' }, null);
    expect(noCompany).not.toContain('מכל הצוות');
    expect(noCompany).not.toContain('{company}');
  });

  it('keeps other placeholders on a line when the company is empty', () => {
    const settings = { templates: { initial_body: '{name} {company}' } };
    expect(buildMaternityMessage('initial', { name: 'דנה' }, settings).body).toBe('דנה');
  });
});

describe('insertNoteIntoMessage', () => {
  const note = 'מעדיפה שליחות בבוקר';

  it('inserts before a trailing sign-off', () => {
    expect(insertNoteIntoMessage('שלום,\n\nמזל טוב!\n\nתודה,', note)).toBe(
      `שלום,\n\nמזל טוב!\n\nהערות: ${note}\n\nתודה,`
    );
  });

  it('appends at the end otherwise', () => {
    expect(insertNoteIntoMessage('מזל טוב!\n', note)).toBe(`מזל טוב!\n\nהערות: ${note}`);
    expect(insertNoteIntoMessage('', note)).toBe(`הערות: ${note}`);
  });

  it('never adds the same note twice and ignores empty notes', () => {
    const once = insertNoteIntoMessage('מזל טוב!', note);
    expect(insertNoteIntoMessage(once, note)).toBe(once);
    expect(messageHasNote(once, note)).toBe(true);
    expect(insertNoteIntoMessage('מזל טוב!', '  ')).toBe('מזל טוב!');
    expect(messageHasNote('מזל טוב!', '')).toBe(false);
  });

  it('detects notes already rendered into the full message', () => {
    const { body } = buildMaternityMessage('full', { ...record, notes: note }, null);
    expect(messageHasNote(body, note)).toBe(true);
  });
});
