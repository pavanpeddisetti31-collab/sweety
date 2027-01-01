import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  BookOpen,
  ChartNoAxesCombined,
  Plus,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Sun,
  Coffee,
  Utensils,
  Moon,
  Pencil,
  Trash2,
  LogOut,
  ShieldCheck,
  Sprout,
  Check,
  Menu,
  Download,
  RefreshCw,
  X,
} from 'lucide-react';
import { api } from './api.js';
import Auth from './Auth.jsx';
import ReadingForm from './ReadingForm.jsx';
import {
  Brand,
  Busy,
  Empty,
  Stats,
  Trend,
  Modal,
  SLOTS,
  formatDate,
  shiftDate,
} from './components.jsx';

const SLOT_ICONS = [Sun, Coffee, Utensils, Moon];
const REPORT_NAMES = { daily: 'Daily', mtd: 'Month to date', monthly: 'Previous month' };
export default function App() {
  const [session, setSession] = useState(null),
    [startup, setStartup] = useState(true),
    [startupError, setStartupError] = useState('');
  const [tab, setTab] = useState('overview'),
    [date, setDate] = useState(''),
    [type, setType] = useState('mtd');
  const [daily, setDaily] = useState(null),
    [report, setReport] = useState(null),
    [history, setHistory] = useState(null),
    [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false),
    [error, setError] = useState(''),
    [refresh, setRefresh] = useState(0);
  const [form, setForm] = useState(null),
    [deleting, setDeleting] = useState(null),
    [deleteBusy, setDeleteBusy] = useState(false);
  const [toast, setToast] = useState(''),
    [menu, setMenu] = useState(false);
  async function bootstrap() {
    setStartup(true);
    setStartupError('');
    try {
      const data = await api('/auth/me');
      setSession(data);
      setDate(data.today);
    } catch {
      setStartupError(
        'We couldn’t connect to Sweety. Check that the server is running, then try again.',
      );
    } finally {
      setStartup(false);
    }
  }
  useEffect(() => {
    bootstrap();
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 5000);
    return () => clearTimeout(timer);
  }, [toast]);
  // Keep the date limit in sync if the app remains open across midnight.
  useEffect(() => {
    const update = () =>
      api('/auth/me')
        .then((s) => setSession(s))
        .catch(() => {});
    const timer = setInterval(update, 60000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!session?.user || !date) return;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    const options = { signal: controller.signal };
    Promise.all([
      api(`/reports?type=daily&date=${date}`, options),
      api(`/reports?type=${type}&date=${date}`, options),
      api(`/readings?page=${page}&limit=12`, options),
    ])
      .then(([d, r, h]) => {
        setDaily(d);
        setReport(r);
        setHistory(h);
      })
      .catch((e) => {
        if (e.name === 'AbortError') return;
        if (e.status === 401) bootstrap();
        else setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [session?.user?.id, date, type, page, refresh]);
  useEffect(() => {
    if (history && page > 1 && !history.readings.length) setPage((p) => p - 1);
  }, [history, page]);
  async function logout() {
    try {
      await api('/auth/logout', { method: 'POST' });
      setDaily(null);
      setReport(null);
      setHistory(null);
      setTab('overview');
      setPage(1);
      await bootstrap();
    } catch (e) {
      setError(e.message);
    }
  }
  async function deleteReading() {
    setDeleteBusy(true);
    setError('');
    try {
      await api(`/readings/${deleting.id}`, { method: 'DELETE' });
      setDeleting(null);
      setRefresh((r) => r + 1);
      setToast('Reading deleted.');
    } catch (e) {
      setError(e.message);
      setDeleting(null);
    } finally {
      setDeleteBusy(false);
    }
  }
  function add(slot) {
    setForm({
      date,
      slot:
        slot || SLOTS.find((s) => !daily?.readings.some((r) => r.slot === s.key))?.key || 'fasting',
    });
  }
  function navigate(next) {
    if (next === 'overview' && type === 'daily') setType('mtd');
    setTab(next);
    setMenu(false);
  }
  function download() {
    if (!report?.stats.count) return;
    const lines = [
      ['Sweety report', REPORT_NAMES[type]],
      ['From', report.range.start],
      ['To', report.range.end],
      [],
      ['Date', 'Average (mg/dl)', 'Lowest (mg/dl)', 'Highest (mg/dl)', 'Reading count'],
      ...report.trend.map((r) => [r.date, r.average.toFixed(1), r.lowest, r.highest, r.count]),
    ];
    const url = URL.createObjectURL(
      new Blob([lines.map((r) => r.join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = `sweety-${type}-${date}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  if (startup)
    return (
      <main className="startup">
        <Brand />
        <Busy />
      </main>
    );
  if (startupError)
    return (
      <main className="startup">
        <Brand />
        <p role="alert">{startupError}</p>
        <button className="button primary" onClick={bootstrap}>
          Try again
        </button>
      </main>
    );
  if (!session?.user)
    return (
      <Auth
        onAuth={(user) => {
          setSession((s) => ({ ...s, user }));
          setRefresh((r) => r + 1);
        }}
      />
    );
  const isToday = date === session.today,
    firstName = session.user.name.split(' ')[0];
  const reportLabel = report
    ? `${formatDate(report.range.start)} – ${formatDate(report.range.end)}`
    : '';
  const nav = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'journal', label: 'My journal', icon: BookOpen },
    { id: 'reports', label: 'Reports', icon: ChartNoAxesCombined },
  ];
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      {menu && (
        <button
          className="sidebar-scrim"
          aria-label="Close navigation"
          onClick={() => setMenu(false)}
        />
      )}
      <aside className={`sidebar ${menu ? 'open' : ''}`}>
        <Brand />
        <div className="sidebar-divider" />
        <span className="nav-heading">YOUR SPACE</span>
        <nav aria-label="Main navigation">
          {nav.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className={`nav-item ${tab === id ? 'active' : ''}`}
              onClick={() => navigate(id)}
              aria-current={tab === id ? 'page' : undefined}
            >
              <Icon size={20} strokeWidth={1.7} />
              {label}
              {tab === id && <span className="nav-dot" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-note">
          <span className="note-leaf">
            <Sprout size={28} strokeWidth={1.3} />
          </span>
          <h3>
            A little consistency.
            <br />A little more clarity.
          </h3>
          <p>
            Every reading adds a piece
            <br />
            to your personal picture.
          </p>
        </div>
        <div className="sidebar-bottom">
          <ShieldCheck size={17} />
          <span>Private by design</span>
          <small>Only your account sees your journal.</small>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="icon-button mobile-menu"
              aria-label="Open navigation"
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              <Menu size={21} />
            </button>
            <span className="breadcrumb">
              My workspace <span>/</span> <strong>{nav.find((n) => n.id === tab).label}</strong>
            </span>
          </div>
          <div className="topbar-right">
            <span className="today-label">
              <CalendarDays size={15} />
              {formatDate(session.today)}
            </span>
            <span className="topbar-separator" />
            <div className="avatar" aria-hidden="true">
              {session.user.name
                .split(' ')
                .slice(0, 2)
                .map((n) => n[0])
                .join('')}
            </div>
            <div className="profile-text">
              <strong>{session.user.name}</strong>
              <small>Personal account</small>
            </div>
            <button className="icon-button" aria-label="Sign out" title="Sign out" onClick={logout}>
              <LogOut size={17} />
            </button>
          </div>
        </header>
        <main id="main" className="main-content">
          <div className="page-heading">
            <div>
              <div className="eyebrow">
                <span className="tiny-line" />
                {tab === 'overview'
                  ? 'ONE DAY AT A TIME'
                  : tab === 'journal'
                    ? 'YOUR EVERYDAY CHECK-INS'
                    : 'A CLEARER PICTURE'}
              </div>
              <h1>
                {tab === 'overview' ? (
                  <>
                    Hello, {firstName}
                    <span className="heading-spark">✳</span>
                  </>
                ) : tab === 'journal' ? (
                  'Your little check-ins.'
                ) : (
                  'See the bigger picture.'
                )}
              </h1>
              <p>
                {tab === 'overview'
                  ? 'A little care today. A clearer picture tomorrow.'
                  : tab === 'journal'
                    ? 'Every reading, in one thoughtful place.'
                    : 'Simple summaries of the readings you’ve recorded.'}
              </p>
            </div>
            <button className="button primary add-top" onClick={() => add()} disabled={loading}>
              <Plus size={18} />
              Add reading
            </button>
          </div>
          {session.user.email === 'demo@sweety.local' && (
            <div className="demo-banner">
              <span>
                <span className="demo-tag">DEMO</span>You’re exploring a shared journal with
                fictional readings.
              </span>
              <small>Use your own account for personal data.</small>
            </div>
          )}
          {error && (
            <div className="error-banner page-error" role="alert">
              <span>{error}</span>
              <button className="text-button" onClick={() => setRefresh((r) => r + 1)}>
                <RefreshCw size={15} />
                Try again
              </button>
            </div>
          )}
          {tab !== 'journal' && (
            <div className="date-toolbar">
              <div className="section-context">
                <span className="green-dot" />
                {isToday ? 'Today’s check-in' : 'Your selected day'}
                <span className="context-weekday">{formatDate(date, { weekday: 'long' })}</span>
              </div>
              <div className="date-controls">
                <button
                  className="icon-button"
                  aria-label="Previous day"
                  disabled={loading || date <= '1900-02-01'}
                  onClick={() => setDate(shiftDate(date, -1))}
                >
                  <ChevronLeft size={17} />
                </button>
                <label className="date-input">
                  <CalendarDays size={16} />
                  <input
                    aria-label="Selected date"
                    type="date"
                    value={date}
                    min="1900-02-01"
                    max={session.today}
                    onChange={(e) => {
                      if (
                        e.target.value &&
                        e.target.value <= session.today &&
                        e.target.value >= '1900-02-01'
                      )
                        setDate(e.target.value);
                    }}
                  />
                </label>
                <button
                  className="icon-button"
                  aria-label="Next day"
                  disabled={isToday || loading}
                  onClick={() => setDate(shiftDate(date, 1))}
                >
                  <ChevronRight size={17} />
                </button>
                {!isToday && (
                  <button className="text-button" onClick={() => setDate(session.today)}>
                    Today
                  </button>
                )}
              </div>
            </div>
          )}
          {tab === 'overview' && (
            <>
              <Stats stats={daily?.stats} loading={loading} />
              <div className="overview-grid">
                <section className="panel trend-panel">
                  <div className="panel-heading">
                    <div>
                      <h2>
                        Your glucose, over time
                        <span className="heading-dot" />
                      </h2>
                      <p>{reportLabel}</p>
                    </div>
                    <select
                      className="compact-select"
                      aria-label="Chart period"
                      value={type === 'daily' ? 'mtd' : type}
                      onChange={(e) => setType(e.target.value)}
                    >
                      <option value="mtd">Month to date</option>
                      <option value="monthly">Previous month</option>
                    </select>
                  </div>
                  <div className="chart-legend">
                    <span />
                    Daily average <small>mg/dl</small>
                  </div>
                  {loading ? <Busy /> : <Trend report={report} />}
                </section>
                <section className="daily-card">
                  <div className="daily-card-top">
                    <span className="eyebrow">LITTLE STEPS, EVERY DAY</span>
                    <Sprout size={26} strokeWidth={1.3} />
                  </div>
                  <h2>
                    Your day,
                    <br />
                    coming together.
                  </h2>
                  <p>
                    Four moments to pause
                    <br />
                    and check in with yourself.
                  </p>
                  <div className="completion-count">
                    {loading ? '—' : (daily?.stats.count ?? 0)}
                    <span>/ 4</span>
                  </div>
                  <span className="completion-caption">
                    readings recorded {isToday ? 'today' : 'this day'}
                  </span>
                  <div
                    className="completion-blocks"
                    role="img"
                    aria-label={`${daily?.stats.count ?? 0} of 4 readings recorded`}
                  >
                    {SLOTS.map((s) => (
                      <span
                        key={s.key}
                        className={daily?.readings.some((r) => r.slot === s.key) ? 'filled' : ''}
                      />
                    ))}
                  </div>
                  <div className="daily-card-bottom">
                    <span>
                      {daily?.stats.count === 4
                        ? 'All four moments, recorded.'
                        : 'Make room for a little care.'}
                    </span>
                    <span aria-hidden="true">↗</span>
                  </div>
                </section>
              </div>
              <section className="panel readings-panel">
                <div className="panel-heading">
                  <div>
                    <h2>{isToday ? 'Today’s readings' : 'Readings for this day'}</h2>
                    <p>Small moments. All in one place.</p>
                  </div>
                  <button className="text-button" onClick={() => navigate('journal')}>
                    View journal
                    <ArrowRight size={15} />
                  </button>
                </div>
                {loading ? (
                  <Busy />
                ) : (
                  <div className="day-slots">
                    {SLOTS.map((slot, i) => {
                      const reading = daily?.readings.find((r) => r.slot === slot.key),
                        Icon = SLOT_ICONS[i];
                      return (
                        <article
                          className={`day-slot ${reading ? 'has-reading' : ''}`}
                          key={slot.key}
                        >
                          <div className="day-slot-heading">
                            <span className={`slot-icon slot-${i}`}>
                              <Icon size={20} strokeWidth={1.6} />
                            </span>
                            <span className="slot-state">
                              {reading ? (
                                <>
                                  <span />
                                  Recorded
                                </>
                              ) : (
                                'Not recorded'
                              )}
                            </span>
                          </div>
                          <h3>{slot.label}</h3>
                          <p>{slot.time}</p>
                          {reading ? (
                            <>
                              <div className="slot-reading">
                                {reading.value}
                                <span>mg/dl</span>
                              </div>
                              <div className="slot-actions">
                                <button
                                  className="text-button"
                                  onClick={() => setForm(reading)}
                                  aria-label={`Edit ${slot.label} reading`}
                                >
                                  <Pencil size={13} />
                                  Edit reading
                                </button>
                                <button
                                  className="icon-button"
                                  onClick={() => setDeleting(reading)}
                                  aria-label={`Delete ${slot.label} reading`}
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </>
                          ) : (
                            <>
                              <div className="slot-no-reading">
                                —<span>mg/dl</span>
                              </div>
                              <button className="slot-add" onClick={() => add(slot.key)}>
                                <Plus size={14} />
                                Add reading
                              </button>
                            </>
                          )}
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          )}
          {tab === 'journal' && (
            <section className="panel journal-panel">
              <div className="panel-heading">
                <div>
                  <h2>A record of your everyday.</h2>
                  <p>{history?.total ?? 0} readings in your journal · newest days first</p>
                </div>
                <span className="pill">
                  <BookOpen size={14} />
                  Your readings
                </span>
              </div>
              {loading ? (
                <Busy />
              ) : !history?.readings.length ? (
                <Empty
                  action={
                    <button className="button primary" onClick={() => add()}>
                      Add your first reading
                    </button>
                  }
                />
              ) : (
                <>
                  <div className="table-scroll">
                    <table className="journal-table">
                      <caption className="sr-only">Your recorded glucose readings</caption>
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Time slot</th>
                          <th>Glucose value</th>
                          <th className="actions-heading">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {history.readings.map((r) => {
                          const i = SLOTS.findIndex((s) => s.key === r.slot),
                            Icon = SLOT_ICONS[i];
                          return (
                            <tr key={r.id}>
                              <td>
                                <strong>
                                  {formatDate(r.date, { day: 'numeric', month: 'short' })}
                                </strong>
                                <span className="table-secondary">
                                  {formatDate(r.date, { year: 'numeric', weekday: 'long' })}
                                </span>
                              </td>
                              <td>
                                <span className="table-slot">
                                  <span className={`slot-icon slot-${i}`}>
                                    <Icon size={17} />
                                  </span>
                                  {SLOTS[i].label}
                                </span>
                              </td>
                              <td>
                                <strong className="table-value">{r.value}</strong>
                                <span className="unit">mg/dl</span>
                              </td>
                              <td>
                                <div className="table-actions">
                                  <button
                                    className="icon-button"
                                    aria-label={`Edit ${r.date} ${SLOTS[i].label}`}
                                    onClick={() => setForm(r)}
                                  >
                                    <Pencil size={16} />
                                  </button>
                                  <button
                                    className="icon-button danger-hover"
                                    aria-label={`Delete ${r.date} ${SLOTS[i].label}`}
                                    onClick={() => setDeleting(r)}
                                  >
                                    <Trash2 size={16} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <div className="pagination">
                    <span>
                      Showing {(page - 1) * 12 + 1}–{Math.min(page * 12, history.total)} of{' '}
                      {history.total}
                    </span>
                    <div>
                      <button
                        className="button secondary"
                        disabled={page === 1}
                        onClick={() => setPage((p) => p - 1)}
                      >
                        <ChevronLeft size={15} />
                        Previous
                      </button>
                      <span>
                        Page {page} of {history.totalPages}
                      </span>
                      <button
                        className="button secondary"
                        disabled={page >= history.totalPages}
                        onClick={() => setPage((p) => p + 1)}
                      >
                        Next
                        <ChevronRight size={15} />
                      </button>
                    </div>
                  </div>
                </>
              )}
            </section>
          )}
          {tab === 'reports' && (
            <>
              <div className="report-toolbar">
                <div className="segmented" aria-label="Report period">
                  {Object.entries(REPORT_NAMES).map(([key, label]) => (
                    <button
                      key={key}
                      className={type === key ? 'selected' : ''}
                      aria-pressed={type === key}
                      onClick={() => setType(key)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  className="button secondary"
                  disabled={loading || !report?.stats.count}
                  onClick={download}
                >
                  <Download size={16} />
                  Export CSV
                </button>
              </div>
              <div className="report-intro">
                <h2>{REPORT_NAMES[type]} report</h2>
                <p>{reportLabel}</p>
                <small>
                  {type === 'daily'
                    ? 'Readings on the selected date.'
                    : type === 'mtd'
                      ? 'From the first of the selected month through the selected date.'
                      : 'The complete calendar month before the selected date’s month.'}
                </small>
              </div>
              <Stats stats={report?.stats} loading={loading} />
              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h2>{type === 'daily' ? 'Every moment of your day' : 'Your daily averages'}</h2>
                    <p>
                      {type === 'daily'
                        ? 'Each recorded time slot, in order.'
                        : 'Days without readings are omitted. Lines connect recorded days.'}
                    </p>
                  </div>
                  <span className="pill">mg/dl</span>
                </div>
                {loading ? (
                  <Busy />
                ) : !report?.stats.count ? (
                  <Empty
                    title="Nothing recorded in this period yet."
                    text="Choose another date or add a reading to see a summary."
                  />
                ) : type === 'daily' ? (
                  <div className="table-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>Time slot</th>
                          <th>Glucose value</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.readings.map((r) => (
                          <tr key={r.id}>
                            <td>{SLOTS.find((s) => s.key === r.slot).label}</td>
                            <td>
                              <strong>{r.value}</strong>
                              <span className="unit">mg/dl</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <Trend report={report} />
                )}
              </section>
            </>
          )}
          <footer className="app-footer">
            <span>
              <span className="footer-spark">✳</span>A little clarity, every day.
            </span>
            <span>
              Personal journal · No medical interpretation<span className="footer-dot">·</span>
              {session.timeZone}
            </span>
          </footer>
        </main>
      </div>
      {form && (
        <ReadingForm
          initial={form}
          today={session.today}
          onClose={() => setForm(null)}
          onSaved={(message) => {
            setForm(null);
            setToast(message);
            setRefresh((r) => r + 1);
          }}
        />
      )}
      {deleting && (
        <Modal
          title="Delete this reading?"
          description={`${SLOTS.find((s) => s.key === deleting.slot)?.label} · ${formatDate(deleting.date)} · ${deleting.value} mg/dl. This action cannot be undone.`}
          onClose={() => setDeleting(null)}
          busy={deleteBusy}
        >
          <div className="modal-actions">
            <button
              className="button secondary"
              disabled={deleteBusy}
              onClick={() => setDeleting(null)}
            >
              Keep reading
            </button>
            <button className="button danger" disabled={deleteBusy} onClick={deleteReading}>
              {deleteBusy ? 'Deleting…' : 'Delete reading'}
            </button>
          </div>
        </Modal>
      )}
      {toast && (
        <div className="toast" role="status">
          <span>
            <Check size={17} />
          </span>
          {toast}
          <button
            className="icon-button"
            aria-label="Dismiss notification"
            onClick={() => setToast('')}
          >
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
