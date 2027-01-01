import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import ReadingForm from '../client/ReadingForm.jsx';
import { api } from '../client/api.js';
vi.mock('../client/api.js', () => ({ api: vi.fn() }));
beforeEach(() => vi.clearAllMocks());
const renderForm = (props) =>
  render(
    <ReadingForm
      initial={{ date: '2027-01-15', slot: 'fasting' }}
      today="2027-01-15"
      onClose={vi.fn()}
      onSaved={vi.fn()}
      {...props}
    />,
  );
describe('reading form', () => {
  it('shows an accessible dialog and rejects a missing value', async () => {
    const user = userEvent.setup();
    renderForm();
    expect(screen.getByRole('dialog', { name: 'A little check-in.' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save reading' }));
    expect(screen.getByText('Please enter a glucose value.')).toBeInTheDocument();
    expect(api).not.toHaveBeenCalled();
  });
  it('rejects fractions and out-of-range values before sending', async () => {
    const user = userEvent.setup();
    renderForm();
    const input = screen.getByRole('spinbutton');
    for (const value of ['39', '601', '100.5']) {
      await user.clear(input);
      await user.type(input, value);
      await user.click(screen.getByRole('button', { name: 'Save reading' }));
      expect(screen.getByText(/Value must be a whole number/)).toBeInTheDocument();
    }
    expect(api).not.toHaveBeenCalled();
  });
  it('sends the chosen slot and a numeric value and confirms success', async () => {
    const user = userEvent.setup(),
      onSaved = vi.fn();
    api.mockResolvedValueOnce({});
    renderForm({ onSaved });
    await user.click(screen.getByRole('radio', { name: /After lunch/ }));
    await user.type(screen.getByRole('spinbutton'), '140');
    await user.click(screen.getByRole('button', { name: 'Save reading' }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith('/readings', {
        method: 'POST',
        body: { date: '2027-01-15', slot: 'after_lunch', value: 140 },
      }),
    );
    expect(onSaved).toHaveBeenCalled();
  });
  it('preserves the input and shows a duplicate error returned by the server', async () => {
    const user = userEvent.setup();
    api.mockRejectedValueOnce(
      Object.assign(new Error('Duplicate reading'), {
        errors: { slot: 'You already have a reading for this slot.' },
      }),
    );
    renderForm();
    await user.type(screen.getByRole('spinbutton'), '108');
    await user.click(screen.getByRole('button', { name: 'Save reading' }));
    expect(
      await screen.findByText('You already have a reading for this slot.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('spinbutton')).toHaveValue(108);
  });
  it('updates an existing reading using PUT', async () => {
    const user = userEvent.setup();
    api.mockResolvedValueOnce({});
    renderForm({ initial: { id: 7, date: '2027-01-14', slot: 'after_dinner', value: 150 } });
    await user.clear(screen.getByRole('spinbutton'));
    await user.type(screen.getByRole('spinbutton'), '155');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith('/readings/7', {
        method: 'PUT',
        body: { date: '2027-01-14', slot: 'after_dinner', value: 155 },
      }),
    );
  });
  it('closes with Escape and traps keyboard focus inside the dialog', async () => {
    const user = userEvent.setup(),
      onClose = vi.fn();
    renderForm({ onClose });
    await user.keyboard('{Shift>}{Tab}{/Shift}');
    expect(screen.getByRole('button', { name: 'Save reading' })).toHaveFocus();
    await user.keyboard('{Tab}');
    expect(screen.getByRole('button', { name: 'Close dialog' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();
  });
});
