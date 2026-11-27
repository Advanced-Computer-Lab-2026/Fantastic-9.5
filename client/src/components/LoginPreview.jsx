import './LoginPreview.css';

// Decorative product preview for the sign-in panel: a week calendar, an "up next" card and a
// confirmation badge. Purely visual, so it is hidden from assistive technology.
const DAYS = [
  ['Sun', 7], ['Mon', 8], ['Tue', 9], ['Wed', 10], ['Thu', 11],
];
const TODAY = 2;
const HOURS = ['9 AM', '10', '11', '12 PM', '1', '2'];

// Tones by kind of session: lectures and seminars clay, tutorials and study groups sage, labs amber, the quiz solid.
// [day, start (half-hours from 9:00), length (half-hours), tone, title, detail]
const EVENTS = [
  [0, 0, 3, 'clay', 'Algorithms', 'Lecture · 9:00'],
  [2, 1, 1, 'solid', 'Physics quiz', ''],
  [1, 2, 2, 'sage', 'Physics', 'Tutorial · 10:00'],
  [3, 2, 4, 'amber', 'Databases', 'Lab · 10:00'],
  [4, 0, 2, 'sage', 'Calculus', 'Tutorial · 9:00'],
  [2, 4, 3, 'clay', 'Networks', 'Lecture · 11:00'],
  [0, 8, 2, 'sage', 'Study group', 'Library · 1:00'],
  [2, 10, 2, 'clay', 'Office hours', 'Dr. Salem · 2:00'],
  [3, 10, 2, 'clay', 'Seminar', 'Research · 2:00'],
  [4, 10, 2, 'amber', 'Lab report', 'Due 3:00'],
];

export function LoginPreview() {
  return (
    <div className="lp" aria-hidden="true">
      <div className="lp-calendar">
        <div className="lp-toolbar">
          <div>
            <p className="lp-month">Spring semester</p>
            <p className="lp-range">Week 12 · 7–11 June</p>
          </div>
          <div className="lp-views">
            <span>Day</span><span className="is-active">Week</span><span>Month</span>
          </div>
        </div>

        <div className="lp-days">
          <span />
          {DAYS.map(([day, date], i) => (
            <span key={day} className={i === TODAY ? 'is-today' : undefined}>
              {day} <b>{date}</b>
            </span>
          ))}
        </div>

        <div className="lp-grid">
          {HOURS.map((hour, i) => (
            <span key={hour} className="lp-hour" style={{ gridRow: `${i * 2 + 1} / span 2` }}>{hour}</span>
          ))}
          <span className="lp-now" style={{ gridColumn: TODAY + 2, gridRow: 4 }} />
          {EVENTS.map(([day, start, length, tone, title, detail], i) => (
            <div
              key={`${day}-${start}`}
              className={`lp-event lp-${tone}${length < 2 ? ' is-short' : ''}${length >= 3 ? ' is-tall' : ''}`}
              style={{ gridColumn: day + 2, gridRow: `${start + 1} / span ${length}`, '--i': i }}
            >
              <strong>{title}</strong>
              {length >= 2 && <span>{detail}</span>}
            </div>
          ))}
        </div>
      </div>

      <div className="lp-next">
        <p className="lp-next-label">Up next · in 15 min</p>
        <p className="lp-next-title">Physics quiz</p>
        <p className="lp-next-meta">9:30 – 10:00 · Hall B, room 204</p>
        <div className="lp-tags">
          <span>Tutorial group 4</span><span>Bring a calculator</span>
        </div>
      </div>

      <div className="lp-badge">
        <span className="lp-badge-icon">
          <svg viewBox="0 0 24 24" width="16" height="16"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
        </span>
        <span>
          <strong>Lab slot confirmed</strong>
          <span>Databases · Wed 10:00</span>
        </span>
      </div>
    </div>
  );
}
