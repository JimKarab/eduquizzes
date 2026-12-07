import { useState } from "react";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Pencil, Shield, Users } from "lucide-react";
import { getAdminOverviewFn, updateAdminClassFn } from "@/lib/admin.functions";
import { ClassDetailsDialog } from "@/components/ClassDetailsDialog";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/admin")({
  beforeLoad: ({ context }) => {
    if (context.role !== "admin") {
      throw redirect({ to: context.role === "student" ? "/student" : "/dashboard" });
    }
  },
  head: () => ({
    meta: [
      { title: "Κεντρική Διαχείριση — EduQuizzes" },
      { name: "description", content: "Εποπτεία καθηγητών και τάξεων από τον κεντρικό διαχειριστή του EduQuizzes." },
      { property: "og:title", content: "Κεντρική Διαχείριση — EduQuizzes" },
      { property: "og:description", content: "Εποπτεία καθηγητών και τάξεων από τον κεντρικό διαχειριστή του EduQuizzes." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AdminPage,
});

function AdminPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const getOverview = useServerFn(getAdminOverviewFn);
  const updateClass = useServerFn(updateAdminClassFn);
  const [editingClass, setEditingClass] = useState<{
    id: string;
    name: string;
    section: string | null;
    subject: string | null;
  } | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-overview", user.id],
    queryFn: () => getOverview(),
  });

  const saveClass = useMutation({
    mutationFn: (details: { classId: string; name: string; section: string; subject: string }) =>
      updateClass({ data: details }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-overview", user.id] });
    },
  });

  const teachers = data?.teachers ?? [];
  const classes = data?.classes ?? [];
  const teacherById = new Map(teachers.map((t) => [t.user_id, t]));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2">
            <Shield className="h-6 w-6 text-primary" />
            Κεντρική Διαχείριση
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Εποπτεία όλων των καθηγητών και των τάξεων. Κάθε καθηγητής διαχειρίζεται τις δικές του τάξεις.
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-border bg-card p-5">
          <p className="text-xs font-medium text-muted-foreground">Εγγεγραμμένοι Καθηγητές</p>
          <p className="mt-1 text-3xl font-bold">{teachers.length}</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-5">
          <p className="text-xs font-medium text-muted-foreground">Σύνολο Τάξεων</p>
          <p className="mt-1 text-3xl font-bold">{classes.length}</p>
        </div>
      </div>

      {isLoading ? (
        <div className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
          Φόρτωση δεδομένων διαχείρισης...
        </div>
      ) : error ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-sm text-destructive">
          {error instanceof Error ? error.message : "Δεν ήταν δυνατή η φόρτωση των στοιχείων."}
        </div>
      ) : classes.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center space-y-2">
          <Users className="mx-auto h-8 w-8 text-muted-foreground" />
          <p className="text-base font-medium">Δεν έχουν δημιουργηθεί τάξεις ακόμα.</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {classes.map((cls) => {
            const teacher = teacherById.get(cls.teacher_id);
            const studentCount = Array.isArray(cls.class_students) ? (cls.class_students[0]?.count ?? 0) : 0;
            return (
              <div key={cls.id} className="rounded-xl border border-border bg-card p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-lg font-semibold truncate">{cls.name}</h2>
                    <p className="text-xs text-muted-foreground">
                      {[cls.section, cls.subject].filter(Boolean).join(" · ") || "Χωρίς επιπλέον στοιχεία"} ·{" "}
                      {studentCount} {studentCount === 1 ? "μαθητής" : "μαθητές"}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setEditingClass({
                        id: cls.id,
                        name: cls.name,
                        section: cls.section,
                        subject: cls.subject,
                      })
                    }
                  >
                    <Pencil className="mr-1.5 h-3.5 w-3.5" />
                    Επεξεργασία
                  </Button>
                </div>
                <div className="rounded-lg bg-secondary/40 px-3 py-2 text-xs text-muted-foreground flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Καθηγητής:{" "}
                    <strong className="text-foreground">
                      {teacher?.full_name || teacher?.email || "Χωρίς όνομα"}
                    </strong>
                  </span>
                  {cls.join_code ? <code className="font-mono font-semibold">{cls.join_code}</code> : null}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {editingClass ? (
        <ClassDetailsDialog
          classDetails={editingClass}
          onClose={() => setEditingClass(null)}
          onSave={(details) => saveClass.mutateAsync(details)}
        />
      ) : null}
    </div>
  );
}