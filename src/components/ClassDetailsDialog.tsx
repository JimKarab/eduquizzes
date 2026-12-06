import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";

export function ClassDetailsDialog({ classDetails, onClose, onSave }: {
  classDetails: { id: string; name: string; section: string | null; subject: string | null };
  onClose: () => void;
  onSave: (details: { classId: string; name: string; section: string; subject: string }) => Promise<unknown>;
}) {
  const [name, setName] = useState(classDetails.name);
  const [section, setSection] = useState(classDetails.section ?? "");
  const [subject, setSubject] = useState(classDetails.subject ?? "");
  const [saving, setSaving] = useState(false);
  async function save() {
    if (!name.trim()) { toast.error("Δώσε όνομα τάξης."); return; }
    setSaving(true);
    try {
      await onSave({ classId: classDetails.id, name: name.trim(), section: section.trim(), subject: subject.trim() });
      toast.success("Η τάξη ενημερώθηκε.");
      onClose();
    } catch (error) { toast.error(error instanceof Error ? error.message : "Η ενημέρωση απέτυχε."); }
    finally { setSaving(false); }
  }
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !saving) onClose(); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Επεξεργασία τάξης</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5"><Label htmlFor="edit-class-name">Όνομα τάξης</Label><Input id="edit-class-name" maxLength={200} value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="edit-class-section">Τμήμα</Label><Input id="edit-class-section" maxLength={100} value={section} onChange={(e) => setSection(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="edit-class-subject">Μάθημα</Label><Input id="edit-class-subject" maxLength={200} value={subject} onChange={(e) => setSubject(e.target.value)} /></div>
        </div>
        <DialogFooter><Button variant="outline" disabled={saving} onClick={onClose}>Ακύρωση</Button><Button disabled={saving} onClick={save}>{saving ? "Αποθήκευση..." : "Αποθήκευση"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}