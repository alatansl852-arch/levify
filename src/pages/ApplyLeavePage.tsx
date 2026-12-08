import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { useAuth } from '@/contexts/AuthContext';
import { useLeave, LeaveType } from '@/contexts/LeaveContext';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import {
  leaveTypeLabels,
  leaveTypeDescriptions,
  calculateWorkingDays,
  isWorkingDay,
  parseLocalDate,
} from '@/lib/leave-utils';
import { computeMonetizationValue, MONETIZATION_CF } from '@/lib/salary-utils';
import { leaveGuide, MONETIZATION_MONTHS } from '@/lib/leave-guide';
import { LeaveGuideButton } from '@/components/leave/LeaveGuideDialog';
import { FileText, Calendar as CalendarIcon, AlertCircle, X, Info, CheckCircle2, Lock } from 'lucide-react';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

const leaveCategories = {
  regular: ['vacation', 'sick', 'special_privilege', 'forced'] as LeaveType[],
  special: ['maternity', 'paternity', 'solo_parent', 'study', 'vawc', 'rehabilitation', 'special_emergency', 'adoption', 'calamity'] as LeaveType[],
  other: ['terminal', 'other'] as LeaveType[],
};

// Short "at a glance" duration/notice label shown beside each leave type in the dropdown.
const leaveTypeDurationLabels: Partial<Record<LeaveType, string>> = {
  vacation: '5 days notice',
  sick: 'upon return',
  special_privilege: '3 days',
  forced: '5 days',
  maternity: '105 days',
  paternity: '7 days',
  solo_parent: '7 days',
  study: '6 months',
  vawc: '10 days',
  rehabilitation: '6 months',
  special_emergency: '5 days',
  calamity: '5 days',
  adoption: '60 / 7 days',
  terminal: '—',
  other: '—',
};

// ---------------------------------------------------------------------------
// CSC Omnibus Rules on Leave — per-leave-type date constraints.
// ---------------------------------------------------------------------------
interface LeaveDateRule {
  minAdvanceDays?: number;
  maxDurationDays?: number;
  maxInWorkingDays?: boolean;
  allowRetroactive?: boolean;
  note: string;
}

const defaultRule: LeaveDateRule = { allowRetroactive: false, note: '' };

const leaveDateRules: Partial<Record<LeaveType, LeaveDateRule>> = {
  vacation: { minAdvanceDays: 5, allowRetroactive: false, note: 'File at least 5 days before your start date, whenever possible.' },
  sick: { allowRetroactive: true, note: 'File immediately upon your return, or in advance. A medical certificate is required if filed in advance, or if the leave exceeds 5 days.' },
  special_privilege: { minAdvanceDays: 7, maxDurationDays: 3, maxInWorkingDays: true, allowRetroactive: false, note: 'File at least 1 week before availment. Maximum of 3 working days.' },
  forced: { maxDurationDays: 5, maxInWorkingDays: true, allowRetroactive: false, note: 'Mandatory 5-day annual vacation leave, scheduled within the year.' },
  maternity: { maxDurationDays: 105, allowRetroactive: false, note: 'Up to 105 days. Attach your clearance and medical certificate.' },
  paternity: { maxDurationDays: 7, maxInWorkingDays: true, allowRetroactive: false, note: 'Up to 7 working days. Requires proof of child’s delivery and marriage contract.' },
  solo_parent: { minAdvanceDays: 5, maxDurationDays: 7, maxInWorkingDays: true, allowRetroactive: false, note: 'File at least 5 days in advance, with updated Solo Parent ID. Up to 7 working days.' },
  study: { maxDurationDays: 180, allowRetroactive: false, note: 'Up to 6 months. Attach the Dean’s recommendation and your letter of intent.' },
  vawc: { maxDurationDays: 10, maxInWorkingDays: true, allowRetroactive: true, note: 'Up to 10 working days. May be filed in advance or immediately upon your return.' },
  rehabilitation: { maxDurationDays: 180, allowRetroactive: false, note: 'Up to 6 months. File within 1 week of the accident, unless a longer period is warranted.' },
  special_emergency: { maxDurationDays: 5, maxInWorkingDays: true, allowRetroactive: false, note: 'Up to 5 working days (straight or staggered) within 30 days of the calamity.' },
  calamity: { maxDurationDays: 5, maxInWorkingDays: true, allowRetroactive: false, note: 'Up to 5 working days (straight or staggered) within 30 days of the calamity.' },
  adoption: { allowRetroactive: false, note: 'Requires an authenticated Pre-Adoptive Placement Authority (DSWD).' },
  terminal: { allowRetroactive: false, note: 'Requires proof of resignation, retirement, or separation from service.' },
  other: { allowRetroactive: true, note: '' },
};

interface Eligibility {
  sex: 'male' | 'female' | null;
  employee_type: string | null;
  employment_type: string | null;
  is_faculty: boolean;
  monthly_salary: number | null;
  blocked_types: string[];
  approval_chain: string[];
  monetization: { open: boolean; months: number[]; message: string | null };
}

/** Local-time yyyy-mm-dd (no UTC shift). */
function toDateString(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDaysToDateString(dateStr: string, days: number): string {
  const [year, month, day] = dateStr.split('-').map(Number);
  const d = new Date(year, month - 1, day);
  d.setDate(d.getDate() + days);
  return toDateString(d);
}

function nthWorkingDayFrom(startStr: string, n: number, isFaculty: boolean): string {
  const d = parseLocalDate(startStr);
  let count = isWorkingDay(d, isFaculty) ? 1 : 0;
  while (count < n) {
    d.setDate(d.getDate() + 1);
    if (isWorkingDay(d, isFaculty)) count++;
  }
  return toDateString(d);
}

function formatPeso(amount: number): string {
  return `₱${amount.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const ROLE_LABELS: Record<string, string> = { hr: 'HR', ovcaa: 'OVCAA', ovcaf: 'OVCAF' };
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

interface DatePickerFieldProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  isDateDisabled: (date: Date) => boolean;
  defaultMonth?: Date;
}

function DatePickerField({ id, value, onChange, isDateDisabled, defaultMonth }: DatePickerFieldProps) {
  const [open, setOpen] = useState(false);
  const selected = value ? parseLocalDate(value) : undefined;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          className={cn('w-full justify-start text-left font-normal', !value && 'text-muted-foreground')}
        >
          <CalendarIcon className="mr-2 h-4 w-4" />
          {selected ? format(selected, 'MMM d, yyyy') : 'Pick a date'}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={selected}
          defaultMonth={selected ?? defaultMonth}
          onSelect={(date) => {
            if (date) {
              onChange(toDateString(date));
              setOpen(false);
            }
          }}
          disabled={isDateDisabled}
          initialFocus
          className="p-3 pointer-events-auto"
        />
      </PopoverContent>
    </Popover>
  );
}

export default function ApplyLeavePage() {
  const { user } = useAuth();
  const { getEmployeeLeaveBalance } = useLeave();
  const navigate = useNavigate();

  const [eligibility, setEligibility] = useState<Eligibility | null>(null);

  // Faculty have Saturday classes, so Saturday counts as a working day for them.
  // Uses employee_type from the DB (users.role is just "employee" for everyone).
  const isFaculty = eligibility?.is_faculty ?? user?.role === 'faculty';
  const blockedTypes = eligibility?.blocked_types ?? [];

  const [leaveType, setLeaveType] = useState<LeaveType | ''>('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState('');
  const [location, setLocation] = useState<'within_ph' | 'abroad'>('within_ph');
  const [hospitalDetails, setHospitalDetails] = useState('');
  const [patientType, setPatientType] = useState<'' | 'In Hospital' | 'Out Patient'>('');
  const [abroadDetails, setAbroadDetails] = useState('');
  const [monetizationRequested, setMonetizationRequested] = useState(false);
  const [monetizationVlDays, setMonetizationVlDays] = useState('');
  const [monetizationSlDays, setMonetizationSlDays] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const [otherLeaveType, setOtherLeaveType] = useState('');

  const balance = user ? getEmployeeLeaveBalance(user.employeeId) : undefined;
  const numberOfDays = startDate && endDate ? calculateWorkingDays(startDate, endDate, isFaculty) : 0;
  const isWeekendOnlyRange = !!startDate && !!endDate && numberOfDays === 0;

  const calendarDays = startDate && endDate
    ? Math.round((new Date(`${endDate}T00:00:00`).getTime() - new Date(`${startDate}T00:00:00`).getTime()) / 86400000) + 1
    : 0;

  const dateRule = leaveType ? (leaveDateRules[leaveType] ?? defaultRule) : defaultRule;
  const guide = leaveType ? leaveGuide[leaveType] : undefined;
  const requiredUploads = guide?.requiredUploads ?? [];
  const countedDays = dateRule.maxInWorkingDays ? numberOfDays : calendarDays;

  const todayStr = toDateString(new Date());
  const minStartDate = dateRule.allowRetroactive
    ? undefined
    : dateRule.minAdvanceDays
      ? addDaysToDateString(todayStr, dateRule.minAdvanceDays)
      : todayStr;

  const minEndDate = startDate || minStartDate;
  const getMaxEndDate = (start: string): string | undefined => {
    if (!dateRule.maxDurationDays || !start) return undefined;
    return dateRule.maxInWorkingDays
      ? nthWorkingDayFrom(start, dateRule.maxDurationDays, isFaculty)
      : addDaysToDateString(start, dateRule.maxDurationDays - 1);
  };
  const maxEndDate = getMaxEndDate(startDate);

  const isStartDateDisabled = (date: Date): boolean => {
    if (!isWorkingDay(date, isFaculty)) return true;
    const s = toDateString(date);
    return !!(minStartDate && s < minStartDate);
  };

  const isEndDateDisabled = (date: Date): boolean => {
    if (!isWorkingDay(date, isFaculty)) return true;
    const s = toDateString(date);
    if (minEndDate && s < minEndDate) return true;
    if (maxEndDate && s > maxEndDate) return true;
    return false;
  };

  const handleStartDateChange = (value: string) => {
    setStartDate(value);
    if (endDate) {
      const newMaxEnd = getMaxEndDate(value);
      if (endDate < value || (newMaxEnd && endDate > newMaxEnd)) setEndDate('');
    }
  };

  useEffect(() => {
    setStartDate('');
    setEndDate('');
    setLocation('within_ph');
    setAbroadDetails('');
    setPatientType('');
    setHospitalDetails('');
  }, [leaveType]);

  // Who may file what (sex, temporary status, monetization window) + monthly salary.
  useEffect(() => {
    if (!user?.employeeId) return;
    const token = localStorage.getItem('levify_token');
    fetch(`${API_BASE_URL}/leave/eligibility/${user.employeeId}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => res.json())
      .then((data) => { if (data.success) setEligibility(data.eligibility); })
      .catch((err) => console.error('Failed to load eligibility:', err));
  }, [user?.employeeId]);

  // Drop a selection that is no longer allowed once eligibility loads.
  useEffect(() => {
    if (leaveType && blockedTypes.includes(leaveType)) setLeaveType('');
  }, [blockedTypes, leaveType]);

  const monetizationOpen = eligibility ? eligibility.monetization.open : MONETIZATION_MONTHS.includes(new Date().getMonth() + 1);
  const monetizationMonthsText = (eligibility?.monetization.months ?? MONETIZATION_MONTHS).map((m) => MONTH_NAMES[m - 1]).join(' and ');

  useEffect(() => {
    if (!monetizationOpen && monetizationRequested) {
      setMonetizationRequested(false);
      setMonetizationVlDays('');
      setMonetizationSlDays('');
    }
  }, [monetizationOpen, monetizationRequested]);

  const monthlySalary = eligibility?.monthly_salary ?? null;
  const hasSalaryData = !!monthlySalary && monthlySalary > 0;
  const vlDays = parseFloat(monetizationVlDays) || 0;
  const slDays = parseFloat(monetizationSlDays) || 0;
  const totalMonetizationDays = monetizationRequested ? vlDays + slDays : 0;
  const calculateMonetizationAmount = () => {
    if (!monetizationRequested || totalMonetizationDays <= 0) return 0;
    return computeMonetizationValue(monthlySalary, totalMonetizationDays);
  };

  const approvalFlowText = (eligibility?.approval_chain ?? (isFaculty ? ['hr', 'ovcaa', 'ovcaf'] : ['hr', 'ovcaf']))
    .map((r) => ROLE_LABELS[r] ?? r.toUpperCase())
    .join(' → ');

  const visibleTypes = (types: LeaveType[]) => types.filter((t) => !blockedTypes.includes(t));

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (uploadedFiles.length + files.length > 5) {
      toast.error('Maximum 5 files allowed');
      return;
    }
    const validFiles: File[] = [];
    for (const file of files) {
      if (file.size > 5 * 1024 * 1024) {
        toast.error(`File "${file.name}" is too large. Max size is 5MB`);
        continue;
      }
      validFiles.push(file);
    }
    if (validFiles.length > 0) {
      setUploadedFiles((prev) => [...prev, ...validFiles]);
      toast.success(`${validFiles.length} file(s) added`);
    }
    e.target.value = '';
  };

  const removeFile = (index: number) => {
    setUploadedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    if (!leaveType) return void toast.error('Please select a leave type');
    if (blockedTypes.includes(leaveType)) return void toast.error(`${leaveTypeLabels[leaveType]} is not available for your account`);
    if (!startDate || !endDate) return void toast.error('Please select start and end dates');
    if (new Date(endDate) < new Date(startDate)) return void toast.error('End date cannot be before start date');

    if (!isWorkingDay(parseLocalDate(startDate), isFaculty) || !isWorkingDay(parseLocalDate(endDate), isFaculty)) {
      toast.error('Invalid date selected', {
        description: isFaculty
          ? 'Sundays are non-working days. Please choose a different date.'
          : 'Saturdays and Sundays are non-working days. Please choose a different date.',
      });
      return;
    }

    if (numberOfDays === 0) {
      toast.error('Selected dates contain no working days', { description: 'Choose a range with at least one working day.' });
      return;
    }

    if (!dateRule.allowRetroactive && minStartDate && startDate < minStartDate) {
      toast.error('Advance notice required', {
        description: dateRule.minAdvanceDays
          ? `${leaveTypeLabels[leaveType]} must be filed at least ${dateRule.minAdvanceDays} day(s) before the start date.`
          : `${leaveTypeLabels[leaveType]} cannot be backdated.`,
      });
      return;
    }

    if (dateRule.maxDurationDays && countedDays > dateRule.maxDurationDays) {
      toast.error('Duration exceeds the allowed limit', {
        description: `${leaveTypeLabels[leaveType]} is limited to ${dateRule.maxDurationDays} ${dateRule.maxInWorkingDays ? 'working ' : ''}day(s). You selected ${countedDays}.`,
      });
      return;
    }

    if (requiredUploads.length > 0 && uploadedFiles.length < requiredUploads.length) {
      toast.error('Missing required documents', {
        description: `Attach ${requiredUploads.join(' and ')} (${requiredUploads.length} files).`,
      });
      return;
    }

    if (monetizationRequested) {
      if (!monetizationOpen) return void toast.error(`Monetization is only available in ${monetizationMonthsText}.`);
      if (vlDays < 0 || slDays < 0 || vlDays + slDays <= 0) return void toast.error('Enter the number of VL or SL days to monetize');
      const maxVl = balance?.vacationLeave ?? 0;
      const maxSl = balance?.sickLeave ?? 0;
      if (vlDays > maxVl) return void toast.error('Not enough vacation leave credits', { description: `You can monetize at most ${maxVl.toFixed(2)} VL day(s).` });
      if (slDays > maxSl) return void toast.error('Not enough sick leave credits', { description: `You can monetize at most ${maxSl.toFixed(2)} SL day(s).` });
    }

    if (leaveType === 'other' && !otherLeaveType.trim()) return void toast.error('Please specify the leave type');

    const hasLocation = leaveType === 'vacation' || leaveType === 'special_privilege';
    if (hasLocation && location === 'abroad' && !abroadDetails.trim()) return void toast.error('Please specify where abroad you will go');

    let leaveDetails = '';
    if (hasLocation && location === 'abroad') leaveDetails = abroadDetails.trim();
    else if (leaveType === 'sick') leaveDetails = [patientType, hospitalDetails.trim()].filter(Boolean).join(': ');

    setIsSubmitting(true);
    try {
      const token = localStorage.getItem('levify_token');
      const formData = new FormData();
      formData.append('employee_id', user.employeeId);
      formData.append('leave_type', leaveType === 'other' ? otherLeaveType : leaveTypeLabels[leaveType]);
      formData.append('leave_type_key', leaveType);
      formData.append('leave_location', location);
      formData.append('start_date', startDate);
      formData.append('end_date', endDate);
      formData.append('days_count', numberOfDays.toString());
      formData.append('reason', reason);
      formData.append('monetize_credits', monetizationRequested ? '1' : '0');
      formData.append('monetization_vl_days', monetizationRequested ? String(vlDays) : '0');
      formData.append('monetization_sl_days', monetizationRequested ? String(slDays) : '0');
      formData.append('commutation_requested', '0');
      formData.append('leave_details', leaveDetails);
      uploadedFiles.forEach((file) => formData.append('attachments', file));

      const response = await fetch(`${API_BASE_URL}/leave/apply`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const data = await response.json();

      if (data.success) {
        toast.success('Leave application submitted', {
          description: `Application ${data.application_number} has been forwarded to HR.`,
        });
        navigate('/leave-history');
      } else {
        toast.error('Failed to submit application', { description: data.message });
      }
    } catch (error) {
      console.error('Submission error:', error);
      toast.error('Failed to submit leave application', { description: 'Check your connection and try again.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderGroup = (label: string, types: LeaveType[], first = false) => {
    const items = visibleTypes(types);
    if (items.length === 0) return null;
    return (
      <SelectGroup>
        <SelectLabel className={first ? '' : 'mt-1'}>{label}</SelectLabel>
        {items.map((type) => (
          <SelectItem key={type} value={type}>
            <div className="flex items-center justify-between gap-4 w-full">
              <span>{leaveTypeLabels[type]}</span>
              <span className="text-xs text-muted-foreground shrink-0">{leaveTypeDurationLabels[type]}</span>
            </div>
          </SelectItem>
        ))}
      </SelectGroup>
    );
  };

  return (
    <DashboardLayout>
      <PageHeader title="Apply for Leave" description="Submit your leave application following CSC guidelines">
        <LeaveGuideButton blockedTypes={blockedTypes} />
      </PageHeader>

      <form onSubmit={handleSubmit}>
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-6">
            {/* Leave Type */}
            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <FileText className="h-5 w-5" />
                  Type of Leave
                </CardTitle>
                <CardDescription>Select the type of leave as prescribed by CSC Omnibus Rules</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label>Leave type</Label>
                  <Select value={leaveType} onValueChange={(v) => setLeaveType(v as LeaveType)}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select a leave type" />
                    </SelectTrigger>
                    <SelectContent className="min-w-[22rem]">
                      {renderGroup('Regular Leave', leaveCategories.regular, true)}
                      {renderGroup('Special Leave', leaveCategories.special)}
                      {renderGroup('Other', leaveCategories.other)}
                    </SelectContent>
                  </Select>
                  {!leaveType && (
                    <p className="text-xs text-muted-foreground">
                      Not sure which leave to file? Open the Leave guide for the number of days and requirements of each type.
                    </p>
                  )}
                </div>

                {/* About this leave — explains the selected type */}
                {leaveType && guide && (
                  <div className="rounded-lg border-l-4 border-primary bg-primary/5 p-4 space-y-3">
                    <div className="flex items-start gap-2">
                      <Info className="h-4 w-4 mt-0.5 text-primary shrink-0" />
                      <div>
                        <p className="text-sm font-semibold">{leaveTypeLabels[leaveType]}</p>
                        <p className="text-xs text-muted-foreground">{leaveTypeDescriptions[leaveType]}</p>
                      </div>
                    </div>
                    <p className="text-sm">{guide.summary}</p>
                    <div className="grid gap-2 sm:grid-cols-2 text-sm">
                      <div>
                        <p className="text-xs text-muted-foreground">Number of days</p>
                        <p className="font-medium">{guide.days}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground">When to file</p>
                        <p className="font-medium">{guide.filing}</p>
                      </div>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground mb-1">Requirements</p>
                      <ul className="space-y-1">
                        {guide.requirements.map((r) => (
                          <li key={r} className="flex items-start gap-2 text-sm">
                            <CheckCircle2 className="h-4 w-4 mt-0.5 text-primary shrink-0" />
                            <span>{r}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    {guide.checkedBy && <p className="text-xs text-muted-foreground">{guide.checkedBy}.</p>}
                  </div>
                )}

                {leaveType === 'other' && (
                  <div className="space-y-3 rounded-lg border p-4">
                    <Label htmlFor="other_leave_type">Please specify leave type *</Label>
                    <Input
                      id="other_leave_type"
                      placeholder="Enter the specific type of leave"
                      value={otherLeaveType}
                      onChange={(e) => setOtherLeaveType(e.target.value)}
                      required
                    />
                  </div>
                )}

                {(leaveType === 'vacation' || leaveType === 'special_privilege') && (
                  <div className="space-y-3 rounded-lg border p-4">
                    <Label>Details of leave</Label>
                    <RadioGroup value={location} onValueChange={(v) => setLocation(v as 'within_ph' | 'abroad')}>
                      <div className="flex items-center space-x-2">
                        <RadioGroupItem value="within_ph" id="within_ph" />
                        <Label htmlFor="within_ph" className="font-normal">Within the Philippines</Label>
                      </div>
                      <div className="flex items-center space-x-2">
                        <RadioGroupItem value="abroad" id="abroad" />
                        <Label htmlFor="abroad" className="font-normal">Abroad (Specify)</Label>
                      </div>
                    </RadioGroup>
                    {location === 'abroad' && (
                      <Input placeholder="Specify country / place" value={abroadDetails} onChange={(e) => setAbroadDetails(e.target.value)} required />
                    )}
                  </div>
                )}

                {leaveType === 'sick' && (
                  <div className="space-y-3 rounded-lg border p-4">
                    <Label>Details of leave</Label>
                    <div className="space-y-2">
                      <div className="flex items-center space-x-2">
                        <Checkbox id="in_hospital" checked={patientType === 'In Hospital'} onCheckedChange={(c) => setPatientType(c ? 'In Hospital' : '')} />
                        <Label htmlFor="in_hospital" className="font-normal">In Hospital (Specify Illness)</Label>
                      </div>
                      <div className="flex items-center space-x-2">
                        <Checkbox id="out_patient" checked={patientType === 'Out Patient'} onCheckedChange={(c) => setPatientType(c ? 'Out Patient' : '')} />
                        <Label htmlFor="out_patient" className="font-normal">Out Patient (Specify Illness)</Label>
                      </div>
                    </div>
                    <Input placeholder="Specify hospital/clinic and illness" value={hospitalDetails} onChange={(e) => setHospitalDetails(e.target.value)} />
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Dates */}
            {leaveType && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <CalendarIcon className="h-5 w-5" />
                    Inclusive Dates
                  </CardTitle>
                  <CardDescription>Select the start and end dates of your leave</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="start_date">Start date</Label>
                      <DatePickerField
                        id="start_date"
                        value={startDate}
                        onChange={handleStartDateChange}
                        isDateDisabled={isStartDateDisabled}
                        defaultMonth={minStartDate ? parseLocalDate(minStartDate) : undefined}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="end_date">End date</Label>
                      <DatePickerField
                        id="end_date"
                        value={endDate}
                        onChange={setEndDate}
                        isDateDisabled={isEndDateDisabled}
                        defaultMonth={startDate ? parseLocalDate(startDate) : minStartDate ? parseLocalDate(minStartDate) : undefined}
                      />
                    </div>
                  </div>

                  {dateRule.note && (
                    <p className="mt-3 text-xs text-muted-foreground flex items-start gap-1.5">
                      <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                      {dateRule.note}
                    </p>
                  )}
                  <p className="mt-2 text-xs text-muted-foreground">
                    {isFaculty
                      ? 'Sundays are non-working days and cannot be selected.'
                      : 'Saturdays and Sundays are non-working days and cannot be selected.'}
                  </p>

                  {startDate && endDate && (
                    <p className="mt-3 text-sm font-medium">
                      Number of working days: <span className="text-primary">{numberOfDays}</span>
                      {isWeekendOnlyRange && (
                        <span className="ml-2 text-xs font-normal text-destructive">(no working days in this range)</span>
                      )}
                      {dateRule.maxDurationDays && (
                        <span className="ml-2 text-xs font-normal text-muted-foreground">
                          ({countedDays}/{dateRule.maxDurationDays} {dateRule.maxInWorkingDays ? 'working' : 'calendar'} days used)
                        </span>
                      )}
                    </p>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Reason */}
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Reason for Leave</CardTitle>
              </CardHeader>
              <CardContent>
                <Textarea
                  placeholder="Provide a detailed reason for your leave application..."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="min-h-[100px]"
                  required
                />
              </CardContent>
            </Card>

            {/* Monetization */}
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Monetization of Leave Credits</CardTitle>
                <CardDescription>
                  Convert unused vacation and sick leave credits to cash. Available only in {monetizationMonthsText}.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {!monetizationOpen ? (
                  <div className="flex items-start gap-2 rounded-lg bg-muted p-3 text-sm">
                    <Lock className="h-4 w-4 mt-0.5 shrink-0 text-muted-foreground" />
                    <p className="text-muted-foreground">
                      Monetization is closed right now. You can request it in {monetizationMonthsText} (start and end of the year).
                    </p>
                  </div>
                ) : (
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="monetization_checkbox"
                      checked={monetizationRequested}
                      onCheckedChange={(checked) => {
                        setMonetizationRequested(checked as boolean);
                        if (!checked) {
                          setMonetizationVlDays('');
                          setMonetizationSlDays('');
                        }
                      }}
                    />
                    <Label htmlFor="monetization_checkbox" className="font-normal">I want to monetize my leave credits</Label>
                  </div>
                )}

                {monetizationOpen && monetizationRequested && (
                  <div className="space-y-3 rounded-lg border p-4 bg-secondary/10 mt-3">
                    <p className="text-sm text-muted-foreground">
                      Monetization of leave credits is subject to availability of funds and approval by the agency head.
                    </p>
                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="space-y-2">
                        <Label htmlFor="monetization_vl_days">Vacation Leave (VL) days</Label>
                        <Input
                          id="monetization_vl_days" type="number" min="0" step="0.5"
                          max={balance?.vacationLeave || 0} placeholder="0"
                          value={monetizationVlDays} onChange={(e) => setMonetizationVlDays(e.target.value)}
                        />
                        <p className="text-xs text-muted-foreground">Maximum: {balance?.vacationLeave?.toFixed(2) || '0.00'} VL days</p>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="monetization_sl_days">Sick Leave (SL) days</Label>
                        <Input
                          id="monetization_sl_days" type="number" min="0" step="0.5"
                          max={balance?.sickLeave || 0} placeholder="0"
                          value={monetizationSlDays} onChange={(e) => setMonetizationSlDays(e.target.value)}
                        />
                        <p className="text-xs text-muted-foreground">Maximum: {balance?.sickLeave?.toFixed(2) || '0.00'} SL days</p>
                      </div>
                    </div>

                    {totalMonetizationDays > 0 && (
                      <div className="mt-3 p-4 bg-primary/10 rounded-lg space-y-2">
                        <div className="flex justify-between items-center">
                          <span className="text-sm text-muted-foreground">Salary / month:</span>
                          <span className="text-sm font-medium">{hasSalaryData ? formatPeso(monthlySalary as number) : '—'}</span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-sm text-muted-foreground">Days to monetize (VL {vlDays} + SL {slDays}):</span>
                          <span className="text-sm font-medium">{totalMonetizationDays}</span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-sm text-muted-foreground">Constant factor (CF):</span>
                          <span className="text-sm font-medium">{MONETIZATION_CF}</span>
                        </div>
                        <div className="border-t pt-2 flex justify-between items-center">
                          <span className="text-sm font-semibold">Estimated amount:</span>
                          <span className="text-lg font-bold text-primary">{formatPeso(calculateMonetizationAmount())}</span>
                        </div>
                        <p className="text-xs text-muted-foreground">*Subject to final computation and fund availability</p>
                        {!hasSalaryData && (
                          <p className="text-xs text-destructive">Your monthly salary is not on file yet, so no estimate can be shown. HR will compute the final amount.</p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Attachments */}
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Attachments</CardTitle>
                <CardDescription>
                  {requiredUploads.length > 0
                    ? `Required for ${leaveType ? leaveTypeLabels[leaveType] : 'this leave'} — max 5 files`
                    : 'Upload supporting documents (optional) — max 5 files'}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {requiredUploads.length > 0 && (
                  <div className="rounded-lg border p-3 space-y-1">
                    <p className="text-sm font-medium">Attach these documents:</p>
                    {requiredUploads.map((doc, i) => {
                      const done = uploadedFiles.length > i;
                      return (
                        <p key={doc} className={cn('flex items-center gap-2 text-sm', done ? 'text-green-700' : 'text-muted-foreground')}>
                          <CheckCircle2 className={cn('h-4 w-4', done ? 'text-green-600' : 'text-muted-foreground/50')} />
                          {doc}
                        </p>
                      );
                    })}
                    {guide?.checkedBy && <p className="text-xs text-muted-foreground pt-1">{guide.checkedBy}.</p>}
                  </div>
                )}

                {uploadedFiles.length < 5 && (
                  <div className="border-2 border-dashed rounded-lg p-6 text-center hover:border-primary transition-colors cursor-pointer">
                    <Input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png,.doc,.docx,.heic,.webp"
                      className="hidden"
                      id="file-upload"
                      multiple
                      onChange={handleFileUpload}
                    />
                    <label htmlFor="file-upload" className="cursor-pointer">
                      <div className="flex flex-col items-center gap-2">
                        <FileText className="h-8 w-8 text-muted-foreground" />
                        <div>
                          <p className="font-medium">Click to upload files</p>
                          <p className="text-xs text-muted-foreground">PDF, JPG, PNG, DOC (max 5MB each) — {uploadedFiles.length}/5 files</p>
                        </div>
                      </div>
                    </label>
                  </div>
                )}

                {uploadedFiles.length > 0 && (
                  <div className="space-y-2">
                    {uploadedFiles.map((file, index) => (
                      <div key={index} className="flex items-center gap-2 p-3 bg-muted rounded-lg">
                        <FileText className="h-4 w-4 shrink-0" />
                        <span className="text-sm flex-1 truncate">
                          {requiredUploads[index] && <span className="text-muted-foreground">{requiredUploads[index]}: </span>}
                          {file.name}
                        </span>
                        <span className="text-xs text-muted-foreground shrink-0">{(file.size / 1024 / 1024).toFixed(2)} MB</span>
                        <Button type="button" variant="ghost" size="sm" onClick={() => removeFile(index)}>
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Summary */}
          <div className="space-y-6">
            <Card className="sticky top-24">
              <CardHeader>
                <CardTitle className="text-lg">Application Summary</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Leave type:</span>
                    <span className="font-medium text-right">
                      {leaveType ? (leaveType === 'other' && otherLeaveType ? otherLeaveType : leaveTypeLabels[leaveType]) : '—'}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Duration:</span>
                    <span className="font-medium">{numberOfDays} day(s)</span>
                  </div>
                  {startDate && (
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">From:</span>
                      <span className="font-medium">{startDate}</span>
                    </div>
                  )}
                  {endDate && (
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">To:</span>
                      <span className="font-medium">{endDate}</span>
                    </div>
                  )}
                  {monetizationRequested && totalMonetizationDays > 0 && (
                    <>
                      <div className="flex justify-between text-sm border-t pt-2">
                        <span className="text-muted-foreground">Monetization:</span>
                        <span className="font-medium">{totalMonetizationDays} day(s)</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Est. amount:</span>
                        <span className="font-medium text-primary">{formatPeso(calculateMonetizationAmount())}</span>
                      </div>
                    </>
                  )}
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Attachments:</span>
                    <span className="font-medium">
                      {uploadedFiles.length}{requiredUploads.length > 0 ? ` / ${requiredUploads.length} required` : ''} file(s)
                    </span>
                  </div>
                </div>

                <div className="border-t pt-4">
                  <p className="text-sm font-medium mb-2">Your leave balance</p>
                  <div className="space-y-1 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Vacation Leave:</span>
                      <span>{balance?.vacationLeave?.toFixed(2) || '0.00'} days</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Sick Leave:</span>
                      <span>{balance?.sickLeave?.toFixed(2) || '0.00'} days</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-2 rounded-lg bg-muted p-3 text-sm">
                  <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                  <p className="text-muted-foreground">Your application will be reviewed by {approvalFlowText}.</p>
                </div>

                <Button type="submit" className="w-full" disabled={isSubmitting}>
                  {isSubmitting ? 'Submitting...' : 'Submit application'}
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      </form>
    </DashboardLayout>
  );
}