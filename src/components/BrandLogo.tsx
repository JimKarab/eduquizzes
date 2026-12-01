import { GraduationCap } from "lucide-react";

interface BrandLogoProps {
  compact?: boolean;
}

export function BrandLogo({ compact = false }: BrandLogoProps) {
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <GraduationCap className="h-5 w-5" />
      </div>
      <div className="flex flex-wrap items-baseline gap-x-1.5 min-w-0 leading-tight">
        <span className={`font-display font-bold tracking-tight ${compact ? "text-lg" : "text-xl"}`}>
          EduQuizzes
        </span>
        <span className="text-xs font-medium text-muted-foreground truncate">
          by Καραμπατάκη Δημήτρη
        </span>
      </div>
    </div>
  );
}