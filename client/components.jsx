import React, { useEffect, useRef } from 'react';
import { X, LoaderCircle, ArrowDownLeft, ArrowUpRight, Activity, Hash } from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';

export const SLOTS = [
  { key: 'fasting', label: 'Morning (fasting)', short: 'Fasting', time: 'Before breakfast' },
  {
    key: 'after_breakfast',
    label: 'After breakfast',
    short: 'Breakfast',
    time: 'After your morning meal',
  },
  { key: 'after_lunch', label: 'After lunch', short: 'Lunch', time: 'After your midday meal' },
  { key: 'after_dinner', label: 'After dinner', short: 'Dinner', time: 'After your evening meal' },
];
export function formatDate(date, options = { day: 'numeric', month: 'short', year: 'numeric' }) {
  return new Intl.DateTimeFormat('en-GB', options).format(new Date(`${date}T12:00:00`));
}
export function shiftDate(date, offset) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}
export function Brand({ light = false }) {
  return (
    <a className={`brand ${light ? 'brand-light' : ''}`} href="#" aria-label="Sweety home">
      <span className="brand-symbol" aria-hidden="true">
        s<span>✦</span>
      </span>
      <span>
        sweety<span className="brand-dot">.</span>
      </span>
    </a>
  );
}
export function Busy({ label = 'Loading your journal…' }) {
  return (
    <div className="busy" role="status">
      <LoaderCircle className="spin" size={22} />
      {label}
    </div>
  );
}
export function Empty({
  title = 'A fresh page for your day.',
  text = 'Add your first reading to start seeing your day take shape.',
  action,
}) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <Activity size={25} />
      </span>
      <h3>{title}</h3>
      <p>{text}</p>
      {action}
    </div>
  );
}
export function Stats({ stats, loading }) {
  const cards = [
    {
      label: 'Average glucose',
      value: stats?.average?.toFixed(1),
      icon: Activity,
      className: 'average',
      unit: 'mg/dl',
      note: 'Across recorded readings',
    },
    {
      label: 'Highest reading',
      value: stats?.highest,
      icon: ArrowUpRight,
      className: 'highest',
      unit: 'mg/dl',
      note: 'Highest in this period',
    },
    {
      label: 'Lowest reading',
      value: stats?.lowest,
      icon: ArrowDownLeft,
      className: 'lowest',
      unit: 'mg/dl',
      note: 'Lowest in this period',
    },
    {
      label: 'Total readings',
      value: stats?.count ?? 0,
      icon: Hash,
      className: 'count',
      unit: 'readings',
      note: 'Every little check-in counts',
    },
  ];
  return (
    <div className="stats-grid" aria-busy={loading}>
      {cards.map(({ label, value, icon: Icon, className, unit, note }) => (
        <article className={`stat-card ${className}`} key={label}>
          <div className="stat-label">
            <span>{label}</span>
            <span className="stat-icon">
              <Icon size={18} />
            </span>
          </div>
          <div className="stat-value">
            {loading ? '…' : (value ?? '—')}
            <span>{unit}</span>
          </div>
          <p>{note}</p>
        </article>
      ))}
    </div>
  );
}
function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tooltip">
      <strong>{formatDate(label)}</strong>
      <p>Daily average: {payload[0].value.toFixed(1)} mg/dl</p>
      <small>{payload[0].payload.count} readings</small>
    </div>
  );
}
export function Trend({ report }) {
  if (!report?.trend.length)
    return (
      <Empty
        title="Your patterns will appear here."
        text="Record a reading to start building your glucose journal."
      />
    );
  return (
    <>
      <div
        className="chart"
        role="img"
        aria-label={`Daily glucose averages from ${report.range.start} to ${report.range.end}. Values are available in the data table below.`}
      >
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <LineChart data={report.trend} margin={{ top: 12, right: 18, left: -18, bottom: 4 }}>
            <CartesianGrid stroke="#e9ece5" strokeDasharray="4 5" vertical={false} />
            <XAxis
              dataKey="date"
              tickFormatter={(d) => formatDate(d, { day: 'numeric', month: 'short' })}
              tick={{ fontSize: 11, fill: '#66725f' }}
              tickLine={false}
              axisLine={false}
              minTickGap={35}
              dy={10}
            />
            <YAxis
              tick={{ fontSize: 11, fill: '#66725f' }}
              tickLine={false}
              axisLine={false}
              domain={['auto', 'auto']}
            />
            <Tooltip content={<ChartTooltip />} />
            <Line
              type="linear"
              dataKey="average"
              stroke="#32705a"
              strokeWidth={2.5}
              dot={{
                r: report.trend.length < 12 ? 4 : 2,
                fill: '#32705a',
                strokeWidth: 2,
                stroke: '#fff',
              }}
              activeDot={{ r: 6 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <details className="chart-data">
        <summary>View chart data</summary>
        <div className="table-scroll">
          <table>
            <caption className="sr-only">Daily glucose summary</caption>
            <thead>
              <tr>
                <th>Date</th>
                <th>Average</th>
                <th>Lowest</th>
                <th>Highest</th>
                <th>Readings</th>
              </tr>
            </thead>
            <tbody>
              {report.trend.map((r) => (
                <tr key={r.date}>
                  <td>{formatDate(r.date)}</td>
                  <td>{r.average.toFixed(1)}</td>
                  <td>{r.lowest}</td>
                  <td>{r.highest}</td>
                  <td>{r.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
export function Modal({ title, description, children, onClose, busy = false }) {
  const dialog = useRef(null),
    close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const previous = document.activeElement;
    const el = dialog.current;
    const focusable = () => [
      ...el.querySelectorAll(
        'button:not(:disabled), input:not(:disabled), select:not(:disabled), a[href]',
      ),
    ];
    focusable()[0]?.focus();
    function keydown(e) {
      if (e.key === 'Escape' && !busy) close.current();
      if (e.key === 'Tab') {
        const nodes = focusable(),
          first = nodes[0],
          last = nodes.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    }
    document.addEventListener('keydown', keydown);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', keydown);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, [busy]);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <section
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        aria-describedby="modal-description"
        ref={dialog}
      >
        <div className="modal-heading">
          <div>
            <span className="eyebrow">YOUR PERSONAL JOURNAL</span>
            <h2 id="modal-title">{title}</h2>
          </div>
          <button
            className="icon-button"
            aria-label="Close dialog"
            disabled={busy}
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </div>
        <p id="modal-description" className="modal-description">
          {description}
        </p>
        {children}
      </section>
    </div>
  );
}
