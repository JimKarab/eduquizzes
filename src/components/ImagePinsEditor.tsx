import { MapPin, Trash2, ImagePlus, Loader2 } from "lucide-react";
import { QuizQuestionImage } from "@/components/QuizQuestionImage";
import type { ImagePin } from "@/lib/quiz-types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface ImagePinsEditorProps {
  imageUrl: string | null | undefined;
  pins: ImagePin[];
  uploading: boolean;
  onUploadImage: (file: File | undefined) => void;
  onChangePins: (pins: ImagePin[]) => void;
}

export function ImagePinsEditor({
  imageUrl,
  pins,
  uploading,
  onUploadImage,
  onChangePins,
}: ImagePinsEditorProps) {
  function handleImageClick(e: React.MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = Math.round(((e.clientX - rect.left) / rect.width) * 1000) / 10;
    const y = Math.round(((e.clientY - rect.top) / rect.height) * 1000) / 10;
    const clampedX = Math.min(100, Math.max(0, x));
    const clampedY = Math.min(100, Math.max(0, y));
    const newPin: ImagePin = {
      id: `pin_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      x: clampedX,
      y: clampedY,
      label: "",
    };
    onChangePins([...pins, newPin]);
  }

  if (!imageUrl) {
    return (
      <div className="rounded-lg border border-dashed border-border bg-secondary/30 p-6 text-center space-y-2">
        <MapPin className="h-6 w-6 mx-auto text-primary" />
        <p className="text-sm font-medium">Ανέβασε την εικόνα πάνω στην οποία θα τοποθετήσεις pins</p>
        <label className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground cursor-pointer hover:opacity-90">
          {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />}
          <span>{uploading ? "Ανέβασμα..." : "Επιλογή εικόνας"}</span>
          <input
            type="file"
            accept="image/*"
            className="hidden"
            disabled={uploading}
            onChange={(e) => onUploadImage(e.target.files?.[0])}
          />
        </label>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <Label className="text-xs text-muted-foreground">
        Κάνε κλικ πάνω στην εικόνα για να προσθέσεις pin (1, 2, 3...) και γράψε τη σωστή ετικέτα παρακάτω.
      </Label>
      <div
        className="relative inline-block cursor-crosshair select-none overflow-hidden rounded-lg border border-border"
        onClick={handleImageClick}
      >
        <QuizQuestionImage imageUrl={imageUrl} className="block max-h-80 w-auto object-contain" />
        {pins.map((pin, idx) => (
          <div
            key={pin.id}
            style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
            className="absolute -translate-x-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full border-2 border-background bg-primary text-xs font-bold text-primary-foreground shadow"
            title={pin.label || `Pin ${idx + 1}`}
          >
            {idx + 1}
          </div>
        ))}
      </div>

      {pins.length > 0 ? (
        <div className="space-y-2">
          {pins.map((pin, idx) => (
            <div key={pin.id} className="flex items-center gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                {idx + 1}
              </span>
              <Input
                placeholder={`Ετικέτα για Pin ${idx + 1}`}
                value={pin.label}
                onChange={(e) =>
                  onChangePins(pins.map((p) => (p.id === pin.id ? { ...p, label: e.target.value } : p)))
                }
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Αφαίρεση pin ${idx + 1}`}
                onClick={() => onChangePins(pins.filter((p) => p.id !== pin.id))}
              >
                <Trash2 className="h-4 w-4 text-muted-foreground" />
              </Button>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">Δεν έχουν προστεθεί pins ακόμα — κάνε κλικ στην εικόνα.</p>
      )}
    </div>
  );
}