import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ExternalLink, Loader2, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { getPublishedQuizMaterialUrlFn } from "@/lib/quiz-materials.functions";
import { QUIZ_MATERIALS_BUCKET, type QuizMaterial } from "@/lib/quiz-materials";

export function QuizMaterialViewer({ material, teacherId, shareCode }: {
  material: QuizMaterial;
  teacherId?: string;
  shareCode?: string;
}) {
  const getPublicUrl = useServerFn(getPublishedQuizMaterialUrlFn);
  const { data: url, isPending, refetch } = useQuery({
    queryKey: ["quiz-material-url", teacherId ?? "public", shareCode ?? "", material.id, material.path],
    queryFn: async () => {
      if (teacherId) {
        const { data, error } = await supabase.storage.from(QUIZ_MATERIALS_BUCKET).createSignedUrl(material.path, 900);
        if (error) throw error;
        return data.signedUrl;
      }
      if (!shareCode) return null;
      return (await getPublicUrl({ data: { shareCode, materialId: material.id } })).signedUrl;
    },
    staleTime: 10 * 60 * 1000,
    refetchInterval: 10 * 60 * 1000,
    retry: 1,
  });

  return (
    <div className="min-w-0 space-y-3">
      <p className="break-words text-sm font-medium">{material.filename}</p>
      {isPending ? <div className="flex h-32 items-center justify-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Φόρτωση υλικού...</div> : !url ? (
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          <span>Το αρχείο δεν είναι διαθέσιμο.</span>
          <Button type="button" size="sm" variant="outline" onClick={() => refetch()}><RefreshCw className="mr-2 h-4 w-4" />Δοκιμή ξανά</Button>
        </div>
      ) : material.kind === "image" ? (
        <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`Άνοιγμα εικόνας ${material.filename}`}>
          <img src={url} alt={material.filename} className="max-h-[32rem] w-full rounded-lg border border-border bg-background object-contain" />
        </a>
      ) : material.kind === "video" ? (
        <video src={url} controls playsInline preload="metadata" aria-label={material.filename} className="max-h-[32rem] w-full rounded-lg bg-secondary" />
      ) : (
        <div className="space-y-3">
          <iframe src={url} title={material.filename} className="h-[28rem] w-full rounded-lg border border-border bg-background" />
          <Button asChild variant="outline" size="sm"><a href={url} target="_blank" rel="noopener noreferrer"><ExternalLink className="mr-2 h-4 w-4" />Άνοιγμα PDF</a></Button>
        </div>
      )}
    </div>
  );
}