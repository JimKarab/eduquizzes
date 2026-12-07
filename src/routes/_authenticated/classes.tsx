import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Upload, Trash2, UserPlus, Users, FileSpreadsheet, Copy, Link2, FileBarChart, Pencil } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { teacherClasses } from "@/lib/account-data";
import { parseClassroomCsv } from "@/lib/quiz-types";
import { ClassDetailsDialog } from "@/components/ClassDetailsDialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/classes")({
  head: () => ({
    meta: [
      { title: "Τάξεις & Google Classroom — EduQuizzes" },
      { name: "description", content: "Διαχείριση τάξεων και εισαγωγή μαθητών από Google Classroom." },
      { property: "og:title", content: "Τάξεις & Google Classroom — EduQuizzes" },
      { property: "og:description", content: "Διαχείριση τάξεων και εισαγωγή μαθητών από Google Classroom." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ClassesPage,
});

function ClassesPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();

  const [newClassOpen, setNewClassOpen] = useState(false);
  const [className, setClassName] = useState("");
  const [classSection, setClassSection] = useState("");
  const [classSubject, setClassSubject] = useState("");
  const [editingClass, setEditingClass] = useState<{
    id: string;
    name: string;
    section: string | null;
    subject: string | null;
  } | null>(null);

  const [importClassId, setImportClassId] = useState<string | null>(null);
  const [csvText, setCsvText] = useState("");

  const [addStudentClassId, setAddStudentClassId] = useState<string | null>(null);
  const [studentName, setStudentName] = useState("");
  const [studentEmail, setStudentEmail] = useState("");

  const { data: classes = [], isLoading } = useQuery({
    queryKey: ["teacher-classes", user.id],
    queryFn: async () => {
      const { data, error } = await teacherClasses(user.id);
      if (error) throw error;
      return data ?? [];
    },
  });

  const createClass = useMutation({
    mutationFn: async () => {
      const trimmed = className.trim();
      if (!trimmed) throw new Error("Δώσε όνομα τάξης.");
      const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
      let joinCode = "";
      for (let i = 0; i < 6; i++) {
        joinCode += chars[Math.floor(Math.random() * chars.length)] ?? "A";
      }
      const { error } = await supabase.from("classes").insert({
        teacher_id: user.id,
        name: trimmed,
        section: classSection.trim() || null,
        subject: classSubject.trim() || null,
        join_code: joinCode,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["teacher-classes"] });
      setNewClassOpen(false);
      setClassName("");
      setClassSection("");
      setClassSubject("");
      toast.success("Η τάξη δημιουργήθηκε!");
    },
    onError: (err: Error) => toast.error(err.message || "Αποτυχία δημιουργίας τάξης."),
  });

  const deleteClass = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("classes").delete().eq("id", id).eq("teacher_id", user.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["teacher-classes"] });
      toast.success("Η τάξη διαγράφηκε.");
    },
  });

  const updateClass = useMutation({
    mutationFn: async (details: { classId: string; name: string; section: string; subject: string }) => {
      const { error } = await supabase
        .from("classes")
        .update({
          name: details.name,
          section: details.section || null,
          subject: details.subject || null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", details.classId)
        .eq("teacher_id", user.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["teacher-classes", user.id] });
    },
  });

  const addStudent = useMutation({
    mutationFn: async () => {
      if (!addStudentClassId || !studentName.trim()) {
        throw new Error("Συμπλήρωσε το ονοματεπώνυμο του μαθητή.");
      }
      const cleanEmail = studentEmail.trim().toLowerCase() || null;
      const { error } = await supabase.from("class_students").insert({
        class_id: addStudentClassId,
        teacher_id: user.id,
        student_name: studentName.trim(),
        student_email: cleanEmail,
        status: cleanEmail ? "invited" : "active",
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["teacher-classes"] });
      setAddStudentClassId(null);
      setStudentName("");
      setStudentEmail("");
      toast.success("Ο μαθητής προστέθηκε.");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const importStudents = useMutation({
    mutationFn: async () => {
      if (!importClassId) return;
      const parsed = parseClassroomCsv(csvText);
      if (parsed.length === 0) {
        throw new Error("Δεν βρέθηκαν μαθητές στο κείμενο ή αρχείο CSV.");
      }
      const rows = parsed.map((s) => ({
        class_id: importClassId,
        teacher_id: user.id,
        student_name: s.student_name,
        student_email: s.student_email,
      }));
      const { error } = await supabase.from("class_students").insert(rows);
      if (error) throw error;
      return parsed.length;
    },
    onSuccess: (count) => {
      queryClient.invalidateQueries({ queryKey: ["teacher-classes"] });
      setImportClassId(null);
      setCsvText("");
      toast.success(`Εισήχθησαν ${count ?? 0} μαθητές από το Google Classroom!`);
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const deleteStudent = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("class_students").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["teacher-classes"] });
      toast.success("Ο μαθητής αφαιρέθηκε.");
    },
  });

  function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setCsvText(String(reader.result ?? ""));
    };
    reader.readAsText(file);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Τάξεις &amp; Google Classroom</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Δημιούργησε τμήματα και εισήγαγε μαθητές από αρχείο CSV του Google Classroom.
          </p>
        </div>
        <Button onClick={() => setNewClassOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          Νέα Τάξη
        </Button>
      </div>

      {isLoading ? (
        <div className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
          Φόρτωση τάξεων...
        </div>
      ) : classes.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center space-y-3">
          <Users className="mx-auto h-8 w-8 text-muted-foreground" />
          <p className="text-base font-medium">Δεν υπάρχουν τάξεις ακόμα.</p>
          <p className="text-sm text-muted-foreground">
            Πρόσθεσε την πρώτη σου τάξη και εισήγαγε το μαθητολόγιο από Google Classroom.
          </p>
          <Button onClick={() => setNewClassOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            Δημιουργία Τάξης
          </Button>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {classes.map((cls) => {
            const students = Array.isArray(cls.class_students) ? cls.class_students : [];
            return (
              <div key={cls.id} className="rounded-xl border border-border bg-card p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold">{cls.name}</h2>
                    <p className="text-xs text-muted-foreground">
                      {[cls.section, cls.subject].filter(Boolean).join(" · ") || "Χωρίς επιπλέον στοιχεία"} ·{" "}
                      {students.length} {students.length === 1 ? "μαθητής" : "μαθητές"}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Επεξεργασία τάξης"
                    onClick={() =>
                      setEditingClass({
                        id: cls.id,
                        name: cls.name,
                        section: cls.section,
                        subject: cls.subject,
                      })
                    }
                  >
                    <Pencil className="h-4 w-4 text-muted-foreground" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Διαγραφή τάξης"
                    onClick={() => deleteClass.mutate(cls.id)}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>

                {cls.join_code ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-secondary/40 px-3 py-2">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-muted-foreground">Κωδικός Τάξης:</span>
                      <code className="font-mono font-bold tracking-widest text-foreground">
                        {cls.join_code}
                      </code>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => {
                          navigator.clipboard.writeText(cls.join_code ?? "");
                          toast.success("Ο κωδικός τάξης αντιγράφηκε!");
                        }}
                      >
                        <Copy className="mr-1 h-3 w-3" />
                        Κωδικός
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => {
                          navigator.clipboard.writeText(`${window.location.origin}/join/${cls.join_code}`);
                          toast.success("Ο σύνδεσμος πρόσκλησης αντιγράφηκε!");
                        }}
                      >
                        <Link2 className="mr-1 h-3 w-3" />
                        Πρόσκληση
                      </Button>
                    </div>
                  </div>
                ) : null}

                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={() => setAddStudentClassId(cls.id)}>
                    <UserPlus className="mr-1.5 h-3.5 w-3.5" />
                    Πρόσκληση / Προσθήκη
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setImportClassId(cls.id)}>
                    <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" />
                    Εισαγωγή CSV
                  </Button>
                  <Button variant="secondary" size="sm" asChild>
                    <Link to="/classes/$classId/report" params={{ classId: cls.id }}>
                      <FileBarChart className="mr-1.5 h-3.5 w-3.5" />
                      Report Τάξης
                    </Link>
                  </Button>
                </div>

                {students.length > 0 ? (
                  <ul className="divide-y divide-border rounded-lg border border-border bg-background/60 max-h-56 overflow-y-auto">
                    {students.map((st) => (
                      <li key={st.id} className="flex items-center justify-between px-3 py-2 text-sm">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="font-medium truncate">{st.student_name}</p>
                            {st.status === "invited" ? (
                              <Badge variant="secondary" className="text-[10px]">
                                Πρόσκληση
                              </Badge>
                            ) : null}
                          </div>
                          {st.student_email ? (
                            <p className="text-xs text-muted-foreground truncate">{st.student_email}</p>
                          ) : null}
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 shrink-0"
                          onClick={() => deleteStudent.mutate(st.id)}
                          aria-label="Αφαίρεση μαθητή"
                        >
                          <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-muted-foreground">Δεν έχουν προστεθεί μαθητές σε αυτή την τάξη.</p>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={newClassOpen} onOpenChange={setNewClassOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Νέα Τάξη</DialogTitle>
            <DialogDescription>Οργάνωσε τα quiz και τους μαθητές σου ανά τμήμα.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="cls-name">Όνομα Τάξης *</Label>
              <Input
                id="cls-name"
                placeholder="π.χ. Α' Λυκείου — Τμήμα Α1"
                value={className}
                onChange={(e) => setClassName(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="cls-section">Τμήμα</Label>
                <Input
                  id="cls-section"
                  placeholder="π.χ. Α1"
                  value={classSection}
                  onChange={(e) => setClassSection(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cls-subject">Μάθημα</Label>
                <Input
                  id="cls-subject"
                  placeholder="π.χ. Φυσική"
                  value={classSubject}
                  onChange={(e) => setClassSubject(e.target.value)}
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNewClassOpen(false)}>
              Ακύρωση
            </Button>
            <Button disabled={createClass.isPending} onClick={() => createClass.mutate()}>
              {createClass.isPending ? "Αποθήκευση..." : "Δημιουργία"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={addStudentClassId !== null} onOpenChange={(o) => !o && setAddStudentClassId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Προσθήκη Μαθητή</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="st-name">Ονοματεπώνυμο *</Label>
              <Input
                id="st-name"
                placeholder="π.χ. Μαρία Παπαδοπούλου"
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="st-email">Email (προαιρετικό)</Label>
              <Input
                id="st-email"
                type="email"
                placeholder="maria@school.gr"
                value={studentEmail}
                onChange={(e) => setStudentEmail(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddStudentClassId(null)}>
              Ακύρωση
            </Button>
            <Button disabled={addStudent.isPending} onClick={() => addStudent.mutate()}>
              Προσθήκη
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={importClassId !== null} onOpenChange={(o) => !o && setImportClassId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Εισαγωγή από Google Classroom</DialogTitle>
            <DialogDescription>
              Ανέβασε το CSV από το Google Classroom ή επικόλλησε τη λίστα μαθητών (Όνομα, Email ανά γραμμή).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="csv-file">Αρχείο CSV</Label>
              <Input id="csv-file" type="file" accept=".csv,.txt" onChange={handleFileUpload} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="csv-text">Ή επικόλληση λίστας</Label>
              <Textarea
                id="csv-text"
                rows={6}
                placeholder={"Γιώργος Νικολάου, giorgos@school.gr\nΕλένη Κώστα, eleni@school.gr"}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setImportClassId(null)}>
              Ακύρωση
            </Button>
            <Button disabled={importStudents.isPending} onClick={() => importStudents.mutate()}>
              <Upload className="mr-2 h-4 w-4" />
              {importStudents.isPending ? "Εισαγωγή..." : "Εισαγωγή Μαθητών"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {editingClass ? (
        <ClassDetailsDialog
          classDetails={editingClass}
          onClose={() => setEditingClass(null)}
          onSave={(details) => updateClass.mutateAsync(details)}
        />
      ) : null}
    </div>
  );
}