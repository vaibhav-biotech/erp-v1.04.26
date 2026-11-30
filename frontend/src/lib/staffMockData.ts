export type StaffRole = 'staff' | 'staff_admin';
export type TaskStatus = 'pending' | 'in_progress' | 'done';
export type TaskPriority = 'urgent' | 'high' | 'medium' | 'low';
export type WorkType = 'social_media' | 'whatsapp' | 'sales' | 'operations' | 'calling' | 'packaging' | 'other';
export type StaffJobRole =
  | 'social_media_manager'
  | 'whatsapp_manager'
  | 'sales'
  | 'operations'
  | 'packaging'
  | 'customer_support';
export type AttendanceStatus = 'present' | 'absent' | 'holiday' | 'leave' | 'half_day';

export interface TaskChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface TaskComment {
  id: string;
  authorId: string;
  authorName: string;
  text: string;
  createdAt: string;
}

export interface StaffUser {
  id: string;
  username: string;
  email: string;
  password: string;
  name: string;
  role: StaffRole;
  jobRoles: StaffJobRole[];
  avatarInitials: string;
  /** Office / company mobile */
  phone?: string;
  /** false = left company, cannot log in */
  active: boolean;
  /** Brand accounts assigned to this member */
  assignedSocialAccounts?: string[];
  /** Official WhatsApp numbers/lines assigned to this member */
  assignedWhatsAppLines?: string[];
}

export interface StaffCompanyChannel {
  id: string;
  type: 'social_media' | 'whatsapp';
  platform: 'instagram' | 'facebook' | 'youtube' | 'whatsapp' | 'pinterest' | 'other';
  name: string;
  label?: string;
  active: boolean;
}

export const PRESET_SOCIAL_ACCOUNTS = [
  '@plantsingarden (Instagram)',
  'Plants In Garden (Facebook Page)',
  'Plants In Garden Official (YouTube)',
  'Plants In Garden (Pinterest)',
];

export const PRESET_WHATSAPP_LINES = [
  '+91 98765 43210 (Main Sales Line)',
  '+91 88765 43210 (Customer Support Line)',
  '+91 78765 43210 (VIP Orders Line)',
  '+91 68765 43210 (B2B Bulk Inquiries)',
];

export interface StaffTask {
  id: string;
  title: string;
  description?: string;
  priority?: TaskPriority;
  assigneeId: string;
  workType: WorkType;
  scheduledDate: string;
  scheduledTime?: string;
  dueTime?: string;
  status: TaskStatus;
  createdById: string;
  assignedChannel?: string;
  checklist?: TaskChecklistItem[];
  comments?: TaskComment[];
  completedAt?: string;
}

export interface StaffAttendance {
  staffId: string;
  date: string;
  status: AttendanceStatus;
  punchIn?: string;
  punchOut?: string;
  totalHours?: number;
}

export type ContactStatus =
  | 'new'
  | 'contacted'
  | 'callback'
  | 'interested'
  | 'not_interested';

export type CallOutcome =
  | 'answered'
  | 'no_answer'
  | 'busy'
  | 'wrong_number'
  | 'callback'
  | 'converted'
  | 'create_order';

export interface StaffStore {
  id: string;
  name: string;
  code?: string;
  city?: string;
  active: boolean;
  createdAt: string;
}

export interface StaffContact {
  id: string;
  name: string;
  phone: string;
  email?: string;
  city?: string;
  notes?: string;
  status: ContactStatus;
  assignedToId: string;
  createdAt: string;
  source: 'manual' | 'bulk_upload';
}

export interface StaffCallLog {
  id: string;
  contactId: string;
  staffId: string;
  calledAt: string;
  outcome: CallOutcome;
  /** Set when outcome is create_order — which store the order was placed on */
  orderStoreId?: string;
  durationMinutes?: number;
  notes?: string;
}

export const STAFF_JOB_ROLE_OPTIONS: { id: StaffJobRole; label: string }[] = [
  { id: 'social_media_manager', label: 'Social Media Manager' },
  { id: 'whatsapp_manager', label: 'WhatsApp Manager' },
  { id: 'sales', label: 'Sales' },
  { id: 'operations', label: 'Operations' },
  { id: 'packaging', label: 'Packaging' },
  { id: 'customer_support', label: 'Customer Support' },
];

export const JOB_ROLE_LABELS: Record<StaffJobRole, string> = Object.fromEntries(
  STAFF_JOB_ROLE_OPTIONS.map((o) => [o.id, o.label])
) as Record<StaffJobRole, string>;

export const WORK_TYPE_LABELS: Record<WorkType, string> = {
  social_media: 'Social Media',
  whatsapp: 'WhatsApp',
  sales: 'Sales',
  operations: 'Operations',
  calling: 'Calls & CRM',
  packaging: 'Packaging & Dispatch',
  other: 'General Tasks',
};

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  pending: 'Pending',
  in_progress: 'In Progress',
  done: 'Done',
};

export const ATTENDANCE_LABELS: Record<AttendanceStatus, string> = {
  present: 'Present',
  absent: 'Absent',
  holiday: 'Holiday',
  leave: 'Leave',
  half_day: 'Half Day',
};

export const ADMIN_ATTENDANCE_OPTIONS: AttendanceStatus[] = ['present', 'absent', 'holiday'];

export const CONTACT_STATUS_LABELS: Record<ContactStatus, string> = {
  new: 'New',
  contacted: 'Contacted',
  callback: 'Callback',
  interested: 'Interested',
  not_interested: 'Not interested',
};

export const CALL_OUTCOME_LABELS: Record<CallOutcome, string> = {
  answered: 'Answered',
  no_answer: 'No answer',
  busy: 'Busy',
  wrong_number: 'Wrong number',
  callback: 'Callback',
  converted: 'Converted',
  create_order: 'Create order',
};

export const DEMO_STAFF_USERS: StaffUser[] = [];

export const INITIAL_TASKS: StaffTask[] = [];

export const INITIAL_CONTACTS: StaffContact[] = [];

export const INITIAL_CALL_LOGS: StaffCallLog[] = [];

export const INITIAL_ATTENDANCE: StaffAttendance[] = [];

export const STORAGE_KEYS = {
  session: 'staff_folder_session_v1',
  staffToken: 'staff_folder_token_v1',
  users: 'staff_folder_users_v1',
  tasks: 'staff_folder_tasks_v1',
  attendance: 'staff_folder_attendance_v1',
  contacts: 'staff_folder_contacts_v1',
  callLogs: 'staff_folder_call_logs_v1',
  stores: 'staff_folder_stores_v1',
  storeAssignments: 'staff_folder_store_assignments_v1',
} as const;

export const MAX_STORES_PER_STAFF = 10;

export function initialsFromName(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}
