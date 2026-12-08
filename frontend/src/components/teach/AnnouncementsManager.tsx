import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pin, PinOff, Trash2 } from "lucide-react";
import { useState } from "react";
import { errorMessage } from "../../api/client";
import { createAnnouncement, deleteAnnouncement, getAnnouncements, updateAnnouncement } from "../../api/community";
import AnnouncementList from "../course/AnnouncementList";
import Button, { IconButton } from "../ui/Button";

import { Input, Textarea } from "../ui/Field";
import { SkeletonRows } from "../ui/Skeleton";
import { useToast } from "../../hooks/useToast";
import { useConfirm } from "../../hooks/useConfirm";

export default function AnnouncementsManager({ courseId }: { courseId: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [pinned, setPinned] = useState(false);

  const { data, isLoading } = useQuery({ queryKey: ["announcements", courseId], queryFn: () => getAnnouncements(courseId) });
  const refresh = () => qc.invalidateQueries({ queryKey: ["announcements", courseId] });

  const post = useMutation({
    mutationFn: () => createAnnouncement(courseId, { title: title.trim(), body: body.trim(), pinned }),
    onSuccess: () => {
      setTitle("");
      setBody("");
      setPinned(false);
      refresh();
      toast.success("Posted. Enrolled students have been notified.");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const togglePin = useMutation({
    mutationFn: ({ id, pinned }: { id: string; pinned: boolean }) => updateAnnouncement(id, { pinned }),
    onSuccess: refresh,
  });
  const remove = useMutation({ mutationFn: deleteAnnouncement, onSuccess: refresh });

  return (
    <div className="grid max-w-5xl gap-8 lg:grid-cols-[22rem_minmax(0,1fr)]">
      <form
        className="h-fit space-y-3 rounded-lg border border-line bg-surface p-5"
        onSubmit={(e) => {
          e.preventDefault();
          post.mutate();
        }}
      >
        <h3 className="font-sans text-sm font-semibold">New announcement</h3>
        <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={150} placeholder="Title" aria-label="Title" />
        <Textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={5000} rows={6} placeholder="What do students need to know?" aria-label="Message" />
        <label className="flex items-center gap-2 text-xs text-ink-2">
          <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} className="accent-tide" /> Pin to top
        </label>
        <Button type="submit" className="w-full" loading={post.isPending} disabled={title.trim().length < 3 || !body.trim()}>
          Post & notify students
        </Button>
      </form>

      <div>
        {isLoading ? (
          <SkeletonRows />
        ) : (
          <AnnouncementList
            items={data ?? []}
            actions={(a) => (
              <div className="flex shrink-0">
                <IconButton label={a.pinned ? "Unpin" : "Pin"} onClick={() => togglePin.mutate({ id: a.id, pinned: !a.pinned })}>
                  {a.pinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
                </IconButton>
                <IconButton
                  label="Delete"
                  className="hover:text-bad"
                  onClick={async () => {
                    if (await confirm({ title: "Delete announcement?", confirmLabel: "Delete", danger: true })) remove.mutate(a.id);
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                </IconButton>
              </div>
            )}
          />
        )}
      </div>
    </div>
  );
}
