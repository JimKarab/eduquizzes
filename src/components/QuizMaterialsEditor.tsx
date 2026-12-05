import { useRef, useState } from "react";
import { Loader2, Paperclip, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { QuizMaterialViewer } from "@/components/QuizMaterialViewer";
import { MATERIAL_MIME_TYPES, QUIZ_MATERIALS_BUCKET, validateMaterialFile, type QuizMaterial } from "@/lib/quiz-materials";

export function QuizMaterialsEditor({ teacherId, materials, enabled, onChange, onEnabledChange, onUploadingChange }: {
  teacherId: string;
  materials: QuizMaterial[];
  enabled: boolean;
  onChange: (materials: QuizMaterial[]) => void;
  onEnabledChange: (enabled: boolean) => void;
  onUploadingChange: (uploading: boolean) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true);
    onUploadingChange(true);
    const added: QuizMaterial[] = [];
    try {
      for (const file of Array.from(files)) {
        const kind = validateMaterialFile(file);
        const id = crypto.randomUUID();
        const ext = kind === "pdf" ? "pdf" : file.type.split("/")[1] ?? "bin";
        const path = `${teacherId}/${id}.${ext}`;
        const { error } = await supabase.storage.from(QUIZ_MATERIALS_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
        if (error) throw error;
        added.push({ id, path, filename: file.name.slice(0, 200), kind });
      }
      toast.success("Το βοηθητικό υλικό προστέθηκε.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Αποτυχία ανεβάσματος αρχείου.");
    } finally {
      if (added.length) onChange([...materials, ...added]);
      setUploading(false);
      onUploadingChange(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <section className="space-y-4 border-y border-border py-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Βοηθητικό υλικό στην αρχή του quiz</h2>
        <div className="flex items-center gap-3">
          <Switch id="quiz-materials-enabled" checked={enabled} onCheckedChange={onEnabledChange} />
          <Label htmlFor="quiz-materials-enabled" className="cursor-pointer">Εμφάνιση στους μαθητές</Label>
        </div>
      </div>
      <input ref={inputRef} type="file" multiple accept={Object.keys(MATERIAL_MIME_TYPES).join(",")} className="hidden" aria-label="Προσθήκη βοηθητικού υλικού" onChange={(event) => upload(event.target.files)} />
      <Button type="button" variant="outline" disabled={uploading} onClick={() => inputRef.current?.click()}>
        {uploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Paperclip className="mr-2 h-4 w-4" />}
        {uploading ? "Ανέβασμα..." : "Προσθήκη εικόνας, PDF ή βίντεο"}
      </Button>
      {materials.map((material) => (
        <div key={material.id} className="space-y-3 border-t border-border pt-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-muted-foreground">{material.kind === "image" ? "Εικόνα" : material.kind === "pdf" ? "PDF" : "Βίντεο"}</span>
            <Button type="button" variant="ghost" size="icon" disabled={uploading} aria-label={`Αφαίρεση ${material.filename}`} onClick={() => onChange(materials.filter((item) => item.id !== material.id))}>
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          </div>
          <QuizMaterialViewer material={material} teacherId={teacherId} />
        </div>
      ))}
    </section>
  );
}