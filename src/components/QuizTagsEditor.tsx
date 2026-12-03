import { useState } from "react";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { normalizeQuizTags, matchesQuizTag } from "@/lib/quiz-tags";

interface QuizTagsEditorProps {
  tags: string[];
  suggestions: string[];
  onChange: (tags: string[]) => void;
}

export function QuizTagsEditor({ tags, suggestions, onChange }: QuizTagsEditorProps) {
  const [draft, setDraft] = useState("");
  function addDraft() {
    onChange(normalizeQuizTags([...tags, draft]));
    setDraft("");
  }
  return (
    <div className="space-y-2">
      <Label htmlFor="quiz-tag-input">Ετικέτες</Label>
      <div className="flex gap-2">
        <Input
          id="quiz-tag-input"
          placeholder="π.χ. Α΄ Γυμνασίου"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={addDraft}
          onKeyDown={(event) => {
            if (event.key === "Enter") { event.preventDefault(); addDraft(); }
          }}
        />
        <Button type="button" variant="outline" size="icon" aria-label="Προσθήκη ετικέτας" title="Προσθήκη ετικέτας" onClick={addDraft}>
          <Plus />
        </Button>
      </div>
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {tags.map((tag) => (
            <span key={tag} className="inline-flex max-w-full items-center gap-1 rounded-md bg-secondary pl-2 text-sm text-secondary-foreground">
              <span className="break-words min-w-0">{tag}</span>
              <Button type="button" variant="ghost" size="icon" className="h-7 w-7 shrink-0" aria-label={`Αφαίρεση ετικέτας ${tag}`} title="Αφαίρεση ετικέτας" onClick={() => onChange(tags.filter((item) => item !== tag))}>
                <X />
              </Button>
            </span>
          ))}
        </div>
      )}
      {suggestions.some((tag) => !matchesQuizTag(tags, tag)) && (
        <div className="flex flex-wrap gap-2">
          {suggestions.filter((tag) => !matchesQuizTag(tags, tag)).map((tag) => (
            <Button key={tag} type="button" size="sm" variant="outline" className="max-w-full h-auto min-h-8 whitespace-normal text-left" onClick={() => onChange(normalizeQuizTags([...tags, tag]))}>
              <Plus className="shrink-0" />{tag}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}