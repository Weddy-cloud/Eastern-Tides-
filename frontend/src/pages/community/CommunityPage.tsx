import { useQuery } from "@tanstack/react-query";
import { MessageSquarePlus } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { getDiscussionStats, getPopularTags } from "../../api/discussions";
import QuestionList from "../../components/community/QuestionList";
import { TagChip } from "../../components/community/TagInput";
import { ButtonLink } from "../../components/ui/Button";
import PageHeader from "../../components/ui/PageHeader";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";
import { useCommunityBase } from "../../hooks/useCommunityBase";

function Sidebar() {
  const [params, setParams] = useSearchParams();
  const stats = useQuery({ queryKey: ["discussion-stats"], queryFn: () => getDiscussionStats() });
  const tags = useQuery({ queryKey: ["discussion-tags"], queryFn: () => getPopularTags() });
  const active = params.get("tagged");

  const pickTag = (t: string) => {
    const next = new URLSearchParams(params);
    if (active === t) next.delete("tagged");
    else next.set("tagged", t);
    next.delete("page");
    setParams(next, { replace: true });
  };

  return (
    <aside className="space-y-6">
      {stats.data && (
        <div className="grid grid-cols-3 gap-2 rounded-lg border border-line bg-surface p-4 text-center lg:grid-cols-1 lg:text-left">
          {[
            { label: "Questions", value: stats.data.total },
            { label: "Need an answer", value: stats.data.unanswered },
            { label: "Asked by you", value: stats.data.mine },
          ].map((s) => (
            <div key={s.label}>
              <p className="font-mono text-xl font-medium">{s.value.toLocaleString()}</p>
              <p className="text-xs text-muted">{s.label}</p>
            </div>
          ))}
        </div>
      )}

      {!!tags.data?.length && (
        <div>
          <h2 className="eyebrow mb-2">Popular tags</h2>
          <div className="flex flex-wrap gap-1.5">
            {tags.data.map((t) => (
              <span key={t.tag} className="inline-flex items-center gap-1">
                <TagChip tag={t.tag} active={active === t.tag} onClick={() => pickTag(t.tag)} />
                <span className="font-mono text-[0.6875rem] text-muted">×{t.count}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-lg border border-line bg-paper/60 p-4 text-sm text-ink-2">
        <h2 className="eyebrow mb-2">How it works</h2>
        <ul className="space-y-1.5 text-[0.8125rem] leading-relaxed">
          <li>Ask about anything in your courses: concepts, past questions, tools.</li>
          <li>Vote up answers that help. The asker marks the one that solved it.</li>
          <li>Answers from lecturers are labelled, so you know what's official.</li>
          <li>Share your reasoning. Don't post graded assignment solutions.</li>
        </ul>
      </div>
    </aside>
  );
}

export default function CommunityPage() {
  useDocumentTitle("Community Q&A");
  const base = useCommunityBase();
  const ask = (
    <ButtonLink to={`${base}/ask`}>
      <MessageSquarePlus className="h-4 w-4" /> Ask a question
    </ButtonLink>
  );
  return (
    <div>
      <PageHeader
        eyebrow="Community"
        title="Questions & answers"
        description="Ask classmates and lecturers, help others, and find answers to questions already asked."
        actions={ask}
      />
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_15rem]">
        <QuestionList emptyAction={ask} />
        <Sidebar />
      </div>
    </div>
  );
}
