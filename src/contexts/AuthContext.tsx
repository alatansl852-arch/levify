// src/contexts/AuthContext.tsx
import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';

export type UserRole = 'staff' | 'faculty' | 'hr' | 'ovcaa' | 'ovcaf' | 'admin';

export interface User {
  id: number;
  email: string;
  name: string;
  role: UserRole;
  department?: string;
  position?: string;
  employeeId?: string;
  rank?: string;
  employmentType?: 'permanent' | 'contractual' | string;
  /** 'teaching' | 'non-teaching' straight from the users table */
  employeeType?: string;
  /** 'male' | 'female' — decides Maternity / Paternity Leave */
  sex?: 'male' | 'female' | null;
  salary_grade?: number;
  total_leave_credits?: number;
  total_leave_availed?: number;
}

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<boolean>;
  logout: () => void;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const API_BASE_URL = import.meta.env.VITE_API_URL
  ? `${import.meta.env.VITE_API_URL}/api`
  : 'http://localhost:5000/api';

const KNOWN_ROLES: UserRole[] = ['staff', 'faculty', 'hr', 'ovcaa', 'ovcaf', 'admin'];

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    const savedUser = localStorage.getItem('levify_user');
    const savedToken = localStorage.getItem('levify_token');

    if (savedUser && savedToken) {
      try {
        const parsedUser = JSON.parse(savedUser);
        setUser(parsedUser);
      } catch (error) {
        console.error('❌ Error loading saved user:', error);
        localStorage.removeItem('levify_user');
        localStorage.removeItem('levify_token');
      }
    }
  }, []);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const determineEmployeeRole = (backendUser: any): UserRole => {
    // hr, ovcaa, ovcaf and admin come straight from the users table
    if (backendUser.role && backendUser.role !== 'employee' && KNOWN_ROLES.includes(backendUser.role)) {
      return backendUser.role as UserRole;
    }

    if (backendUser.employee_type === 'teaching' || backendUser.employeeType === 'teaching') return 'faculty';
    if (backendUser.employee_type === 'non-teaching' || backendUser.employeeType === 'non-teaching') return 'staff';

    const dept = (backendUser.department || '').toLowerCase();
    const facultyKeywords = ['college of', 'cbaa', 'cfas', 'chs', 'cics', 'cnsm', 'col', 'cssh', 'coe', 'ced', 'agriculture'];
    if (facultyKeywords.some((keyword) => dept.includes(keyword))) return 'faculty';

    const position = (backendUser.position || '').toLowerCase();
    const teachingPositions = ['instructor', 'professor', 'prof', 'assoc. prof', 'asst. prof', 'lecturer', 'faculty'];
    if (teachingPositions.some((keyword) => position.includes(keyword))) return 'faculty';

    return 'staff';
  };

  const login = async (email: string, password: string): Promise<boolean> => {
    setIsLoading(true);

    try {
      const response = await fetch(`${API_BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json();

      if (data.success && data.user) {
        const userRole = determineEmployeeRole(data.user);

        const userData: User = {
          id: data.user.id,
          email: data.user.email,
          name: data.user.name || data.user.full_name,
          role: userRole,
          department: data.user.department,
          position: data.user.position,
          employeeId: data.user.employee_id || data.user.employeeId,
          rank: data.user.rank,
          employmentType: data.user.employment_type || data.user.employmentType,
          employeeType: data.user.employee_type || data.user.employeeType,
          sex: data.user.sex ?? null,
          salary_grade: data.user.salary_grade || 0,
          total_leave_credits: data.user.total_leave_credits || 0,
          total_leave_availed: data.user.total_leave_availed || 0,
        };

        console.log('✅ Login successful:', userData.name, '-', userData.role);

        setUser(userData);
        localStorage.setItem('levify_user', JSON.stringify(userData));
        localStorage.setItem('levify_token', data.token);

        setIsLoading(false);
        return true;
      }

      console.log('❌ Login failed:', data.message);
      setIsLoading(false);
      return false;
    } catch (error) {
      console.error('❌ Login error:', error);
      setIsLoading(false);
      return false;
    }
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem('levify_user');
    localStorage.removeItem('levify_token');
  };

  return (
    <AuthContext.Provider value={{ user, isAuthenticated: !!user, login, logout, isLoading }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}