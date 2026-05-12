const BASE = process.env.EXPO_PUBLIC_BACKEND_URL;

export interface Contact {
  id: string;
  name: string;
  phone: string;
  is_default: boolean;
  created_at: string;
}

export interface Template {
  id: string;
  label: string;
  command: string;
  description: string;
  created_at: string;
}

export interface SmsLog {
  id: string;
  phone: string;
  contact_name: string;
  message: string;
  status: string;
  confirmation?: string | null;
  sent_at: string;
}

async function req<T>(path: string, opts: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE}/api${path}`, {
    ...opts,
    headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`API ${res.status}: ${txt}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  // contacts
  listContacts: () => req<Contact[]>("/contacts"),
  createContact: (data: { name: string; phone: string; is_default?: boolean }) =>
    req<Contact>("/contacts", { method: "POST", body: JSON.stringify(data) }),
  updateContact: (id: string, data: Partial<Contact>) =>
    req<Contact>(`/contacts/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  deleteContact: (id: string) =>
    req<{ ok: boolean }>(`/contacts/${id}`, { method: "DELETE" }),

  // templates
  listTemplates: () => req<Template[]>("/templates"),
  createTemplate: (data: { label: string; command: string; description?: string }) =>
    req<Template>("/templates", { method: "POST", body: JSON.stringify(data) }),
  deleteTemplate: (id: string) =>
    req<{ ok: boolean }>(`/templates/${id}`, { method: "DELETE" }),

  // sms logs
  listLogs: () => req<SmsLog[]>("/sms-log"),
  createLog: (data: {
    phone: string;
    contact_name?: string;
    message: string;
    status: string;
    confirmation?: string | null;
  }) => req<SmsLog>("/sms-log", { method: "POST", body: JSON.stringify(data) }),
  clearLogs: () => req<{ ok: boolean }>("/sms-log", { method: "DELETE" }),
};
