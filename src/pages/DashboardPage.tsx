import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useLeave, LeaveStatus } from '@/contexts/LeaveContext';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { StatCard } from '@/components/ui/stat-card';
import { StatusBadge } from '@/components/ui/status-badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Link } from 'react-router-dom';
import { getLeaveTypeLabel, formatDate } from '@/lib/leave-utils';
import { LeaveGuideButton } from '@/components/leave/LeaveGuideDialog';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { FileText, ArrowRight, Images, Users, UserPlus } from 'lucide-react';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

const MAROON = '#7b1325';
const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

interface MonetizationRequest {
  id: number;
  employee_name: string;
  department?: string;
  leave_type?: string;
  start_date?: string;
  end_date?: string;
  days_count: number | string;
  monetization_days?: number | string | null;
  status: LeaveStatus;
}

const authHeader = () => ({ Authorization: `Bearer ${localStorage.getItem('levify_token')}` });

function useMonetizationQueue(role: 'hr' | 'ovcaa' | 'ovcaf') {
  const [list, setList] = useState<MonetizationRequest[]>([]);
  useEffect(() => {
    fetch(`${API_BASE_URL}/leave/monetization/${role}`, { headers: authHeader() })
      .then((r) => r.json())
      .then((data) => { if (data.success) setList(data.applications); })
      .catch((err) => console.error(`❌ Failed to fetch ${role} monetization requests:`, err));
  }, [role]);
  return list;
}

const getMonetizedDays = (r: MonetizationRequest): number => {
  const md = Number(r.monetization_days);
  return md > 0 ? md : Number(r.days_count) || 0;
};

function useLiveBalance(employeeId: string | undefined) {
  const [liveBalance, setLiveBalance] = useState<{ totalLeaveCredits: number } | null>(null);
  useEffect(() => {
    if (!employeeId) return;
    fetch(`${API_BASE_URL}/leave/balance/${employeeId}`, { headers: authHeader() })
      .then((r) => r.json())
      .then((data) => { if (data.success) setLiveBalance({ totalLeaveCredits: data.balance.totalLeaveCredits ?? 0 }); })
      .catch((err) => console.error('❌ Failed to fetch live balance:', err));
  }, [employeeId]);
  return liveBalance;
}

function useEligibility(employeeId: string | undefined) {
  const [data, setData] = useState<{ blocked_types: string[]; is_faculty: boolean } | null>(null);
  useEffect(() => {
    if (!employeeId) return;
    fetch(`${API_BASE_URL}/leave/eligibility/${employeeId}`, { headers: authHeader() })
      .then((r) => r.json())
      .then((d) => { if (d.success) setData(d.eligibility); })
      .catch((err) => console.error('❌ Failed to fetch eligibility:', err));
  }, [employeeId]);
  return data;
}

function EmployeeDashboard({ employeeId }: { employeeId: string }) {
  const { user } = useAuth();
  const { getEmployeeLeaveBalance, getEmployeeLeaveHistory, refreshBalance, refreshRequests, isLoading } = useLeave();
  const liveBalance = useLiveBalance(employeeId);
  const eligibility = useEligibility(employeeId);

  useEffect(() => {
    if (employeeId) {
      refreshBalance(employeeId);
      refreshRequests();
    }
  }, [employeeId, refreshBalance, refreshRequests]);

  if (!user) return <div>Loading...</div>;

  const balance = getEmployeeLeaveBalance(user.employeeId);
  const history = getEmployeeLeaveHistory(user.employeeId) || [];
  const recentRequests = history.slice(0, 3);
  const pendingCount = history.filter((r) => ['pending', 'hr_approved', 'ovcaa_approved'].includes(r.status)).length;
  const totalLeaveCredits = liveBalance?.totalLeaveCredits ?? user.total_leave_credits ?? 0;

  return (
    <>
      <PageHeader
        title={`Welcome, ${user.name?.split(' ')[0] || 'User'}!`}
        description="Manage your leave requests and track your balances"
      >
        <div className="flex flex-wrap gap-2">
          <LeaveGuideButton blockedTypes={eligibility?.blocked_types} />
          {eligibility?.is_faculty && (
            <Button variant="outline" asChild>
              <Link to="/my-special-orders">
                <Images className="mr-2 h-4 w-4" />
                My S.O. gallery
              </Link>
            </Button>
          )}
          <Button asChild>
            <Link to="/apply-leave">
              <FileText className="mr-2 h-4 w-4" />
              Apply for Leave
            </Link>
          </Button>
        </div>
      </PageHeader>

      <div className="grid gap-4 md:grid-cols-4">
        <StatCard title="Vacation Leave" value={balance?.vacationLeave?.toFixed(2) || '0.00'} description="days available" variant="primary" />
        <StatCard title="Sick Leave" value={balance?.sickLeave?.toFixed(2) || '0.00'} description="days available" variant="primary" />
        <StatCard title="Total Credits" value={Number(totalLeaveCredits).toFixed(2)} description="lifetime earned" variant="primary" />
        <StatCard title="Pending Requests" value={pendingCount} description="awaiting approval" variant="primary" />
      </div>

      <div className="mt-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-lg">Recent Leave Requests</CardTitle>
              <CardDescription>Your latest leave applications</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/leave-history">View all <ArrowRight className="ml-2 h-4 w-4" /></Link>
            </Button>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <p className="text-center text-muted-foreground py-8">Loading...</p>
            ) : recentRequests.length > 0 ? (
              <div className="space-y-4">
                {recentRequests.map((request) => (
                  <div key={request.id} className="flex items-center justify-between rounded-lg border p-4">
                    <div>
                      <p className="font-medium">{getLeaveTypeLabel(request.leaveType)}</p>
                      <p className="text-sm text-muted-foreground">{formatDate(request.startDate)} - {formatDate(request.endDate)}</p>
                    </div>
                    <StatusBadge status={request.status} />
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-center text-muted-foreground py-8">No leave requests yet. Open the Leave guide to see what you can file.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function CompactStat({ title, value, description }: { title: string; value: number | string; description: string }) {
  return (
    <Card className="border-l-4" style={{ borderLeftColor: MAROON }}>
      <CardContent className="p-3">
        <p className="text-xs text-muted-foreground">{title}</p>
        <div className="flex items-baseline gap-2">
          <span className="text-xl font-bold leading-tight" style={{ color: MAROON }}>{value}</span>
          <span className="text-xs text-muted-foreground">{description}</span>
        </div>
      </CardContent>
    </Card>
  );
}

function HRDashboard() {
  const { getPendingRequests, allRequests, refreshRequests, refreshAllRequests, isLoadingAll } = useLeave();
  const monetizationList = useMonetizationQueue('hr');
  const [employeeCount, setEmployeeCount] = useState<number | null>(null);

  useEffect(() => {
    refreshRequests();
    refreshAllRequests();
    fetch(`${API_BASE_URL}/employees/all`, { headers: authHeader() })
      .then((r) => r.json())
      .then((d) => { if (d.success) setEmployeeCount(d.count); })
      .catch(() => {});
  }, [refreshRequests, refreshAllRequests]);

  const pendingRequests = getPendingRequests('hr') || [];
  const totalPending = pendingRequests.length + monetizationList.length;

  const now = new Date();
  const approvedThisMonth = allRequests.filter((r) => {
    if (r.status !== 'approved') return false;
    const updated = r.updatedAt ? new Date(r.updatedAt) : new Date(r.createdAt);
    return updated.getFullYear() === now.getFullYear() && updated.getMonth() === now.getMonth();
  }).length;

  const monthlyData = useMemo(() => {
    const year = new Date().getFullYear();
    const counts: number[] = Array(12).fill(0);
    allRequests.forEach((r) => {
      const d = new Date(r.createdAt);
      if (d.getFullYear() === year) counts[d.getMonth()] += 1;
    });
    return MONTH_LABELS.map((month, i) => ({ month, requests: counts[i] }));
  }, [allRequests]);

  const recentRequests = useMemo(
    () => [...allRequests].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 5),
    [allRequests]
  );

  return (
    <>
      <PageHeader title="HR Dashboard" description="Human Resource Management Office — Leave Administration">
        <div className="flex flex-wrap gap-2">
          <LeaveGuideButton />
          <Button asChild><Link to="/pending-requests">View all pending</Link></Button>
        </div>
      </PageHeader>

      <div className="grid gap-3 md:grid-cols-3">
        <CompactStat title="Pending Requests" value={totalPending} description="awaiting HR review" />
        <CompactStat title="Total Employees" value={employeeCount ?? '—'} description="faculty and staff" />
        <CompactStat title="Approved This Month" value={approvedThisMonth} description="leave requests" />
      </div>

      <div className="mt-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-lg">Monthly Leave Requests</CardTitle>
            <CardDescription>Number of leave requests filed per month, {now.getFullYear()}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                  <XAxis dataKey="month" tickLine={false} axisLine={false} fontSize={12} />
                  <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} />
                  <Tooltip cursor={{ fill: 'rgba(123, 19, 37, 0.08)' }} formatter={(value: number) => [value, 'Requests']} />
                  <Bar dataKey="requests" fill={MAROON} radius={[4, 4, 0, 0]} maxBarSize={32} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="mt-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <CardTitle className="text-lg">Recent Leave Requests</CardTitle>
              <CardDescription>Latest leave activity from all employees</CardDescription>
            </div>
            <Button variant="outline" size="sm" asChild><Link to="/all-requests">View all</Link></Button>
          </CardHeader>
          <CardContent>
            {isLoadingAll ? (
              <p className="text-center text-muted-foreground py-8">Loading...</p>
            ) : recentRequests.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs text-muted-foreground">
                      <th className="py-2 pr-4 font-medium">Employee</th>
                      <th className="py-2 pr-4 font-medium">Department</th>
                      <th className="py-2 pr-4 font-medium">Leave Type</th>
                      <th className="py-2 pr-4 font-medium">Dates</th>
                      <th className="py-2 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentRequests.map((request) => (
                      <tr key={request.id} className="border-b last:border-0">
                        <td className="py-3 pr-4 font-medium">{request.employeeName}</td>
                        <td className="py-3 pr-4 text-muted-foreground">{request.department}</td>
                        <td className="py-3 pr-4">{getLeaveTypeLabel(request.leaveType)}</td>
                        <td className="py-3 pr-4 text-muted-foreground whitespace-nowrap">{formatDate(request.startDate)} - {formatDate(request.endDate)}</td>
                        <td className="py-3"><StatusBadge status={request.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-center py-8 text-muted-foreground">No leave requests yet</p>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function OVCAADashboard() {
  const { getPendingRequests, allRequests, refreshRequests, refreshAllRequests } = useLeave();
  const monetizationList = useMonetizationQueue('ovcaa');

  useEffect(() => {
    refreshRequests();
    refreshAllRequests();
  }, [refreshRequests, refreshAllRequests]);

  const regularPending = getPendingRequests('ovcaa') || [];
  const totalPending = regularPending.length + monetizationList.length;
  const studyPending = regularPending.filter((r) => String(r.leaveType).toLowerCase().includes('study')).length;
  const endorsedCount = allRequests.filter((r) => r.status === 'ovcaa_approved').length;

  return (
    <>
      <PageHeader title="OVCAA Dashboard" description="Office of the Vice Chancellor for Academic Affairs — faculty leave">
        <LeaveGuideButton />
      </PageHeader>

      <div className="grid gap-4 md:grid-cols-3">
        <StatCard title="For Academic Review" value={totalPending} description="faculty requests from HR" variant="primary" />
        <StatCard title="Study Leave" value={studyPending} description="needs Dean's recommendation check" variant="primary" />
        <StatCard title="Endorsed" value={endorsedCount} description="waiting at OVCAF" variant="primary" />
      </div>

      <div className="mt-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Pending Academic Review</CardTitle>
            <CardDescription>Faculty leave requests that HR has approved</CardDescription>
          </CardHeader>
          <CardContent>
            {totalPending > 0 ? (
              <div className="space-y-3">
                {regularPending.map((request) => (
                  <div key={`regular-${request.id}`} className="flex items-center justify-between rounded-lg border p-4">
                    <div>
                      <p className="font-medium">{request.employeeName}</p>
                      <p className="text-sm text-muted-foreground">{request.department}</p>
                    </div>
                    <div className="text-center">
                      <p className="font-medium">{getLeaveTypeLabel(request.leaveType)}</p>
                      <p className="text-sm text-muted-foreground">{formatDate(request.startDate)} - {formatDate(request.endDate)}</p>
                    </div>
                    <StatusBadge status={request.status} />
                  </div>
                ))}
                {monetizationList.map((request) => (
                  <div key={`monetization-${request.id}`} className="flex items-center justify-between rounded-lg border p-4">
                    <div>
                      <p className="font-medium">{request.employee_name}</p>
                      <p className="text-sm text-muted-foreground">{request.department}</p>
                    </div>
                    <div className="text-center">
                      <p className="font-medium">{request.leave_type}</p>
                      <p className="text-sm text-muted-foreground">{getMonetizedDays(request)} days with monetization</p>
                    </div>
                    <StatusBadge status={request.status} />
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-center text-muted-foreground py-8">No faculty requests waiting for academic review</p>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function OVCAFDashboard() {
  const { getPendingRequests, allRequests, refreshRequests, refreshAllRequests } = useLeave();
  const monetizationList = useMonetizationQueue('ovcaf');

  useEffect(() => {
    refreshRequests();
    refreshAllRequests();
  }, [refreshRequests, refreshAllRequests]);

  const pendingRequests = getPendingRequests('ovcaf') || [];
  const totalForFinalApproval = pendingRequests.length + monetizationList.length;

  const now = new Date();
  const approvedThisMonth = allRequests.filter((r) => {
    if (r.status !== 'approved') return false;
    const updated = r.updatedAt ? new Date(r.updatedAt) : new Date(r.createdAt);
    return updated.getFullYear() === now.getFullYear() && updated.getMonth() === now.getMonth();
  }).length;

  return (
    <>
      <PageHeader title="OVCAF Dashboard" description="Office of the Vice Chancellor for Administration and Finance">
        <LeaveGuideButton />
      </PageHeader>

      <div className="grid gap-4 md:grid-cols-3">
        <StatCard title="For Final Approval" value={totalForFinalApproval} description="staff (from HR) and faculty (from OVCAA)" variant="primary" />
        <StatCard title="Monetization Requests" value={monetizationList.length} description="pending review" variant="primary" />
        <StatCard title="Approved" value={approvedThisMonth} description="this month" variant="primary" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Pending Final Approval</CardTitle>
            <CardDescription>Requests waiting for your final decision</CardDescription>
          </CardHeader>
          <CardContent>
            {pendingRequests.length > 0 ? (
              <div className="space-y-3">
                {pendingRequests.map((request) => (
                  <div key={request.id} className="flex items-center justify-between rounded-lg border p-4">
                    <div>
                      <p className="font-medium">{request.employeeName}</p>
                      <p className="text-sm text-muted-foreground">{getLeaveTypeLabel(request.leaveType)} · {request.department}</p>
                    </div>
                    <StatusBadge status={request.status} />
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-center text-muted-foreground py-8">No pending requests for final approval</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Monetization Queue</CardTitle>
            <CardDescription>Leave credit monetization requests</CardDescription>
          </CardHeader>
          <CardContent>
            {monetizationList.length > 0 ? (
              <div className="space-y-3">
                {monetizationList.map((request) => (
                  <div key={request.id} className="flex items-center justify-between rounded-lg border p-4">
                    <div>
                      <p className="font-medium">{request.employee_name}</p>
                      <p className="text-sm text-muted-foreground">{getMonetizedDays(request)} days for monetization</p>
                    </div>
                    <StatusBadge status={request.status} />
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-center text-muted-foreground py-8">No monetization requests</p>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

function AdminDashboard() {
  const [summary, setSummary] = useState<Record<string, number> | null>(null);

  useEffect(() => {
    fetch(`${API_BASE_URL}/admin/summary`, { headers: authHeader() })
      .then((r) => r.json())
      .then((d) => { if (d.success) setSummary(d.summary); })
      .catch((err) => console.error('❌ Failed to fetch admin summary:', err));
  }, []);

  return (
    <>
      <PageHeader title="Admin Dashboard" description="Manage Levify accounts for employees, approvers and administrators">
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link to="/admin/accounts"><Users className="mr-2 h-4 w-4" />Manage accounts</Link>
          </Button>
          <Button asChild>
            <Link to="/admin/accounts?new=1"><UserPlus className="mr-2 h-4 w-4" />Add account</Link>
          </Button>
        </div>
      </PageHeader>

      <div className="grid gap-4 md:grid-cols-4">
        <StatCard title="Employees" value={summary?.employees ?? '—'} description="faculty and staff" variant="primary" />
        <StatCard title="Faculty" value={summary?.faculty ?? '—'} description="teaching" variant="primary" />
        <StatCard title="Staff" value={summary?.staff ?? '—'} description="non-teaching" variant="primary" />
        <StatCard title="Approvers" value={summary?.approvers ?? '—'} description="HR, OVCAA, OVCAF" variant="primary" />
      </div>

      {!!summary?.missing_sex && (
        <Card className="mt-6 border-l-4" style={{ borderLeftColor: MAROON }}>
          <CardContent className="p-4 text-sm">
            <p className="font-medium">{summary.missing_sex} employee account(s) have no sex on file.</p>
            <p className="text-muted-foreground">
              These employees can see both Maternity and Paternity Leave until it is set.{' '}
              <Link to="/admin/accounts" className="underline">Update their accounts</Link>.
            </p>
          </CardContent>
        </Card>
      )}
    </>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();

  if (!user) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-64"><p>Loading...</p></div>
      </DashboardLayout>
    );
  }

  const role = user.role as string;
  const isEmployee = role === 'staff' || role === 'faculty' || role === 'employee';

  return (
    <DashboardLayout>
      {isEmployee && <EmployeeDashboard employeeId={user.employeeId} />}
      {role === 'hr' && <HRDashboard />}
      {role === 'ovcaa' && <OVCAADashboard />}
      {role === 'ovcaf' && <OVCAFDashboard />}
      {role === 'admin' && <AdminDashboard />}
    </DashboardLayout>
  );
}