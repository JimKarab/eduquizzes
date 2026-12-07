import { useState } from "react";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { GraduationCap, Pencil, Shield, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import {
  deleteAdminAccountFn,
  deleteAdminClassFn,
  getAdminOverviewFn,
  updateAdminAccountFn,
  updateAdminClassFn,
} from "@/lib/admin.functions";
import { AdminAccountDialog, type EditableAccount } from "@/components/AdminAccountDialog";
import { ClassDetailsDialog } from "@/components/ClassDetailsDialog";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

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
  const deleteClass = useServerFn(deleteAdminClassFn);
  const updateAccount = useServerFn(updateAdminAccountFn);
  const deleteAccount = useServerFn(deleteAdminAccountFn);
  const [editingClass, setEditingClass] = useState<{
    id: string;
    name: string;
    section: string | null;
    subject: string | null;
  } | null>(null);
  const [editingAccount, setEditingAccount] = useState<EditableAccount | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-overview", user.id],
    queryFn: () => getOverview(),
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin-overview", user.id] });

  const saveClass = useMutation({
    mutationFn: (details: { classId: string; name: string; section: string; subject: string }) =>
      updateClass({ data: details }),
    onSuccess: refresh,
  });

  const removeClass = useMutation({
    mutationFn: (classId: string) => deleteClass({ data: { classId } }),
    onSuccess: () => { toast.success("Η τάξη διαγράφηκε."); refresh(); },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Η διαγραφή απέτυχε."),
  });

  const saveAccount = useMutation({
    mutationFn: (details: EditableAccount) => updateAccount({ data: details }),
    onSuccess: refresh,
  });

  const removeAccount = useMutation({
    mutationFn: (payload: { userId: string; accountType: "teacher" | "student" }) =>
      deleteAccount({ data: payload }),
    onSuccess: () => { toast.success("Ο λογαριασμός διαγράφηκε."); refresh(); },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Η διαγραφή απέτυχε."),
  });

  const teachers = data?.teachers ?? [];
  const students = data?.students ?? [];
  const classes = data?.classes ?? [];
  const teacherById = new Map(teachers.map((t) => [t.user_id, t]));

  function confirmDeleteClass(classId: string, name: string) {
    if (window.confirm(`Να διαγραφεί η τάξη «${name}»;`)) removeClass.mutate(classId);
  }

  function confirmDeleteAccount(userId: string, accountType: "teacher" | "student", label: string) {
    const roleLabel = accountType === "teacher" ? "καθηγητή" : "μαθητή";
    if (window.confirm(`Να διαγραφεί οριστικά ο λογαριασμός ${roleLabel} «${label}» και τα δεδομένα του;`)) {
      removeAccount.mutate({ userId, accountType });
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2">
          <Shield className="h-6 w-6 text-primary" />
          Κεντρική Διαχείριση
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Διαχείριση λογαριασμών καθηγητών, μαθητών και τάξεων.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-5">
          <p className="text-xs font-medium text-muted-foreground">Καθηγητές</p>
          <p className="mt-1 text-3xl font-bold">{teachers.length}</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-5">
          <p className="text-xs font-medium text-muted-foreground">Μαθητές</p>
          <p className="mt-1 text-3xl font-bold">{students.length}</p>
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
      ) : (
        <Tabs defaultValue="classes" className="space-y-4">
          <TabsList className="w-full justify-start overflow-x-auto">
            <TabsTrigger value="classes">Τάξεις ({classes.length})</TabsTrigger>
            <TabsTrigger value="teachers">Καθηγητές ({teachers.length})</TabsTrigger>
            <TabsTrigger value="students">Μαθητές ({students.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="classes">
            {classes.length === 0 ? (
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
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h2 className="text-lg font-semibold truncate">{cls.name}</h2>
                          <p className="text-xs text-muted-foreground">
                            {[cls.section, cls.subject].filter(Boolean).join(" · ") || "Χωρίς επιπλέον στοιχεία"} ·{" "}
                            {studentCount} {studentCount === 1 ? "μαθητής" : "μαθητές"}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setEditingClass({ id: cls.id, name: cls.name, section: cls.section, subject: cls.subject })}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={removeClass.isPending}
                            onClick={() => confirmDeleteClass(cls.id, cls.name)}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-destructive" />
                          </Button>
                        </div>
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
          </TabsContent>

          <TabsContent value="teachers">
            {teachers.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center space-y-2">
                <Users className="mx-auto h-8 w-8 text-muted-foreground" />
                <p className="text-base font-medium">Δεν υπάρχουν εγγεγραμμένοι καθηγητές.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {teachers.map((t) => (
                  <div key={t.user_id} className="rounded-xl border border-border bg-card p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium truncate">{t.full_name || "Χωρίς όνομα"}</p>
                      <p className="text-xs text-muted-foreground truncate">{t.email || "Χωρίς email"}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setEditingAccount({ userId: t.user_id, accountType: "teacher", fullName: t.full_name ?? "", email: t.email ?? "" })}
                      >
                        <Pencil className="mr-1.5 h-3.5 w-3.5" />
                        Επεξεργασία
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={removeAccount.isPending}
                        onClick={() => confirmDeleteAccount(t.user_id, "teacher", t.full_name || t.email || "Καθηγητής")}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-destructive" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="students">
            {students.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center space-y-2">
                <GraduationCap className="mx-auto h-8 w-8 text-muted-foreground" />
                <p className="text-base font-medium">Δεν υπάρχουν εγγεγραμμένοι μαθητές.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {students.map((s) => (
                  <div key={s.user_id} className="rounded-xl border border-border bg-card p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium truncate">{s.full_name || "Χωρίς όνομα"}</p>
                      <p className="text-xs text-muted-foreground truncate">{s.email || "Χωρίς email"}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setEditingAccount({ userId: s.user_id, accountType: "student", fullName: s.full_name ?? "", email: s.email ?? "" })}
                      >
                        <Pencil className="mr-1.5 h-3.5 w-3.5" />
                        Επεξεργασία
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={removeAccount.isPending}
                        onClick={() => confirmDeleteAccount(s.user_id, "student", s.full_name || s.email || "Μαθητής")}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-destructive" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      )}

      {editingClass ? (
        <ClassDetailsDialog
          classDetails={editingClass}
          onClose={() => setEditingClass(null)}
          onSave={(details) => saveClass.mutateAsync(details)}
        />
      ) : null}
      {editingAccount ? (
        <AdminAccountDialog
          account={editingAccount}
          onClose={() => setEditingAccount(null)}
          onSave={(details) => saveAccount.mutateAsync(details)}
        />
      ) : null}
    </div>
  );
}