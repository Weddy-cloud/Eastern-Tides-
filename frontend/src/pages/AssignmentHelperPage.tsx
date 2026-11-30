import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  FileText,
  Loader2,
  Search,
  Upload,
} from "lucide-react";
import { useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { searchAssignment } from "../api/chat";
import { getCourse } from "../api/courses";
import type { AssignmentSource } from "../types/chat";
import { cn } from "../lib/utils";

export default function AssignmentHelperPage() {
  const { courseId } = useParams<{ courseId: string }>();
  const [query, setQuery] = useState("");
  const [sources, setSources] = useState<AssignmentSource[] | null>(null);
  const [noResults, setNoResults] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: course } = useQuery({
    queryKey: ["course", courseId],
    queryFn: () => getCourse(courseId!),
    enabled: !!courseId,
  });

  const handleSearch = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || !courseId) return;

    setIsSearching(true);
    setSources(null);
    setNoResults(false);

    try {
      const result = await searchAssignment(courseId, trimmed);
      setSources(result.sources);
      setNoResults(result.no_results);
    } catch {
      setSources([]);
      setNoResults(true);
    } finally {
      setIsSearching(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleSearch(query);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const text = await file.text();
    setQuery(text.slice(0, 5000));
    handleSearch(text.slice(0, 5000));

    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const getScoreColor = (score: number) => {
    if (score >= 0.7) return "bg-green-100 text-green-700";
    if (score >= 0.5) return "bg-yellow-100 text-yellow-700";
    return "bg-orange-100 text-orange-700";
  };

  return (
    <div>
      <Link
        to={`/courses/${courseId}`}
        className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to course
      </Link>

      <div className="mt-4">
        <h1 className="text-2xl font-bold text-gray-900">Assignment Helper</h1>
        {course && (
          <p className="mt-1 text-gray-600">
            Find relevant materials for{" "}
            <span className="font-medium">{course.title}</span>
          </p>
        )}
      </div>

      <div className="mt-6 rounded-lg border border-gray-200 bg-white p-6">
        <form onSubmit={handleSubmit}>
          <label
            htmlFor="assignment-query"
            className="block text-sm font-medium text-gray-700"
          >
            Paste your assignment question or upload a text file
          </label>
          <textarea
            id="assignment-query"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Paste your assignment question here..."
            rows={5}
            maxLength={5000}
            className="mt-2 w-full rounded-lg border border-gray-300 px-4 py-3 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          />
          <div className="mt-2 flex justify-between text-xs text-gray-400">
            <span>{query.length}/5000 characters</span>
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={!query.trim() || isSearching}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-primary-dark disabled:opacity-50"
            >
              {isSearching ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Search className="h-4 w-4" />
              )}
              Find Materials
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,.text"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isSearching}
              className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-5 py-2.5 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 disabled:opacity-50"
            >
              <Upload className="h-4 w-4" />
              Upload Text File
            </button>
          </div>
        </form>
      </div>

      {isSearching && (
        <div className="mt-8 flex flex-col items-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="mt-3 text-sm text-gray-500">
            Searching course materials...
          </p>
        </div>
      )}

      {noResults && !isSearching && (
        <div className="mt-8 rounded-lg border-2 border-dashed border-gray-200 p-8 text-center">
          <Search className="mx-auto h-10 w-10 text-gray-300" />
          <p className="mt-3 font-medium text-gray-600">No relevant materials found</p>
          <p className="mt-1 text-sm text-gray-400">
            Try rephrasing your question or check that materials have been uploaded for this course.
          </p>
        </div>
      )}

      {sources && sources.length > 0 && !isSearching && (
        <div className="mt-8">
          <h2 className="text-lg font-semibold text-gray-900">
            Relevant Materials ({sources.length})
          </h2>
          <div className="mt-4 space-y-4">
            {sources.map((source, idx) => (
              <div
                key={`${source.material_id}-${idx}`}
                className="rounded-lg border border-gray-200 bg-white p-5 transition-shadow hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <FileText className="mt-0.5 h-6 w-6 shrink-0 text-primary" />
                    <div>
                      <h3 className="font-medium text-gray-900">
                        {source.material_title}
                      </h3>
                      <p className="mt-0.5 text-sm text-gray-500">
                        {source.file_name}
                      </p>
                    </div>
                  </div>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium",
                      getScoreColor(source.relevance_score),
                    )}
                  >
                    {Math.round(source.relevance_score * 100)}% match
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {source.pages.map((page) => (
                    <a
                      key={page}
                      href={`${source.file_url}#page=${page}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary/20"
                    >
                      Page {page}
                    </a>
                  ))}
                </div>

                {source.snippet && (
                  <p className="mt-3 rounded-md bg-gray-50 p-3 text-sm text-gray-600 line-clamp-3">
                    {source.snippet}
                  </p>
                )}

                <div className="mt-3">
                  <a
                    href={source.file_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm font-medium text-primary hover:underline"
                  >
                    Open full document &rarr;
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
