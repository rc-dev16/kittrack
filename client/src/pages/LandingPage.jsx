import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

const HOW_IT_WORKS = [
  {
    step: '01',
    marker: 'bg-sage',
    title: 'Check Live Stock',
    detail: 'See exactly what boards, sensors, and tools are on the shelf before you head to the lab.',
  },
  {
    step: '02',
    marker: 'bg-cobalt',
    title: 'Borrow in Seconds',
    detail: 'Choose your quantity and return date. Your checkout is confirmed immediately.',
  },
  {
    step: '03',
    marker: 'bg-ochre',
    title: 'Stay on Schedule',
    detail: 'View active items, upcoming due dates, and overdue reminders in one clean list.',
  },
  {
    step: '04',
    marker: 'bg-vermilion',
    title: 'Simple Lab Oversight',
    detail: 'Admins can update stock counts, review overdue loans, and keep shelves organized.',
  },
];

const FEATURES = [
  {
    index: '01',
    title: 'Live Equipment Catalog',
    body: 'Search by gear name or category, check exact shelf and drawer locations, and filter straight to items that are in stock right now.',
  },
  {
    index: '02',
    title: 'Effortless Checkouts & Returns',
    body: 'No more paper sign-out sheets or messy group chats. Track everything you have borrowed and mark items returned with one click.',
  },
  {
    index: '03',
    title: 'Complete Admin Controls',
    body: 'Lab coordinators can add new kits, adjust quantities with notes, manage student accounts, and spot overdue equipment at a glance.',
  },
];

export function LandingPage() {
  const { isAuthenticated, user, bootstrapping } = useAuth();

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col">
      {/* Top Bar */}
      <header className="border-b border-grid bg-surface">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="inline-block h-3 w-3 bg-cobalt" />
            <span className="font-sans text-sm font-bold uppercase tracking-[0.2em] text-ink">
              KitTrack
            </span>
            <span className="hidden sm:inline-block border-l border-grid pl-3 font-mono text-[11px] uppercase tracking-wider text-muted">
              Lab Gear &amp; Equipment
            </span>
          </div>

          <div className="flex items-center gap-3">
            {bootstrapping ? (
              <span className="font-mono text-xs uppercase tracking-wider text-muted">
                Loading...
              </span>
            ) : isAuthenticated ? (
              <>
                <span className="hidden sm:inline-block font-mono text-xs text-muted">
                  {user?.name}
                </span>
                <Link
                  to={user?.role === 'admin' ? '/admin' : '/catalog'}
                  className="bg-cobalt px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-white hover:opacity-90 rounded-sharp transition-opacity"
                >
                  Open App →
                </Link>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="border border-grid bg-canvas px-4 py-2 font-mono text-xs uppercase tracking-wider text-ink hover:bg-surface-hover rounded-sharp transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="bg-cobalt px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wider text-white hover:opacity-90 rounded-sharp transition-opacity"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-12 sm:px-6 lg:py-16 space-y-12">
        {/* Hero */}
        <section className="grid grid-cols-1 border border-grid bg-surface lg:grid-cols-12 rounded-sharp">
          <div className="p-8 sm:p-10 lg:col-span-7 lg:border-r lg:border-grid flex flex-col justify-between gap-8">
            <div className="space-y-5">
              <div className="inline-flex items-center gap-2 border border-grid bg-canvas px-3 py-1 font-mono text-[11px] uppercase tracking-[0.18em] text-muted rounded-sharp">
                <span className="h-1.5 w-1.5 bg-sage" />
                For Hardware Clubs &amp; IoT Labs
              </div>

              <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-4xl lg:text-5xl leading-[1.08]">
                Borrow lab gear in seconds. Always know what&apos;s on the shelf.
              </h1>

              <p className="max-w-xl text-sm sm:text-base leading-relaxed text-muted">
                Replace paper sign-out logs and scattered spreadsheets with one shared equipment
                board. Students see real-time availability and due dates, while lab admins keep
                every kit accounted for.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              {isAuthenticated ? (
                <>
                  <Link
                    to="/catalog"
                    className="bg-cobalt px-5 py-3 font-mono text-xs font-semibold uppercase tracking-widest text-white hover:opacity-90 rounded-sharp transition-opacity"
                  >
                    Browse Equipment →
                  </Link>
                  <Link
                    to="/my-loans"
                    className="border border-grid bg-canvas px-5 py-3 font-mono text-xs uppercase tracking-widest text-ink hover:bg-surface-hover rounded-sharp transition-colors"
                  >
                    My Loans
                  </Link>
                </>
              ) : (
                <>
                  <Link
                    to="/login"
                    className="bg-cobalt px-5 py-3 font-mono text-xs font-semibold uppercase tracking-widest text-white hover:opacity-90 rounded-sharp transition-opacity"
                  >
                    Sign In to Borrow →
                  </Link>
                  <Link
                    to="/register"
                    className="border border-grid bg-canvas px-5 py-3 font-mono text-xs uppercase tracking-widest text-ink hover:bg-surface-hover rounded-sharp transition-colors"
                  >
                    Create Student Account
                  </Link>
                </>
              )}
            </div>
          </div>

          {/* How It Works */}
          <div className="lg:col-span-5 flex flex-col divide-y divide-grid border-t border-grid lg:border-t-0">
            <div className="bg-canvas px-6 py-3.5 flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted">
                How KitTrack Works
              </span>
              <span className="font-mono text-[11px] text-cobalt">4 Steps</span>
            </div>

            {HOW_IT_WORKS.map((item) => (
              <div key={item.step} className="px-6 py-4 flex items-start gap-4">
                <div className="flex items-center gap-2 pt-0.5 shrink-0">
                  <span className={`h-2 w-2 ${item.marker}`} />
                  <span className="font-mono text-xs text-muted tabular-nums">{item.step}</span>
                </div>
                <div>
                  <div className="text-sm font-semibold text-ink">{item.title}</div>
                  <div className="mt-1 text-xs leading-relaxed text-muted">{item.detail}</div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 3-Column Features */}
        <section className="grid grid-cols-1 border border-grid bg-surface md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-grid rounded-sharp">
          {FEATURES.map((feature) => (
            <div key={feature.index} className="p-6 sm:p-8 space-y-3">
              <div className="font-mono text-xs uppercase tracking-widest text-cobalt tabular-nums">
                {feature.index} {'//'} Feature
              </div>
              <h2 className="text-lg font-semibold text-ink">{feature.title}</h2>
              <p className="text-xs sm:text-sm leading-relaxed text-muted">{feature.body}</p>
            </div>
          ))}
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-grid bg-surface">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 font-mono text-[11px] uppercase tracking-wider text-muted">
          <span>KitTrack — Shared Equipment Borrowing</span>
          <span>Built for Labs &amp; Student Clubs</span>
        </div>
      </footer>
    </div>
  );
}
