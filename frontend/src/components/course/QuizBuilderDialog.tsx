import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { errorMessage } from "../../api/client";
import { createQuiz } from "../../api/study";
import type { Material } from "../../types/material";
import type { Difficulty } from "../../types/study";
import Button from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { Field, Input, Select } from "../ui/Field";

interface Props {
  open: boolean;
  materials: Material[];
  initialMaterialId?: string;
  onClose: () => void;
}

export default function QuizBuilderDialog(props: Props) {
  // Re-mount on each open so the form starts from the clicked material.
  return props.open ? <QuizBuilderForm key={props.initialMaterialId ?? "all"} {...props} /> : null;
}

function QuizBuilderForm({ open, materials, initialMaterialId, onClose }: Props) {
  const ready = materials.filter((m) => m.status === "ready");
  const [materialId, setMaterialId] = useState(initialMaterialId ?? ready[0]?.id ?? "");
  const [count, setCount] = useState(5);
  const [difficulty, setDifficulty] = useState<Difficulty>("medium");
  const [pageFrom, setPageFrom] = useState("");
  const [pageTo, setPageTo] = useState("");
  const navigate = useNavigate();

  const selected = ready.find((m) => m.id === materialId);

  const mutation = useMutation({
    mutationFn: () =>
      createQuiz({
        material_id: materialId,
        num_questions: count,
        difficulty,
        page_from: pageFrom ? Number(pageFrom) : undefined,
        page_to: pageTo ? Number(pageTo) : undefined,
      }),
    onSuccess: (quiz) => navigate(`/quizzes/${quiz.id}`),
  });

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Practice quiz"
      description="Multiple-choice questions written from one material. Answers are revealed after you submit."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => mutation.mutate()} loading={mutation.isPending} disabled={!materialId}>
            {mutation.isPending ? "Writing questions…" : "Start quiz"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Material">
          {(id) => (
            <Select id={id} value={materialId} onChange={(e) => setMaterialId(e.target.value)}>
              {ready.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Questions">
            {(id) => (
              <Select id={id} value={count} onChange={(e) => setCount(Number(e.target.value))}>
                {[3, 5, 8, 10, 15].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Difficulty">
            {(id) => (
              <Select id={id} value={difficulty} onChange={(e) => setDifficulty(e.target.value as Difficulty)}>
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </Select>
            )}
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="From page" hint={selected?.page_count ? `of ${selected.page_count}` : "optional"}>
            {(id) => <Input id={id} type="number" min={1} value={pageFrom} onChange={(e) => setPageFrom(e.target.value)} />}
          </Field>
          <Field label="To page" hint="optional">
            {(id) => <Input id={id} type="number" min={1} value={pageTo} onChange={(e) => setPageTo(e.target.value)} />}
          </Field>
        </div>
        {mutation.isError && <p className="text-sm text-bad">{errorMessage(mutation.error)}</p>}
      </div>
    </Dialog>
  );
}
