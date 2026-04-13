import Link from 'next/link';
import Header from '@/components/layout/Header';

function HeroIllustration() {
  return (
    <div className="relative mx-auto w-64 h-48 flex items-center justify-center">
      {/* Overlapping calendar cards */}
      <div className="absolute left-4 top-4 w-36 h-32 rounded-bear bg-sky-100 border-2 border-sky-300 shadow-soft transform -rotate-6 flex flex-col p-3">
        <div className="text-xs font-bold text-sky-600 mb-2">Your Week</div>
        <div className="space-y-1.5">
          <div className="h-2 w-full rounded bg-sky-300/60" />
          <div className="h-2 w-3/4 rounded bg-sky-300/60" />
          <div className="h-2 w-5/6 rounded bg-sky-300/60" />
          <div className="h-2 w-2/3 rounded bg-sky-300/60" />
        </div>
      </div>
      <div className="absolute right-4 top-4 w-36 h-32 rounded-bear bg-honey-100 border-2 border-honey-300 shadow-soft transform rotate-6 flex flex-col p-3">
        <div className="text-xs font-bold text-bear-500 mb-2">Their Week</div>
        <div className="space-y-1.5">
          <div className="h-2 w-2/3 rounded bg-honey-300/60" />
          <div className="h-2 w-full rounded bg-honey-300/60" />
          <div className="h-2 w-1/2 rounded bg-honey-300/60" />
          <div className="h-2 w-4/5 rounded bg-honey-300/60" />
        </div>
      </div>
      {/* Bear mascot */}
      <div className="absolute bottom-0 left-1/2 -translate-x-1/2 text-5xl z-10 drop-shadow-sm">
        🐻
      </div>
    </div>
  );
}

function StepCard({ number, title, desc }: { number: number; title: string; desc: string }) {
  return (
    <div className="flex flex-col items-center text-center p-6">
      <div className="w-12 h-12 rounded-full bg-bear-400 text-white font-display font-bold text-xl flex items-center justify-center mb-3 shadow-soft">
        {number}
      </div>
      <h3 className="font-display font-bold text-lg text-bear-800 mb-1">{title}</h3>
      <p className="text-bear-500 text-sm leading-relaxed">{desc}</p>
    </div>
  );
}

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-bear-50">
      <Header />

      <main className="page-enter">
        {/* Hero */}
        <section className="mx-auto max-w-4xl px-4 pt-16 pb-12 text-center">
          <HeroIllustration />
          <h1 className="mt-8 font-display text-4xl font-extrabold text-bear-800 sm:text-5xl leading-tight">
            Schedule comparison<br />
            made <span className="text-bear-400">bearable</span>
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-bear-500 text-lg leading-relaxed">
            Upload your Teams calendar screenshots, pair with another person,
            and instantly see your combined week — overlaps, conflicts, and free
            time all in one cheerful view.
          </p>
          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              href="/signup"
              className="inline-flex items-center justify-center px-7 py-3.5 rounded-bear bg-bear-400 text-white font-semibold text-lg shadow-soft hover:bg-bear-500 hover:shadow-soft-lg transition-all duration-200"
            >
              Get started free
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center justify-center px-7 py-3.5 rounded-bear border-2 border-bear-200 text-bear-600 font-semibold hover:bg-white hover:border-bear-300 transition-all duration-200"
            >
              I have an account
            </Link>
          </div>
        </section>

        {/* How it works */}
        <section className="mx-auto max-w-4xl px-4 py-16">
          <h2 className="text-center font-display text-2xl font-bold text-bear-700 mb-10">
            How it works
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            <StepCard
              number={1}
              title="Upload your schedule"
              desc="Take a screenshot of your Teams calendar and upload it. We'll read the times and events for you."
            />
            <StepCard
              number={2}
              title="Pair with someone"
              desc="Share a simple pair code with the person you want to compare schedules with."
            />
            <StepCard
              number={3}
              title="See your shared week"
              desc="View both schedules merged into one beautiful weekly calendar. Spot free time and conflicts at a glance."
            />
          </div>
        </section>

        {/* Privacy assurance */}
        <section className="mx-auto max-w-2xl px-4 pb-20 text-center">
          <div className="rounded-bear bg-white border border-bear-100 shadow-soft p-8">
            <div className="text-3xl mb-3">🔒</div>
            <h3 className="font-display font-bold text-lg text-bear-700 mb-2">
              Your schedule stays private
            </h3>
            <p className="text-bear-500 text-sm leading-relaxed">
              Only you and your paired partner can see the combined calendar.
              No one else can access your schedule data. We use secure
              authentication and keep your information safe.
            </p>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-bear-100 bg-white py-6 text-center text-sm text-bear-400">
        <p>Made with 🐻 love · Bearable v1</p>
      </footer>
    </div>
  );
}
