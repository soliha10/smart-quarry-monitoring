/** Demo accounts (client-side mock auth); one demo password for all. */
export type Role = "DISPATCHER" | "SAFETY" | "SURVEYOR" | "MANAGER";

export interface Account {
  id: string;
  email: string;
  name: string;
  role: Role;
}

export const DEMO_LOGIN = "admin123";
export const DEMO_PASSWORD = "admin123";

export const ACCOUNTS: Account[] = [
  { id: "u1", email: "surveyor@quarry.demo", name: "Dilshod Ergashev", role: "SURVEYOR" },
  { id: "u2", email: "safety@quarry.demo", name: "Nodira Xasanova", role: "SAFETY" },
  { id: "u3", email: "dispatcher@quarry.demo", name: "Ulugbek Raximov", role: "DISPATCHER" },
  { id: "u4", email: "manager@quarry.demo", name: "Kamola Usmonova", role: "MANAGER" },
];
