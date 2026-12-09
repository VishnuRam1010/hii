export type Priority = 'low' | 'medium' | 'high' | 'urgent';
export type TaskStatus = 'not_started' | 'in_progress' | 'completed' | 'on_hold';
export type Recurrence = 'none' | 'daily' | 'weekly' | 'monthly';
export type ThemeMode = 'light' | 'dark' | 'system';
export type DateFormatOption = 'YYYY-MM-DD' | 'MM/DD/YYYY' | 'DD/MM/YYYY';
export type TimeFormatOption = '12h' | '24h';
export type WeekStartOption = 'sunday' | 'monday';

export interface User {
  id: string;
  name: string;
  email: string;
  bio: string;
  avatarColor: string;
  createdAt: string;
}

export interface UserSettings {
  userId: string;
  theme: ThemeMode;
  notificationsEnabled: boolean;
  browserAlertsEnabled: boolean;
  overdueDigestEnabled: boolean;
  defaultPriority: Priority;
  dateFormat: DateFormatOption;
  timeFormat: TimeFormatOption;
  weekStart: WeekStartOption;
}

export interface Category {
  id: string;
  userId: string;
  name: string;
  color: string;
  icon: string;
  isDefault: boolean;
  createdAt: string;
}

export interface Tag {
  id: string;
  userId: string;
  name: string;
  color: string;
  createdAt: string;
}

export interface Subtask {
  id: string;
  taskId: string;
  title: string;
  isCompleted: boolean;
  sortOrder: number;
}

export interface Reminder {
  id: string;
  taskId: string;
  remindAt: string; // ISO datetime or YYYY-MM-DDTHH:mm
  isTriggered: boolean;
  createdAt: string;
}

export interface Task {
  id: string;
  userId: string;
  title: string;
  description: string;
  dueDate: string | null; // YYYY-MM-DD
  dueTime: string | null; // HH:mm
  priority: Priority;
  status: TaskStatus;
  categoryId: string | null;
  recurrence: Recurrence;
  isImportant: boolean;
  isPinned: boolean;
  isArchived: boolean;
  isMyDay: boolean;
  sortOrder: number;
  completedAt: string | null;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
  tags: Tag[];
  subtasks: Subtask[];
  reminders: Reminder[];
}

export interface ActivityLog {
  id: string;
  userId: string;
  taskId: string | null;
  action: string;
  details: string;
  createdAt: string;
}

export interface AuthSession {
  token: string;
  user: User;
  settings: UserSettings;
}

export interface TaskInput {
  title: string;
  description?: string;
  dueDate?: string | null;
  dueTime?: string | null;
  priority?: Priority;
  status?: TaskStatus;
  categoryId?: string | null;
  recurrence?: Recurrence;
  isImportant?: boolean;
  isPinned?: boolean;
  isArchived?: boolean;
  isMyDay?: boolean;
  tagIds?: string[];
  subtasks?: Array<{ id?: string; title: string; isCompleted?: boolean }>;
  reminderAt?: string | null;
}

export type SortField = 'newest' | 'oldest' | 'due_date' | 'priority' | 'alphabetical' | 'manual';

export interface TaskFilterState {
  search: string;
  categoryId: string;
  priority: Priority | 'all';
  status: TaskStatus | 'all' | 'pending' | 'done';
  dueDateFilter: 'all' | 'today' | 'tomorrow' | 'this_week' | 'no_date';
  overdueOnly: boolean;
  tagId: string;
  sortBy: SortField;
}
