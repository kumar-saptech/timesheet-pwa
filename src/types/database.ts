export type MemberRole = 'LEAD' | 'MEMBER';
export type DropdownCategory = 'CLIENT' | 'MODULE' | 'TASK' | 'STATUS';

export interface Member {
  id: string;
  name: string;
  email: string;
  role: MemberRole;
  tab_order: number;
  is_active: boolean;
}

export interface DropdownOption {
  id: string;
  category: DropdownCategory;
  value: string;
  is_active: boolean;
}

export interface Ticket {
  id: string;
  ticket_no: string;
  client: string;
  module: string;
  task: string;
  description: string;
  status: string;
  created_date: string; // YYYY-MM-DD
  closed_date: string | null;
}

export interface TimeLog {
  id: string;
  member_id: string;
  ticket_id: string;
  work_date: string; // YYYY-MM-DD
  hours: number;
}