import { useMemo, useState } from "react";
import { QuizQuestionImage } from "@/components/QuizQuestionImage";
import type { ImagePin } from "@/lib/quiz-types";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface ImagePinsStudentProps {
  imageUrl: string | null | undefined;
  pins: ImagePin[];
  value: Record<string, string>;
  onChange: (next: Record<string, string>) => void;
}

export function ImagePinsStudent({ imageUrl, pins, value, onChange }: ImagePinsStudentProps) {
  const [activePinId, setActivePinId] = useState<string | null>(pins[0]?.id ?? null);

  const choices = useMemo(() => {
    const labels = pins.map((p) => p.label).filter(Boolean);
    return [...labels].sort((a, b) => a.localeCompare(b, "el"));
  }, [pins]);

  return (
    <div className="space-y-4">
      {imageUrl ? (
        <div className="relative inline-block overflow-hidden rounded-lg border border-border">
          <QuizQuestionImage imageUrl={imageUrl} className="block max-h-96 w-auto object-contain" />
          {pins.map((pin, idx) => {
            const isActive = activePinId === pin.id;
            const isAnswered = Boolean(value[pin.id]);
            return (
              <button
                key={pin.id}
                type="button"
                onClick={() => setActivePinId(pin.id)}
                style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full border-2 border-background text-xs font-bold shadow transition-transform ${
                  isActive
                    ? "scale-125 bg-primary text-primary-foreground ring-2 ring-primary/40"
                    : isAnswered
                      ? "bg-success text-success-foreground"
                      : "bg-primary/90 text-primary-foreground"
                }`}
                aria-label={`Pin ${idx + 1}`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>
      ) : null}

      <div className="space-y-2.5">
        {pins.map((pin, idx) => (
          <div
            key={pin.id}
            onClick={() => setActivePinId(pin.id)}
            className={`grid sm:grid-cols-[auto_1fr] gap-2.5 items-center rounded-lg border p-2.5 transition-colors ${
              activePinId === pin.id ? "border-primary bg-primary/5" : "border-border"
            }`}
          >
            <div className="flex items-center gap-2 text-sm font-medium">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                {idx + 1}
              </span>
              <span>Pin {idx + 1}</span>
            </div>
            <Select
              value={value[pin.id] ?? ""}
              onValueChange={(val) => onChange({ ...value, [pin.id]: val })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Επίλεξε ετικέτα..." />
              </SelectTrigger>
              <SelectContent>
                {choices.map((opt) => (
                  <SelectItem key={opt} value={opt}>
                    {opt}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ))}
      </div>
    </div>
  );
}