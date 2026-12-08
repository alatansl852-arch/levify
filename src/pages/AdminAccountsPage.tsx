import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { Pencil, Search, Trash2, UserPlus, Users } from 'lucide-react';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

type Role = 'employee' | 'hr' | 'ovcaa' | 'ovcaf' | 'admin';

interface Account {
  id: number;
  employee_id: string;
  email: string;
  full_name: string;
  department: string | null;
  position: string | null;
  role: Role;
  sex: 'male' | 'female' | null;
  employee_type: 'teaching' | 'non-teaching' | null;
  employment_type: string | null;
  salary_grade: number | null;
  monthly_salary: number | string | null;
  vacation_leave_balance: number | string | null;
  sick_leave_balance: number | string | null;
  special_privilege_leave_balance: number | string | null;
  forced_leave_balance: number | string | null;
  total_leave_credits: number | string | null;
}

const ROLE_LABELS: Record<Role, string> = {
  employee: 'Employee', hr: 'HR', ovcaa: 'OVCAA', ovcaf: 'OVCAF', admin: 'Admin',
};

const emptyForm = {
  employee_id: '', full_name: '', email: '', password: '',
  department: '', position: '', role: 'employee' as Role,
  sex: '', employee_type: '', employment_type: '',
  salary_grade: '', monthly_salary: '',
  vacation_leave_balance: '', sick_leave_balance: '',
  special_privilege_leave_balance: '3', forced_leave_balance: '5', total_leave_credits: '',
};
type FormState = typeof emptyForm;

const headers = () => ({
  Authorization: `Bearer ${localStorage.getItem('levify_token')}`,
  'Content-Type': 'application/json',
});

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v));

export default function AdminAccountsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | Role>('all');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Account | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);

  const [toDelete, setToDelete] = useState<Account | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/admin/accounts`, { headers: headers() });
      const data = await res.json();
      if (data.success) setAccounts(data.accounts);
      else toast.error('Could not load accounts', { description: data.message });
    } catch {
      toast.error('Could not load accounts', { description: 'Check your connection and try again.' });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  // /admin/accounts?new=1 opens the Add form directly (from the admin dashboard)
  useEffect(() => {
    if (searchParams.get('new') === '1') {
      openCreate();
      searchParams.delete('new');
      setSearchParams(searchParams, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return accounts.filter((a) =>
      (roleFilter === 'all' || a.role === roleFilter) &&
      (!q || [a.full_name, a.email, a.employee_id, a.department].some((v) => str(v).toLowerCase().includes(q)))
    );
  }, [accounts, search, roleFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormOpen(true);
  };

  const openEdit = (a: Account) => {
    setEditing(a);
    setForm({
      employee_id: a.employee_id, full_name: a.full_name, email: a.email, password: '',
      department: str(a.department), position: str(a.position), role: a.role,
      sex: str(a.sex), employee_type: str(a.employee_type), employment_type: str(a.employment_type),
      salary_grade: str(a.salary_grade), monthly_salary: str(a.monthly_salary),
      vacation_leave_balance: str(a.vacation_leave_balance), sick_leave_balance: str(a.sick_leave_balance),
      special_privilege_leave_balance: str(a.special_privilege_leave_balance),
      forced_leave_balance: str(a.forced_leave_balance), total_leave_credits: str(a.total_leave_credits),
    });
    setFormOpen(true);
  };

  const set = (k: keyof FormState) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    if (!form.full_name.trim() || !form.email.trim() || !form.employee_id.trim()) {
      toast.error('Name, email and employee ID are required');
      return;
    }
    if (!editing && form.password.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }
    if (form.role === 'employee' && (!form.sex || !form.employee_type)) {
      toast.error('Set the sex and employee type for employee accounts', {
        description: 'These decide which leave types the employee can file.',
      });
      return;
    }

    const body: Record<string, string> = { ...form };
    if (editing && !body.password) delete body.password;

    setSaving(true);
    try {
      const res = await fetch(`${API_BASE_URL}/admin/accounts${editing ? `/${editing.id}` : ''}`, {
        method: editing ? 'PUT' : 'POST',
        headers: headers(),
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!data.success) {
        toast.error(editing ? 'Could not save changes' : 'Could not add account', { description: data.message });
        return;
      }
      toast.success(editing ? 'Account updated' : 'Account added', { description: data.account.full_name });
      setFormOpen(false);
      load();
    } catch {
      toast.error('Request failed', { description: 'Check your connection and try again.' });
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      const res = await fetch(`${API_BASE_URL}/admin/accounts/${toDelete.id}`, { method: 'DELETE', headers: headers() });
      const data = await res.json();
      if (!data.success) {
        toast.error('Could not delete account', { description: data.message });
        return;
      }
      toast.success('Account deleted', { description: toDelete.full_name });
      setToDelete(null);
      load();
    } finally {
      setDeleting(false);
    }
  };

  const isEmployeeRole = form.role === 'employee';

  return (
    <DashboardLayout>
      <PageHeader title="Accounts" description="Add, edit and delete Levify accounts">
        <Button onClick={openCreate}>
          <UserPlus className="mr-2 h-4 w-4" />
          Add account
        </Button>
      </PageHeader>

      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <CardTitle className="text-lg flex items-center gap-2"><Users className="h-5 w-5" />All accounts</CardTitle>
              <CardDescription>{isLoading ? 'Loading...' : `${filtered.length} of ${accounts.length} accounts`}</CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input placeholder="Search name, email, ID..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9 w-[250px]" />
              </div>
              <Select value={roleFilter} onValueChange={(v) => setRoleFilter(v as 'all' | Role)}>
                <SelectTrigger className="w-[150px]"><SelectValue placeholder="Role" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All roles</SelectItem>
                  {(Object.keys(ROLE_LABELS) as Role[]).map((r) => <SelectItem key={r} value={r}>{ROLE_LABELS[r]}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Employee ID</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Sex</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">Loading...</TableCell></TableRow>
                ) : filtered.length === 0 ? (
                  <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">No accounts match your search</TableCell></TableRow>
                ) : filtered.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell>
                      <p className="font-medium">{a.full_name}</p>
                      <p className="text-xs text-muted-foreground">{a.email}</p>
                    </TableCell>
                    <TableCell className="text-sm">{a.employee_id}</TableCell>
                    <TableCell><Badge variant={a.role === 'employee' ? 'outline' : 'default'}>{ROLE_LABELS[a.role]}</Badge></TableCell>
                    <TableCell className="text-sm">{a.employee_type === 'teaching' ? 'Faculty' : a.employee_type === 'non-teaching' ? 'Staff' : '—'}</TableCell>
                    <TableCell className="text-sm capitalize">
                      {a.sex ?? (a.role === 'employee' ? <span className="text-destructive">Not set</span> : '—')}
                    </TableCell>
                    <TableCell className="text-sm">{a.employment_type ?? '—'}</TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <Button variant="ghost" size="sm" onClick={() => openEdit(a)} aria-label={`Edit ${a.full_name}`}><Pencil className="h-4 w-4" /></Button>
                      <Button variant="ghost" size="sm" onClick={() => setToDelete(a)} aria-label={`Delete ${a.full_name}`}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Add / edit */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="sm:max-w-[640px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? `Edit ${editing.full_name}` : 'Add account'}</DialogTitle>
            <DialogDescription>
              {editing ? 'Leave the password blank to keep the current one.' : 'The user signs in with this email and password.'}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="f-name">Full name *</Label>
              <Input id="f-name" value={form.full_name} onChange={(e) => set('full_name')(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="f-email">Email *</Label>
              <Input id="f-email" type="email" value={form.email} onChange={(e) => set('email')(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="f-pass">{editing ? 'New password' : 'Password *'}</Label>
              <Input id="f-pass" type="text" value={form.password} onChange={(e) => set('password')(e.target.value)} placeholder={editing ? 'Unchanged' : 'At least 6 characters'} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="f-id">Employee ID *</Label>
              <Input id="f-id" value={form.employee_id} onChange={(e) => set('employee_id')(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Role *</Label>
              <Select value={form.role} onValueChange={(v) => set('role')(v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(Object.keys(ROLE_LABELS) as Role[]).map((r) => <SelectItem key={r} value={r}>{ROLE_LABELS[r]}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="f-dept">Department / office</Label>
              <Input id="f-dept" value={form.department} onChange={(e) => set('department')(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="f-pos">Position</Label>
              <Input id="f-pos" value={form.position} onChange={(e) => set('position')(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Sex {isEmployeeRole && '*'}</Label>
              <Select value={form.sex || undefined} onValueChange={(v) => set('sex')(v)}>
                <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="female">Female</SelectItem>
                  <SelectItem value="male">Male</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Employee type {isEmployeeRole && '*'}</Label>
              <Select value={form.employee_type || undefined} onValueChange={(v) => set('employee_type')(v)}>
                <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="teaching">Faculty (teaching)</SelectItem>
                  <SelectItem value="non-teaching">Staff (non-teaching)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Employment status</Label>
              <Select value={form.employment_type || undefined} onValueChange={(v) => set('employment_type')(v)}>
                <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>
                  {['Permanent', 'Temporary', 'Probationary', 'Contractual'].map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="f-sg">Salary grade</Label>
              <Input id="f-sg" type="number" min="0" value={form.salary_grade} onChange={(e) => set('salary_grade')(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="f-sal">Monthly salary (₱)</Label>
              <Input id="f-sal" type="number" min="0" step="0.01" value={form.monthly_salary} onChange={(e) => set('monthly_salary')(e.target.value)} />
            </div>

            {isEmployeeRole && (
              <>
                <p className="sm:col-span-2 text-sm font-medium pt-2 border-t">Leave credits</p>
                <div className="space-y-1.5">
                  <Label htmlFor="f-vl">Vacation leave</Label>
                  <Input id="f-vl" type="number" min="0" step="0.01" value={form.vacation_leave_balance} onChange={(e) => set('vacation_leave_balance')(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="f-sl">Sick leave</Label>
                  <Input id="f-sl" type="number" min="0" step="0.01" value={form.sick_leave_balance} onChange={(e) => set('sick_leave_balance')(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="f-spl">Special privilege leave</Label>
                  <Input id="f-spl" type="number" min="0" step="0.01" value={form.special_privilege_leave_balance} onChange={(e) => set('special_privilege_leave_balance')(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="f-fl">Forced leave</Label>
                  <Input id="f-fl" type="number" min="0" step="0.01" value={form.forced_leave_balance} onChange={(e) => set('forced_leave_balance')(e.target.value)} />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="f-tc">Total leave credits (lifetime)</Label>
                  <Input id="f-tc" type="number" min="0" step="0.01" value={form.total_leave_credits} onChange={(e) => set('total_leave_credits')(e.target.value)} />
                </div>
              </>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button onClick={save} disabled={saving}>{saving ? 'Saving...' : editing ? 'Save changes' : 'Add account'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirm */}
      <Dialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Delete {toDelete?.full_name}?</DialogTitle>
            <DialogDescription>
              They will no longer be able to sign in. Their past leave applications stay in the records.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setToDelete(null)}>Cancel</Button>
            <Button variant="destructive" onClick={confirmDelete} disabled={deleting}>{deleting ? 'Deleting...' : 'Delete account'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}