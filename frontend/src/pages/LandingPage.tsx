import { useAuth } from "@clerk/react";
import { useState } from "react";
import { Navigate } from "react-router-dom";
import Logo from "../components/layout/Logo";
import ThemeToggle from "../components/layout/ThemeToggle";
import { ButtonLink } from "../components/ui/Button";

function DemoAnswer() {
  return (
    <div className="rounded-lg border border-line bg-surface shadow-[0_1px_0_var(--color-line),0_24px_48px_-24px_rgba(0,0,0,0.25)]">
      <div className="flex items-center gap-2 border-b border-line px-5 py-3">
        <span className="font-mono text-xs text-tide">CSC 201</span>
        <span className="text-xs text-muted">Data Structures · Ask</span>
      </div>
      <div className="space-y-4 p-5">
        <p className="ml-auto w-fit max-w-[85%] rounded-lg rounded-br-sm bg-ink px-4 py-2.5 text-sm text-paper">
          Why is inserting into a linked list O(1) but an array O(n)?
        </p>
        <div className="text-[0.9375rem] leading-relaxed text-ink-2">
          Inserting into a linked list only rewires two pointers once you're at the position
          <Cite n={1} />, while an array has to shift every later element one slot to the right
          <Cite n={2} />. Finding the position in a linked list is still <strong className="text-ink">O(n)</strong>
          <Cite n={1} />.
        </div>
        <div className="border-t border-line pt-3">
          <p className="eyebrow mb-2">Sources</p>
          <p className="flex items-baseline gap-2 text-[0.8125rem] text-ink-2">
            <span className="font-mono text-[0.6875rem] text-sun-ink">[1]</span> Lecture 4 — Linked Lists
            <span className="ml-auto font-mono text-[0.6875rem] text-muted">p. 12</span>
          </p>
          <p className="flex items-baseline gap-2 text-[0.8125rem] text-ink-2">
            <span className="font-mono text-[0.6875rem] text-sun-ink">[2]</span> Lecture 2 — Arrays
            <span className="ml-auto font-mono text-[0.6875rem] text-muted">p. 7</span>
          </p>
        </div>
      </div>
    </div>
  );
}

function Cite({ n }: { n: number }) {
  return <span className="mx-0.5 rounded-sm bg-sun-soft px-1 font-mono text-[0.6875rem] text-sun-ink">{n}</span>;
}

const POINTS = [
  ["Answers only from your lecturer's materials", "No guessing from the internet. If it isn't in the slides, notes or past questions, the assistant says so."],
  ["Every claim cites a page", "Tap a citation and the PDF opens beside the answer, at the exact page."],
  ["Gaps go straight to the lecturer", "Unanswered questions land in an inbox. One reply notifies everyone who asked and teaches the assistant."],
  ["Study, not just search", "Study guides, flashcards and practice quizzes built from each material, with answers checked against the source."],
];

export default function LandingPage() {
  const { isSignedIn, isLoaded } = useAuth();
  const [year] = useState(() => new Date().getFullYear());
  if (isLoaded && isSignedIn) return <Navigate to="/home" replace />;

  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Logo />
        <nav className="flex items-center gap-2">
          <ThemeToggle className="mr-1 hidden sm:inline-flex" />
          <ButtonLink to="/sign-in" variant="ghost" size="sm">
            Sign in
          </ButtonLink>
          <ButtonLink to="/sign-up" size="sm">
            Create account
          </ButtonLink>
        </nav>
      </header>

      <section className="mx-auto grid max-w-6xl items-center gap-12 px-6 pt-12 pb-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:pt-20">
        <div>
          <p className="eyebrow">For students and lecturers</p>
          <h1 className="mt-4 text-[2.75rem] leading-[1.05] font-medium sm:text-[3.75rem]">
            Ask your course.
            <br />
            <em className="text-tide">Get the page.</em>
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-relaxed text-ink-2">
            Eastern Tides keeps every slide deck, note and past question for a course in one place, with a study
            assistant that answers from them and shows you exactly where.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink to="/sign-up" size="lg">
              Get started
            </ButtonLink>
            <ButtonLink to="/sign-in" variant="secondary" size="lg">
              I have an account
            </ButtonLink>
          </div>
        </div>
        <DemoAnswer />
      </section>

      <section className="border-t border-line bg-sidebar">
        <div className="mx-auto grid max-w-6xl gap-x-12 gap-y-10 px-6 py-16 sm:grid-cols-2">
          {POINTS.map(([title, body], i) => (
            <div key={title} className="flex gap-5">
              <span className="font-mono text-sm text-sun">{String(i + 1).padStart(2, "0")}</span>
              <div>
                <h2 className="text-xl">{title}</h2>
                <p className="mt-2 text-[0.9375rem] leading-relaxed text-muted">{body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-8 text-xs text-muted">
        <span>© {year} Eastern Tides</span>
        <span>Answers are AI-generated from course materials. Always check the cited page.</span>
      </footer>
    </div>
  );
}
