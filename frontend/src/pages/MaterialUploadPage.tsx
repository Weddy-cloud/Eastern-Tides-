import { useMutation } from "@tanstack/react-query";
import { ArrowLeft, Upload } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { uploadMaterial } from "../api/materials";
import type { MaterialType } from "../types/material";

export default function MaterialUploadPage() {
  const { courseId } = useParams<{ courseId: string }>();
  const navigate = useNavigate();

  const [title, setTitle] = useState("");
  const [type, setType] = useState<MaterialType>("notes");
  const [file, setFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const mutation = useMutation({
    mutationFn: () => {
      if (!file || !courseId) throw new Error("Missing file or course");
      return uploadMaterial(courseId, { title, type, file });
    },
    onSuccess: () => {
      navigate(`/admin/courses/${courseId}`);
    },
  });

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const droppedFile = e.dataTransfer.files[0];
    if (droppedFile?.type === "application/pdf") {
      setFile(droppedFile);
      if (!title) setTitle(droppedFile.name.replace(/\.pdf$/i, ""));
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (selected) {
      setFile(selected);
      if (!title) setTitle(selected.name.replace(/\.pdf$/i, ""));
    }
  };

  return (
    <div>
      <Link
        to={`/admin/courses/${courseId}`}
        className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to course
      </Link>

      <h1 className="mt-4 text-2xl font-bold text-gray-900">Upload Material</h1>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
        className="mt-6 max-w-xl space-y-4"
      >
        <div
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          className={`flex flex-col items-center rounded-lg border-2 border-dashed p-8 text-center transition-colors ${
            dragOver ? "border-primary bg-primary/5" : "border-gray-300"
          }`}
        >
          <Upload className="h-10 w-10 text-gray-400" />
          <p className="mt-2 text-sm text-gray-600">
            {file ? file.name : "Drag & drop a PDF here, or click to browse"}
          </p>
          <input
            type="file"
            accept=".pdf"
            onChange={handleFileChange}
            className="mt-2 text-sm"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700">Title</label>
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Lecture Note 1 — Stacks and Queues"
            className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700">Type</label>
          <select
            value={type}
            onChange={(e) => setType(e.target.value as MaterialType)}
            className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          >
            <option value="notes">Notes</option>
            <option value="slides">Slides</option>
            <option value="past_question">Past Question</option>
            <option value="other">Other</option>
          </select>
        </div>

        {mutation.isError && (
          <p className="text-sm text-red-500">
            Upload failed. Please try again.
          </p>
        )}

        <button
          type="submit"
          disabled={!file || !title || mutation.isPending}
          className="w-full rounded-lg bg-primary py-2.5 text-sm font-medium text-white hover:bg-primary-dark disabled:opacity-50"
        >
          {mutation.isPending ? "Uploading..." : "Upload Material"}
        </button>
      </form>
    </div>
  );
}
