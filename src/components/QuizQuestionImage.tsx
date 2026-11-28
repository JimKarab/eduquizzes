import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export function QuizQuestionImage({
  imageUrl,
  alt = "Εικόνα ερώτησης",
  className = "max-h-64 rounded-lg border border-border object-contain bg-background",
}: {
  imageUrl: string | null | undefined;
  alt?: string;
  className?: string;
}) {
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!imageUrl) {
      setResolvedUrl(null);
      return;
    }
    if (imageUrl.startsWith("http://") || imageUrl.startsWith("https://") || imageUrl.startsWith("data:")) {
      setResolvedUrl(imageUrl);
      return;
    }
    let active = true;
    supabase.storage
      .from("quiz-images")
      .createSignedUrl(imageUrl, 3600)
      .then(({ data }) => {
        if (active && data?.signedUrl) setResolvedUrl(data.signedUrl);
      });
    return () => {
      active = false;
    };
  }, [imageUrl]);

  if (!resolvedUrl) return null;
  return <img src={resolvedUrl} alt={alt} className={className} />;
}