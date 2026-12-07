import { AlertCircle, Loader2 } from "lucide-react";
import type { Material } from "../../types/material";
import Badge from "../ui/Badge";

export default function MaterialStatus({ material }: { material: Material }) {
  switch (material.status) {
    case "ready":
      return null;
    case "failed":
      return (
        <Badge tone="bad">
          <AlertCircle className="h-3 w-3" /> Not searchable
        </Badge>
      );
    default:
      return (
        <Badge tone="warn">
          <Loader2 className="h-3 w-3 animate-spin" /> {material.status === "queued" ? "Queued" : "Indexing"}
        </Badge>
      );
  }
}
