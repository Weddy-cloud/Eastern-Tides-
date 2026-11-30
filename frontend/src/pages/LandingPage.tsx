import { useAuth } from "@clerk/clerk-react";
import { BookOpen, GraduationCap, MessageSquare, Search } from "lucide-react";
import { Link, Navigate } from "react-router-dom";

export default function LandingPage() {
  const { isSignedIn } = useAuth();

  if (isSignedIn) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="min-h-screen bg-white">
      <nav className="border-b border-gray-100">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 text-xl font-bold text-primary">
            <GraduationCap className="h-7 w-7" />
            Eastern Tides
          </div>
          <div className="flex items-center gap-3">
            <Link to="/sign-in" className="text-sm font-medium text-gray-600 hover:text-gray-900">
              Sign In
            </Link>
            <Link
              to="/sign-up"
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary-dark"
            >
              Get Started
            </Link>
          </div>
        </div>
      </nav>

      <section className="px-4 py-20 text-center sm:px-6 lg:px-8">
        <h1 className="mx-auto max-w-4xl text-4xl font-bold tracking-tight text-gray-900 sm:text-6xl">
          Your course materials,{" "}
          <span className="text-primary">one question away</span>
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg text-gray-600">
          Browse lecture notes, slides, and past questions in one place. Ask the AI assistant
          and get pointed to the exact page that answers your question.
        </p>
        <div className="mt-10 flex items-center justify-center gap-4">
          <Link
            to="/sign-up"
            className="rounded-lg bg-primary px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-primary-dark"
          >
            Start Learning
          </Link>
          <Link
            to="/sign-in"
            className="rounded-lg border border-gray-300 px-6 py-3 text-sm font-semibold text-gray-700 hover:bg-gray-50"
          >
            Sign In
          </Link>
        </div>
      </section>

      <section className="border-t border-gray-100 bg-gray-50 px-4 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <h2 className="text-center text-3xl font-bold text-gray-900">How it works</h2>
          <div className="mt-12 grid gap-8 sm:grid-cols-3">
            <div className="text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg bg-primary/10">
                <BookOpen className="h-6 w-6 text-primary" />
              </div>
              <h3 className="mt-4 text-lg font-semibold text-gray-900">Browse Materials</h3>
              <p className="mt-2 text-sm text-gray-600">
                All your course slides, notes, and past questions organized in one place.
              </p>
            </div>
            <div className="text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg bg-primary/10">
                <MessageSquare className="h-6 w-6 text-primary" />
              </div>
              <h3 className="mt-4 text-lg font-semibold text-gray-900">Ask Questions</h3>
              <p className="mt-2 text-sm text-gray-600">
                Type your question and the AI finds the answer from your lecturer's materials.
              </p>
            </div>
            <div className="text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg bg-primary/10">
                <Search className="h-6 w-6 text-primary" />
              </div>
              <h3 className="mt-4 text-lg font-semibold text-gray-900">Get Citations</h3>
              <p className="mt-2 text-sm text-gray-600">
                Every answer cites the exact file and page number so you can study further.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
