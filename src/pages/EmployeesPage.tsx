import React, { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import {
  Users, Search, Eye, Filter, Mail, Building2, Briefcase,
  CalendarCheck, CalendarX, BookOpen, MinusCircle, Award,
} from 'lucide-react';

interface Employee {
  id: number;
  employee_id: string;
  full_name: string;
  email: string;
  department: string;
  position: string;
  sex?: 'male' | 'female' | null;
  employee_type: 'teaching' | 'non-teaching';
  employment_type: string;
  vacation_leave_balance: number;
  sick_leave_balance: number;
  special_privilege_leave_balance?: number;
  forced_leave_balance?: number;
  total_leave_credits?: number;
  total_leave_availed?: number;
  salary_grade?: number;
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

export default function EmployeesPage() {
  const { user } = useAuth();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [deptFilter, setDeptFilter] = useState('all');
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);

  // OVCAA handles faculty leave, so it sees faculty only. HR and OVCAF see everyone.
  const isFacultyOnly = user?.role === 'ovcaa';

  useEffect(() => {
    fetchEmployees();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.role]);

  const fetchEmployees = async () => {
    try {
      setIsLoading(true);
      const token = localStorage.getItem('levify_token');
      const url = `${API_BASE_URL}/employees/all${isFacultyOnly ? '?type=teaching' : ''}`;
      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      });
      const data = await response.json();
      if (data.success) {
        const list: Employee[] = isFacultyOnly
          ? data.employees.filter((emp: Employee) => emp.employee_type === 'teaching')
          : data.employees;
        setEmployees(list);
      }
    } catch (error) {
      console.error('Error fetching employees:', error);
    } finally {
      setIsLoading(false);
    }
  };

  // Employee ID is confidential, so it is intentionally NOT searchable
  const filteredEmployees = employees.filter((emp) => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      emp.full_name.toLowerCase().includes(q) ||
      emp.email.toLowerCase().includes(q) ||
      (emp.department || '').toLowerCase().includes(q);
    const matchesType =
      typeFilter === 'all' ||
      (typeFilter === 'faculty' && emp.employee_type === 'teaching') ||
      (typeFilter === 'staff' && emp.employee_type === 'non-teaching');
    const matchesDept = deptFilter === 'all' || emp.department === deptFilter;
    return matchesSearch && matchesType && matchesDept;
  });

  const departments = [...new Set(employees.map((e) => e.department).filter(Boolean))].sort();

  const handleViewDetails = (emp: Employee) => {
    setSelectedEmployee(emp);
    setIsDetailsOpen(true);
  };

  const getEligibility = (emp: Employee) => {
    const vl = Number(emp.vacation_leave_balance) || 0;
    const sl = Number(emp.sick_leave_balance) || 0;
    return vl >= 0.5 || sl >= 0.5;
  };

  return (
    <DashboardLayout>
      <PageHeader
        title={isFacultyOnly ? 'Faculty Records' : 'Employee Records'}
        description={isFacultyOnly
          ? 'View faculty information and leave balances'
          : 'View and manage employee information and leave balances'}
      />

      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <CardTitle className="text-lg flex items-center gap-2">
                <Users className="h-5 w-5" />
                {isFacultyOnly ? 'Faculty Directory' : 'Employee Directory'}
              </CardTitle>
              <CardDescription>
                {isLoading
                  ? 'Loading...'
                  : `${filteredEmployees.length} of ${employees.length} ${isFacultyOnly ? 'faculty members' : 'employees'}`}
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search by name, email..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-9 w-[250px]"
                />
              </div>

              {!isFacultyOnly && (
                <Select value={typeFilter} onValueChange={setTypeFilter}>
                  <SelectTrigger className="w-[130px]">
                    <Filter className="mr-2 h-4 w-4" />
                    <SelectValue placeholder="Type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All types</SelectItem>
                    <SelectItem value="faculty">Faculty</SelectItem>
                    <SelectItem value="staff">Staff</SelectItem>
                  </SelectContent>
                </Select>
              )}

              <Select value={deptFilter} onValueChange={setDeptFilter}>
                <SelectTrigger className="w-[200px]">
                  <SelectValue placeholder="Department" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All departments</SelectItem>
                  {departments.map((dept) => (
                    <SelectItem key={dept} value={dept}>{dept}</SelectItem>
                  ))}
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
                  <TableHead>Department</TableHead>
                  <TableHead>Position</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>VL Balance</TableHead>
                  <TableHead>SL Balance</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">Loading...</TableCell>
                  </TableRow>
                ) : filteredEmployees.length > 0 ? (
                  filteredEmployees.map((emp) => (
                    <TableRow key={emp.id} className="table-row-hover">
                      <TableCell>
                        <p className="font-medium">{emp.full_name}</p>
                        <p className="text-xs text-muted-foreground">{emp.email}</p>
                      </TableCell>
                      <TableCell className="text-sm max-w-[200px] truncate">{emp.department}</TableCell>
                      <TableCell className="text-sm">{emp.position}</TableCell>
                      <TableCell>
                        <Badge variant={emp.employee_type === 'teaching' ? 'default' : 'secondary'}>
                          {emp.employee_type === 'teaching' ? 'Faculty' : 'Staff'}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-medium">{Number(emp.vacation_leave_balance || 0).toFixed(2)}</TableCell>
                      <TableCell className="font-medium">{Number(emp.sick_leave_balance || 0).toFixed(2)}</TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="sm" onClick={() => handleViewDetails(emp)}>
                          <Eye className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">No records match your search</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={isDetailsOpen} onOpenChange={setIsDetailsOpen}>
        <DialogContent className="sm:max-w-[520px]">
          {selectedEmployee && (
            <>
              <DialogHeader>
                <DialogTitle className="text-xl">{selectedEmployee.full_name}</DialogTitle>
                <DialogDescription className="sr-only">Employee details</DialogDescription>
              </DialogHeader>

              <div className="space-y-4 mt-2">
                <div className="flex items-center gap-3 text-sm"><Mail className="h-4 w-4 text-muted-foreground" /><span>{selectedEmployee.email}</span></div>
                <div className="flex items-center gap-3 text-sm"><Building2 className="h-4 w-4 text-muted-foreground" /><span>{selectedEmployee.department}</span></div>
                <div className="flex items-center gap-3 text-sm"><Briefcase className="h-4 w-4 text-muted-foreground" /><span>{selectedEmployee.position}</span></div>

                <div className="flex items-center gap-2 pt-1 flex-wrap">
                  <Badge variant={selectedEmployee.employee_type === 'teaching' ? 'default' : 'secondary'}>
                    {selectedEmployee.employee_type === 'teaching' ? 'Faculty' : 'Staff'}
                  </Badge>
                  <Badge variant="outline" className="capitalize">{selectedEmployee.employment_type}</Badge>
                  {selectedEmployee.sex && <Badge variant="outline" className="capitalize">{selectedEmployee.sex}</Badge>}
                  {selectedEmployee.salary_grade ? <Badge variant="outline">SG - {selectedEmployee.salary_grade}</Badge> : null}
                </div>

                <div className="border-t pt-4 grid grid-cols-2 gap-4">
                  <div className="rounded-lg border p-3">
                    <p className="text-xs text-muted-foreground">Vacation Leave</p>
                    <p className="text-lg font-semibold text-primary">{Number(selectedEmployee.vacation_leave_balance || 0).toFixed(2)} days</p>
                  </div>
                  <div className="rounded-lg border p-3">
                    <p className="text-xs text-muted-foreground">Sick Leave</p>
                    <p className="text-lg font-semibold text-primary">{Number(selectedEmployee.sick_leave_balance || 0).toFixed(2)} days</p>
                  </div>
                </div>

                <div className="border-t pt-4 space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground flex items-center gap-2"><BookOpen className="h-4 w-4" />Total leave credits (lifetime)</span>
                    <span className="font-medium">{Number(selectedEmployee.total_leave_credits || 0).toFixed(2)} days</span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground flex items-center gap-2"><MinusCircle className="h-4 w-4" />Total leave availed / monetized</span>
                    <span className="font-medium">{Number(selectedEmployee.total_leave_availed || 0).toFixed(2)} days</span>
                  </div>
                  {selectedEmployee.salary_grade ? (
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground flex items-center gap-2"><Award className="h-4 w-4" />Salary grade</span>
                      <span className="font-medium">SG - {selectedEmployee.salary_grade}</span>
                    </div>
                  ) : null}
                </div>

                <div className="border-t pt-4 flex items-center gap-2">
                  {getEligibility(selectedEmployee) ? (
                    <><CalendarCheck className="h-5 w-5 text-green-600" /><span className="text-sm font-medium text-green-700">Eligible to file for leave</span></>
                  ) : (
                    <><CalendarX className="h-5 w-5 text-red-600" /><span className="text-sm font-medium text-red-700">Insufficient leave balance</span></>
                  )}
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}