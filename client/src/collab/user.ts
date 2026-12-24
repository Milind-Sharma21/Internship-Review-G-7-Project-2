import type { UserInfo } from '../types';

const COLORS = [
  '#e6194b',
  '#3cb44b',
  '#4363d8',
  '#f58231',
  '#911eb4',
  '#008080',
  '#9a6324',
  '#800000',
];
const STORAGE_KEY = 'syncdoc-user';

function isUserInfo(value: unknown): value is UserInfo {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return typeof record.name === 'string' && typeof record.color === 'string';
}

// Returns the saved user, or asks for a name and saves it
export function loadUser(): UserInfo {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const parsed: unknown = JSON.parse(stored);
      if (isUserInfo(parsed)) return parsed;
    }
  } catch {
    // ignore broken saved data
  }

  const typed = window.prompt('Your name for this session?')?.trim();
  const user: UserInfo = {
    name: typed || `Guest-${Math.floor(Math.random() * 1000)}`,
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
  };

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
  } catch {
    // saving may be blocked, that is fine
  }
  return user;
}