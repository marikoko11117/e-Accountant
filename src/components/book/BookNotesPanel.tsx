import React, { useState, useEffect } from 'react';

interface BookNotesPanelProps {
  storageKey: string;
}

export const BookNotesPanel: React.FC<BookNotesPanelProps> = ({ storageKey }) => {
  const [notes, setNotes] = useState<string>(() => {
    try {
      return localStorage.getItem(storageKey) || '';
    } catch {
      return '';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, notes);
    } catch {
      // ignore storage quota errors
    }
  }, [storageKey, notes]);

  return (
    <div className="space-y-2.5 text-xs">
      <p className="text-[11px] text-slate-500 dark:text-slate-400">
        Keep reminders for follow-up receipts or reconciling items. Notes stay saved even if you minimize or close this panel.
      </p>
      <textarea
        rows={6}
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder="Jot down quick bookkeeping notes, missing receipt reminders, or vendor questions…"
        className="w-full neo-inset p-3 text-xs text-slate-900 dark:text-white focus:outline-none resize-y"
      />
      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
        <span>Saved automatically</span>
        {notes.trim().length > 0 && (
          <button
            type="button"
            onClick={() => setNotes('')}
            className="text-rose-600 dark:text-rose-400 hover:underline font-medium"
          >
            Clear notes
          </button>
        )}
      </div>
    </div>
  );
};
