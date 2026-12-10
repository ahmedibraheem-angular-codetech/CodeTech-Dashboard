import type { FileObject } from '../../../core/http/api.model';

export type UserApiStatus = 'active' | 'inactive' | 'blocked';

export interface UserRoleDto {
  id: number;
  name: string;
  is_protected: boolean;
}

export interface UserDto {
  id: number;
  code: string;
  name: string;
  name_en?: string | null;
  email: string;
  phone: string | null;
  status: string;
  role: UserRoleDto | null;
  avatar: FileObject | null;
  blocked_reason: string | null;
  blocked_at: string | null;
  last_login_at: string | null;
  last_activity_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface UserStatMetricDto {
  value: number;
  previous: number | null;
  change_pct: number | null;
}

export interface UserStatsDto {
  total: UserStatMetricDto;
  active: UserStatMetricDto;
  inactive: UserStatMetricDto;
  blocked: UserStatMetricDto;
}

export interface UserWriteDto {
  name: string;
  name_en: string | null;
  email: string;
  phone: string | null;
  status: UserApiStatus;
  role_id: number;
  avatar?: string | null;
}

export interface UserStatusWriteDto {
  status: UserApiStatus;
  reason?: string;
}

export interface RoleListDto {
  id: number;
  name: string;
  is_protected: boolean;
  users_count?: number;
  created_at?: string;
  updated_at?: string;
}
