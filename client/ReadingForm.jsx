import React, { useState } from 'react';
import { LoaderCircle, Check } from 'lucide-react';
import { api } from './api.js';
import { Modal, SLOTS } from './components.jsx';

export default function ReadingForm({ initial, today, onClose, onSaved }) {
  const [form, setForm] = useState({
    date: initial?.date || today,
    slot: initial?.slot || 'fasting',
    value: initial?.value ?? '',
  });
  const [errors, setErrors] = useState({}),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const editing = !!initial?.id;
  function change(key, value) {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
    setError('');
  }
  async function submit(e) {
    e.preventDefault();
    const validation = {};
    if (!form.date) validation.date = 'Please choose a date.';
    else if (form.date > today) validation.date = 'Date cannot be in the future.';
    if (form.value === '') validation.value = 'Please enter a glucose value.';
    else if (
      !Number.isInteger(Number(form.value)) ||
      Number(form.value) < 40 ||
      Number(form.value) > 600
    )
      validation.value = 'Value must be a whole number between 40 and 600 mg/dl.';
    if (Object.keys(validation).length) {
      setErrors(validation);
      return;
    }
    setBusy(true);
    setError('');
    try {
      await api(editing ? `/readings/${initial.id}` : '/readings', {
        method: editing ? 'PUT' : 'POST',
        body: { ...form, value: Number(form.value) },
      });
      onSaved(editing ? 'Reading updated.' : 'Reading saved. One little check-in, done.');
    } catch (err) {
      setErrors(err.errors || {});
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      title={editing ? 'Edit your reading' : 'A little check-in.'}
      description="Add your glucose reading, just as it appears on your meter."
      onClose={onClose}
      busy={busy}
    >
      <form onSubmit={submit} noValidate>
        {error && (
          <div className="error-banner" role="alert">
            {error}
          </div>
        )}
        <label className="field">
          Date
          <input
            type="date"
            name="date"
            value={form.date}
            min="1900-01-01"
            max={today}
            onChange={(e) => change('date', e.target.value)}
            aria-invalid={!!errors.date}
            aria-describedby={errors.date ? 'date-error' : undefined}
            disabled={busy}
          />
          {errors.date && (
            <span className="field-error" id="date-error" role="alert">
              {errors.date}
            </span>
          )}
        </label>
        <fieldset className="slot-fieldset" disabled={busy}>
          <legend>Time slot</legend>
          <div className="slot-picker">
            {SLOTS.map((s, index) => (
              <label key={s.key} className={form.slot === s.key ? 'selected' : ''}>
                <input
                  type="radio"
                  name="slot"
                  value={s.key}
                  checked={form.slot === s.key}
                  onChange={() => change('slot', s.key)}
                />
                <span className="slot-number">0{index + 1}</span>
                <span>{s.label}</span>
                {form.slot === s.key && <Check size={16} />}
              </label>
            ))}
          </div>
          {errors.slot && (
            <p className="field-error" role="alert">
              {errors.slot}
            </p>
          )}
        </fieldset>
        <label className="field">
          Glucose value
          <div className="input-with-unit">
            <input
              autoComplete="off"
              type="number"
              inputMode="numeric"
              name="value"
              placeholder="e.g. 108"
              min="40"
              max="600"
              step="1"
              value={form.value}
              onChange={(e) => change('value', e.target.value)}
              aria-invalid={!!errors.value}
              aria-describedby={errors.value ? 'value-error' : 'value-hint'}
              disabled={busy}
            />
            <span>mg/dl</span>
          </div>
          {errors.value ? (
            <span className="field-error" id="value-error" role="alert">
              {errors.value}
            </span>
          ) : (
            <span className="field-hint" id="value-hint">
              A whole number from 40 to 600. One reading per slot, per day.
            </span>
          )}
        </label>
        <div className="modal-actions">
          <button type="button" className="button secondary" disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button primary" disabled={busy}>
            {busy && <LoaderCircle size={17} className="spin" />}
            {busy ? 'Saving…' : editing ? 'Save changes' : 'Save reading'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
