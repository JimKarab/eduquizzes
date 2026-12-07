import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";

export interface EditableAccount {
  userId: string;
  accountType: "teacher" | "student";
  fullName: string;
  email: string;
}

export function AdminAccountDialog({
  account,
  onClose,
  onSave,
}: {
  account: EditableAccount;
  onClose: () => void;
  onSave: (details: EditableAccount) => Promise<unknown>;
}) {
  const [fullName, setFullName] = useState(account.fullName);
  const [email, setEmail] = useState(account.email);
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!fullName.trim()) {
      toast.error("Δώσε ονοματεπώνυμο.");
      return;
    }
    if (!email.trim() || !email.includes("@")) {
      toast.error("Δώσε έγκυρο email.");
      return;
    }
    setSaving(true);
    try {
      await onSave({
        userId: account.userId,
        accountType: account.accountType,
        fullName: fullName.trim(),
        email: email.trim(),
      });
      toast.success("Ο λογαριασμός ενημερώθηκε.");
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Η ενημέρωση απέτυχε.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !saving) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            Επεξεργασία {account.accountType === "teacher" ? "καθηγητή" : "μαθητή"}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="admin-account-name">Ονοματεπώνυμο</Label>
            <Input id="admin-account-name" maxLength={120} value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="admin-account-email">Email</Label>
            <Input id="admin-account-email" type="email" maxLength={200} value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={saving} onClick={onClose}>Ακύρωση</Button>
          <Button disabled={saving} onClick={save}>{saving ? "Αποθήκευση..." : "Αποθήκευση"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}