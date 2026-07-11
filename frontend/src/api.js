const API_URL = import.meta.env.VITE_API_URL || "http://localhost:4000";

function getToken() {
  return localStorage.getItem("rff_token");
}

async function request(path, { method = "GET", body, auth = true } = {}) {
  const headers = { "content-type": "application/json" };
  if (auth) {
    const token = getToken();
    if (token) headers.authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${API_URL}/api${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export const api = {
  API_URL,
  register: (payload) => request("/auth/register", { method: "POST", body: payload, auth: false }),
  login: (payload) => request("/auth/login", { method: "POST", body: payload, auth: false }),
  me: () => request("/auth/me"),

  createListing: (payload) => request("/listings", { method: "POST", body: payload }),
  myListings: () => request("/listings/mine"),
  browseListings: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/listings${qs ? `?${qs}` : ""}`);
  },
  getListing: (id) => request(`/listings/${id}`),
  updateListing: (id, payload) => request(`/listings/${id}`, { method: "PATCH", body: payload }),
  deleteListing: (id) => request(`/listings/${id}`, { method: "DELETE" }),

  getTenantProfile: () => request("/tenant-profile"),
  saveTenantProfile: (payload) => request("/tenant-profile", { method: "PUT", body: payload }),

  expressInterest: (listing_id) => request("/interests", { method: "POST", body: { listing_id } }),
  listInterests: () => request("/interests"),
  decideInterest: (id, status) => request(`/interests/${id}`, { method: "PATCH", body: { status } }),

  getMessages: (interestId) => request(`/chat/${interestId}/messages`),

  adminUsers: () => request("/admin/users"),
  adminDeleteUser: (id) => request(`/admin/users/${id}`, { method: "DELETE" }),
  adminListings: () => request("/admin/listings"),
  adminDeleteListing: (id) => request(`/admin/listings/${id}`, { method: "DELETE" }),
  adminActivity: () => request("/admin/activity"),
};

export function getStoredToken() {
  return getToken();
}
