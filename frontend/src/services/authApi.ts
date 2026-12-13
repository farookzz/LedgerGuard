const API_URL = import.meta.env.VITE_API_URL as string | undefined;


export const isApiEnabled = Boolean(API_URL);

export type AuthUser = {
  userId: string;
  name: string;
  email: string;
  tenantId: string;
  role: string;
};

type LoginResult = { token: string; user: AuthUser };

const TOKEN_KEY = "token";
const USER_KEY = "user";

export const getToken = () => localStorage.getItem(TOKEN_KEY);

export function getStoredUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

export function saveUser(user: AuthUser) {
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function saveSession(token: string, user: AuthUser) {
  localStorage.setItem(TOKEN_KEY, token);
  saveUser(user);
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

const errorForStatus = (status: number, serverMessage?: string) => {
  if (serverMessage) return serverMessage;
  if (status === 400) return "Please fill in all required fields.";
  if (status === 401) return "Invalid credentials or session expired.";
  if (status === 403) return "Tenant access denied.";
  return "Server error. Please try again later.";
};

export async function loginUser(
  tenantId: string,
  email: string,
  password: string
): Promise<LoginResult> {
  


  if (!API_URL) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    if (email === "demo@ledgerguard.com" && password === "Password@123") {
      return {
        token: "demo-token",
        user: {
          userId: "DEMO_USER",
          name: "Demo User",
          email,
          tenantId: "Acme Corp",
          role: "admin",
        },
      };
    }
    throw new Error("Invalid email or password. Please try again.");
  }

  let response: Response;
  try {
    response = await fetch(`${API_URL}/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "ngrok-skip-browser-warning": "true",
      },
      body: JSON.stringify({ tenantId, email, password }),
    });
  } catch {
    throw new Error(
      "Cannot reach the server. Please check that the backend is running."
    );
  }

  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.token) {
    throw new Error(errorForStatus(response.status, data?.message));
  }
  return { token: data.token, user: data.user };
}

export async function getMe(): Promise<AuthUser> {
  if (!API_URL) {
    const user = getStoredUser();
    if (user) return user;
    throw new Error("Not logged in");
  }

  const response = await fetch(`${API_URL}/auth/me`, {
    headers: {
      Authorization: `Bearer ${getToken() ?? ""}`,
      "ngrok-skip-browser-warning": "true",
    },
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(errorForStatus(response.status, data?.message));
  }
  return (data?.user ?? data) as AuthUser;
}