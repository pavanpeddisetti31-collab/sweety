import React, { useState } from 'react';
import { ArrowRight, LockKeyhole, Sprout, Eye, EyeOff, LoaderCircle } from 'lucide-react';
import { api } from './api.js';
import { Brand } from './components.jsx';

export default function Auth({ onAuth }) {
  const [register, setRegister] = useState(false),
    [show, setShow] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState(''),
    [errors, setErrors] = useState({}),
    [busy, setBusy] = useState(false);
  async function submit(e, demo = false) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setErrors({});
    try {
      const data = await api(`/auth/${demo || !register ? 'login' : 'register'}`, {
        method: 'POST',
        body: demo ? { email: 'demo@sweety.local', password: 'SweetyDemo!2027' } : form,
      });
      onAuth(data.user);
    } catch (e) {
      setError(e.message);
      setErrors(e.errors || {});
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth-page">
      <section className="auth-story">
        <Brand light />
        <div className="story-copy">
          <span className="story-kicker">
            <span /> A LITTLE CARE, EVERY DAY
          </span>
          <h1>
            Small check-ins.
            <br />A clearer picture.
          </h1>
          <p>
            Your daily readings, thoughtfully brought together.
            <br />
            Make room for a little more clarity.
          </p>
        </div>
        <div className="journal-art" aria-hidden="true">
          <div className="art-orbit orbit-one" />
          <div className="art-orbit orbit-two" />
          <div className="art-card">
            <span className="art-label">
              <span className="art-dot" /> MY DAILY JOURNAL
            </span>
            <div className="art-number">
              108<span>mg/dl</span>
            </div>
            <div className="art-caption">A moment for yourself.</div>
            <svg viewBox="0 0 300 100">
              <path
                d="M0 75 C25 75 25 25 50 35 S85 85 110 62 S145 15 170 35 S205 70 230 45 S265 20 300 35"
                fill="none"
                stroke="#b6d6b9"
                strokeWidth="3"
              />
              <circle cx="170" cy="35" r="6" fill="#edaa78" stroke="#fff" strokeWidth="3" />
            </svg>
            <div className="art-card-footer">
              <span>MON</span>
              <span>TUE</span>
              <span>WED</span>
              <span>THU</span>
              <span>FRI</span>
            </div>
          </div>
          <span className="floating-leaf">
            <Sprout size={45} strokeWidth={1.1} />
          </span>
          <span className="art-note">One day at a time.</span>
        </div>
        <div className="story-footer">
          <LockKeyhole size={15} /> Your readings. Your space.
        </div>
      </section>
      <section className="auth-form-side">
        <div className="auth-mobile-brand">
          <Brand />
        </div>
        <div className="auth-form-wrap">
          <span className="eyebrow">WELCOME TO YOUR DAILY JOURNAL</span>
          <h2>{register ? 'A fresh start.' : 'Good to see you.'}</h2>
          <p className="auth-subtitle">
            {register
              ? 'Create your own space for everyday check-ins.'
              : 'Sign in and pick up where you left off.'}
          </p>
          <form onSubmit={submit} noValidate>
            {error && (
              <div className="error-banner" role="alert">
                {error}
              </div>
            )}
            {register && (
              <label className="field">
                Your name
                <input
                  autoComplete="name"
                  name="name"
                  value={form.name}
                  maxLength={80}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Alex Morgan"
                  disabled={busy}
                  aria-invalid={!!errors.name}
                />
                {errors.name && <span className="field-error">{errors.name}</span>}
              </label>
            )}
            <label className="field">
              Email address
              <input
                autoComplete="email"
                type="email"
                name="email"
                value={form.email}
                maxLength={254}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="you@example.com"
                disabled={busy}
                aria-invalid={!!errors.email}
              />
              {errors.email && <span className="field-error">{errors.email}</span>}
            </label>
            <label className="field">
              Password
              <div className="password-input">
                <input
                  autoComplete={register ? 'new-password' : 'current-password'}
                  type={show ? 'text' : 'password'}
                  name="password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder={register ? 'At least 10 characters' : 'Enter your password'}
                  disabled={busy}
                  aria-invalid={!!errors.password}
                />
                <button
                  type="button"
                  className="icon-button"
                  aria-label={show ? 'Hide password' : 'Show password'}
                  onClick={() => setShow(!show)}
                >
                  {show ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {errors.password && <span className="field-error">{errors.password}</span>}
            </label>
            <button className="button primary auth-submit" disabled={busy}>
              {busy ? (
                <LoaderCircle size={19} className="spin" />
              ) : (
                <>
                  {register ? 'Create account' : 'Sign in'}
                  <ArrowRight size={18} />
                </>
              )}
            </button>
          </form>
          <p className="auth-switch">
            {register ? 'Already have an account?' : 'New to Sweety?'}{' '}
            <button
              className="text-button"
              disabled={busy}
              onClick={() => {
                setRegister(!register);
                setError('');
                setErrors({});
              }}
            >
              {register ? 'Sign in' : 'Create an account'}
            </button>
          </p>
          <div className="demo-divider">
            <span />
            JUST LOOKING AROUND?
            <span />
          </div>
          <button className="button demo-button" disabled={busy} onClick={(e) => submit(e, true)}>
            Explore the demo
            <ArrowRight size={16} />
          </button>
          <p className="demo-caption">
            A shared demo with fictional readings. Please use a separate account for your own data.
          </p>
        </div>
        <p className="auth-footnote">A personal journal. No medical interpretation.</p>
      </section>
    </main>
  );
}
