/**
 * Central API Service Layer for Sri Sri Chintamoni Kunja Foundation
 * Seamlessly interfaces with Express backend `/api/*`
 * Provides resilient, automatic local storage fallback if the server or database is offline.
 */

// Normalize API_BASE: strips trailing slashes, removes double slashes, and ensures `/api` endpoint path
function getNormalizedApiBase() {
  let envUrl = (import.meta.env.VITE_API_BASE_URL || '/api').trim();
  // Strip trailing slashes
  envUrl = envUrl.replace(/\/+$/, '');
  // If user passed root domain without /api (e.g. "https://chintamoni-kunja-homepage.onrender.com"), append /api
  if (envUrl !== '' && !envUrl.endsWith('/api')) {
    envUrl = `${envUrl}/api`;
  }
  return envUrl || '/api';
}

export const API_BASE = getNormalizedApiBase();

for (const key of ['ckf_receipts', 'ckf_agents', 'ckf_contacts']) {
  localStorage.removeItem(key);
}

/* ==================================================================
   JWT Authentication & Expiry Handling
================================================================== */

/**
 * Check if a JWT token has expired using its base64 payload
 */
export function isTokenExpired(token) {
  if (!token) return true;
  try {
    const payload = JSON.parse(atob(token.split('.')[1]));
    if (!payload.exp) return false;
    // Expired if current time (in seconds) >= token.exp
    return Date.now() >= payload.exp * 1000;
  } catch (e) {
    return true;
  }
}

/**
 * Retrieve the active auth token, auto-clearing if expired
 */
export function getAuthToken() {
  const token = localStorage.getItem('ckf_admin_token');
  if (!token) return null;
  if (isTokenExpired(token)) {
    localStorage.removeItem('ckf_admin_token');
    localStorage.removeItem('ckf_admin_user');
    window.dispatchEvent(new CustomEvent('ckf_auth_expired', { detail: { reason: 'TOKEN_EXPIRED' } }));
    return null;
  }
  return token;
}

/**
 * Enhanced fetch with JWT auth header and automatic 401 / token expiry interceptor
 */
export async function authFetch(url, options = {}) {
  const token = getAuthToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  const response = await fetch(url, { ...options, headers });

  // Handle Token Expiry / 401 Unauthorized globally
  if (response.status === 401) {
    const data = await response.clone().json().catch(() => ({}));
    if (data.code === 'TOKEN_EXPIRED' || data.code === 'TOKEN_INVALID' || data.code === 'NO_TOKEN') {
      localStorage.removeItem('ckf_admin_token');
      localStorage.removeItem('ckf_admin_user');
      window.dispatchEvent(
        new CustomEvent('ckf_auth_expired', {
          detail: {
            reason: data.code,
            message: data.message || 'Your session has expired. Please log in again.',
          },
        })
      );
    }
  }

  return response;
}

/**
 * Admin Login API
 */
export async function loginAdminAPI(email, password) {
  try {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
      signal: AbortSignal.timeout(6000),
    });

    const json = await res.json();
    if (res.ok && json.success && json.token) {
      localStorage.setItem('ckf_admin_token', json.token);
      localStorage.setItem('ckf_admin_user', JSON.stringify(json.user));
      return { success: true, user: json.user, token: json.token };
    }
    return { success: false, message: json.message || 'Invalid administrator credentials' };
  } catch (err) {
    return { success: false, message: 'Server unreachable. Please verify server connection.' };
  }
}

/**
 * Admin Logout API
 */
export function logoutAdminAPI() {
  localStorage.removeItem('ckf_admin_token');
  localStorage.removeItem('ckf_admin_user');
  window.dispatchEvent(new CustomEvent('ckf_auth_logout'));
}

/**
 * Get current stored admin profile
 */
export function getCurrentUser() {
  const token = getAuthToken();
  if (!token) return null;
  const user = localStorage.getItem('ckf_admin_user');
  return user ? JSON.parse(user) : null;
}

/**
 * Refresh JWT Token before expiry
 */
export async function refreshTokenAPI() {
  try {
    const res = await authFetch(`${API_BASE}/auth/refresh`, { method: 'POST' });
    if (res.ok) {
      const data = await res.json();
      if (data.token) {
        localStorage.setItem('ckf_admin_token', data.token);
        return true;
      }
    }
  } catch (e) {}
  return false;
}

// Realistic initial fallback data
export const INITIAL_MEMBERS = [
  {
    id: "CKF-M-001",
    name: "Shyamasundar Das",
    address1: "House 14, Harisabha Para",
    address2: "Near Ganga Ghat",
    city: "Nabadwip",
    postOffice: "Nabadwip",
    district: "Nadia",
    state: "West Bengal",
    pincode: "741302",
    country: "India",
    mobile1: "9832104512",
    mobile2: "9474905910",
    email: "shyamasundar@example.com",
    category: "Life Member",
    status: "Active",
    totalDonations: 11000,
  },
  {
    id: "CKF-M-002",
    name: "Anandamayee Devi",
    address1: "Bowbazar Road, Ward 5",
    address2: "Opposite Radha Madan Mohan Mandir",
    city: "Nabadwip",
    postOffice: "Nabadwip",
    district: "Nadia",
    state: "West Bengal",
    pincode: "741302",
    country: "India",
    mobile1: "9679014230",
    mobile2: "",
    email: "anandamayee@example.com",
    category: "Patron",
    status: "Active",
    totalDonations: 5001,
  },
  {
    id: "CKF-M-003",
    name: "Gouranga Charan Chakraborty",
    address1: "College Para, Main Road",
    address2: "Near Nabadwip Vidyasagar College",
    city: "Nabadwip",
    postOffice: "Nabadwip",
    district: "Nadia",
    state: "West Bengal",
    pincode: "741302",
    country: "India",
    mobile1: "9123456780",
    mobile2: "9876543210",
    email: "gouranga@example.com",
    category: "Trustee",
    status: "Active",
    totalDonations: 25000,
  },
];

export const INITIAL_AGENTS = [
  {
    agentCode: "AGT-001",
    name: "Subhasish Goswami",
    phone: "9832198765",
    assignedArea: "Nabadwip Town & Ghats",
    totalCollected: 15500,
    pendingSettlement: 5000,
    active: true,
  },
  {
    agentCode: "AGT-002",
    name: "Bimal Krishna Das",
    phone: "9734567890",
    assignedArea: "Mayapur & Teghori",
    totalCollected: 8200,
    pendingSettlement: 0,
    active: true,
  },
  {
    agentCode: "AGT-003",
    name: "Pranab Kumar Roy",
    phone: "9434123456",
    assignedArea: "Krishnanagar & Shantipur",
    totalCollected: 12000,
    pendingSettlement: 3500,
    active: true,
  },
];

export const INITIAL_RECEIPTS = [
  {
    receiptNo: "CKF-2026-001",
    memberId: "CKF-M-001",
    donorName: "Shyamasundar Das",
    mobile: "9832104512",
    email: "shyamasundar@example.com",
    address: "Harisabha Para, Nabadwip",
    amount: 5001,
    amountInWords: "Five Thousand One Rupees Only",
    channel: "Walk-in to Foundation",
    paymentMode: "Cash",
    purpose: "Daily Anna Daan Seva",
    collectedBy: "Krishnendu Chakraborty",
    settlementStatus: "Settled",
    status: "Completed",
    date: new Date(Date.now() - 86400000 * 2).toLocaleDateString("en-GB"),
  },
  {
    receiptNo: "CKF-2026-002",
    memberId: "CKF-M-002",
    donorName: "Anandamayee Devi",
    mobile: "9679014230",
    email: "anandamayee@example.com",
    address: "Bowbazar Road, Nabadwip",
    amount: 2500,
    amountInWords: "Two Thousand Five Hundred Rupees Only",
    channel: "Field Collection",
    paymentMode: "Cash",
    purpose: "Temple Renovation & Maintenance",
    collectedBy: "Subhasish Goswami (AGT-001)",
    agentId: "AGT-001",
    agentName: "Subhasish Goswami",
    settlementStatus: "Pending Office Deposit",
    status: "Completed",
    date: new Date(Date.now() - 86400000).toLocaleDateString("en-GB"),
  },
  {
    receiptNo: "CKF-2026-003",
    memberId: "CKF-M-003",
    donorName: "Gouranga Charan Chakraborty",
    mobile: "9123456780",
    email: "gouranga@example.com",
    address: "College Para, Nabadwip",
    amount: 10000,
    amountInWords: "Ten Thousand Rupees Only",
    channel: "Online Donation",
    paymentMode: "UPI",
    purpose: "Festivals & Utsavs Seva",
    collectedBy: "Central Office Portal",
    settlementStatus: "Settled",
    status: "Completed",
    date: new Date().toLocaleDateString("en-GB"),
  },
];

export const SOCIAL_CATEGORIES = ["Blood Donation", "Community Support", "Hospital Visits", "Student Recognition"];

function socialPhoto(number, category, title, caption) {
  return {
    _id: "social-" + number,
    image: "/assets/our-galleary/social%20work/DSC_" + number + ".JPG",
    preview: "/assets/our-galleary/previews/DSC_" + number + ".jpg",
    category, title, caption,
  };
}

const [donation, support, visits, students] = SOCIAL_CATEGORIES;
export const INITIAL_GALLERY = [
  socialPhoto("0116", donation, "Giving Blood", "A volunteer sits beside a donor during the blood drive."),
  socialPhoto("0121", donation, "Beside the Donor", "A member of the team keeps a donor company."),
  socialPhoto("0127", donation, "A Certificate of Thanks", "Two participants hold up a certificate at the donation camp."),
  socialPhoto("0129", support, "Preparing Supplies", "A volunteer in a mask and gloves prepares a bag for distribution."),
  socialPhoto("0133", support, "Working Together", "Volunteers gather around the distribution table to help a family."),
  socialPhoto("0181", visits, "A Bedside Delivery", "A volunteer brings a red parcel to a patient in the ward."),
  socialPhoto("0187", visits, "Time for a Visit", "Visitors sit alongside a patient resting by the wall."),
  socialPhoto("0190", visits, "The Ward Team", "Three volunteers gather at a bedside with parcels to share."),
  socialPhoto("0192", visits, "At the Hospital Desk", "The visiting team pauses at a desk beside an open register."),
  socialPhoto("0197", visits, "A Parcel by the Window", "A volunteer offers a bag to a patient seated by the windows."),
  socialPhoto("0198", visits, "From Bed to Bed", "The team makes its way along a row of beds in the ward."),
  socialPhoto("0199", visits, "A Helping Hand", "Two volunteers pass a purple bag to a patient."),
  socialPhoto("0201", visits, "A Personal Visit", "A visitor in yellow meets a patient sitting upright in bed."),
  socialPhoto("0202", visits, "Reaching Across the Bed", "A volunteer hands a parcel to a patient under a red blanket."),
  socialPhoto("0363", students, "A Moment on Stage", "A student steps forward to receive a certificate."),
  socialPhoto("0364", students, "Certificate Presentation", "A presenter in yellow hands a student a certificate on stage."),
  socialPhoto("0365", students, "A Blessing for a Student", "A student bows before a seated guest at the ceremony."),
  socialPhoto("0366", students, "Honouring Students", "A guest in white presents a certificate against a golden backdrop."),
  socialPhoto("0367", students, "Proudly Holding a Certificate", "A student in a red sweater turns toward the camera."),
  socialPhoto("0368", students, "A Greeting on Stage", "A student greets the presenter with folded hands."),
  socialPhoto("0369", students, "Receiving an Award", "A student bows while accepting a certificate."),
  socialPhoto("0370", students, "Recognition at the Ceremony", "A student in orange receives a certificate from the presenter."),
];

const retiredGalleryIds = new Set(Array.from({ length: 7 }, (_, i) => ['gal-' + (i + 1), 'init-' + (i + 1)]).flat());

export function readCachedGalleryItems() {
  const items = JSON.parse(localStorage.getItem("ckf_gallery") || "[]");
  return items.filter((item) => !retiredGalleryIds.has(item._id || item.id));
}

// Check connectivity using the backend's lightweight liveness probe.
export async function checkServerStatus() {
  const url = API_BASE.replace(/\/api$/, '') + '/health';
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
    if (res.ok) {
      const data = await res.json();
      return { online: true, database: data.database };
    }
  } catch {
    // Fall back to offline when the probe cannot be reached.
  }
  return { online: false, database: 'offline' };
}

/* ==================================================================
   Members API
================================================================== */
export async function getMembersAPI() {
  try {
    const res = await authFetch(`${API_BASE}/members`, { signal: AbortSignal.timeout(15000) });
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json.data)) {
        return json.data;
      }
    }
  } catch (e) {
    // The directory uses live records only.
  }
  return null;
}

export async function createMemberAPI(member) {
  try {
    const res = await authFetch(`${API_BASE}/members`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(member),
      signal: AbortSignal.timeout(12000),
    });
    if (res.ok) {
      const json = await res.json();
      return json.data;
    }
  } catch (e) {}
  return null;
}

export async function bulkCreateMembersAPI(membersList) {
  try {
    const res = await authFetch(`${API_BASE}/members/bulk`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ members: membersList }),
      signal: AbortSignal.timeout(15000),
    });
    if (res.ok) {
      const json = await res.json();
      return json;
    }
  } catch (e) {}
  return { success: false, importedCount: 0 };
}

export async function bulkDeleteMembersAPI(ids) {
  try {
    const res = await authFetch(`${API_BASE}/members/bulk-delete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids }),
      signal: AbortSignal.timeout(12000),
    });
    if (res.ok) {
      return await res.json();
    }
  } catch (e) {}
  return { success: false };
}

/* ==================================================================
   Donations & Receipts API
================================================================== */
export async function getDonationsAPI() {
  try {
    const res = await authFetch(`${API_BASE}/donations`, { signal: AbortSignal.timeout(15000) });
    if (res.ok) {
      const json = await res.json();
      if (json.data && json.data.length > 0) {
        return json.data;
      }
    }
  } catch (e) {}
  return [];
}

export async function createDonationAPI(donation) {
  try {
    const res = await authFetch(`${API_BASE}/donations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(donation),
      signal: AbortSignal.timeout(12000),
    });
    if (res.ok) {
      const json = await res.json();
      return json.data;
    }
  } catch (e) {}
  return null;
}

/* ==================================================================
   Collection Agents API
================================================================== */
export async function getAgentsAPI() {
  try {
    const res = await authFetch(`${API_BASE}/agents`, { signal: AbortSignal.timeout(15000) });
    if (res.ok) {
      const json = await res.json();
      if (json.data && json.data.length > 0) {
        return json.data;
      }
    }
  } catch (e) {}
  return [];
}

export async function settleAgentAPI(agentCode) {
  try {
    const res = await authFetch(`${API_BASE}/agents/${agentCode}/settle`, {
      method: 'POST',
      signal: AbortSignal.timeout(12000),
    });
    if (res.ok) {
      return await res.json();
    }
  } catch (e) {}
  return { success: false };
}

/* ==================================================================
   Events API
================================================================== */
async function getListedItems(resource) {
  try {
    const res = await fetch(`${API_BASE}/${resource}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return [];
    const { data } = await res.json();
    return Array.isArray(data) ? data.filter(item => item.isListed === true) : [];
  } catch {
    return [];
  }
}

export function getEventsAPI() {
  return getListedItems("events");
}

export async function createEventAPI(event) {
  try {
    const res = await authFetch(`${API_BASE}/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(event),
      signal: AbortSignal.timeout(12000),
    });
    if (res.ok) {
      const json = await res.json();
      return json.data;
    }
  } catch (e) {}
  return null;
}

export async function deleteEventAPI(id) {
  try {
    const res = await authFetch(`${API_BASE}/events/${id}`, { method: 'DELETE', signal: AbortSignal.timeout(12000) });
    if (!res.ok) return { success: false };
  } catch (e) {
    return { success: false };
  }
  return { success: true };
}

/* ==================================================================
   Blogs API
================================================================== */
export function getBlogsAPI() {
  return getListedItems("blogs");
}

export async function createBlogAPI(blog) {
  let created = null;
  try {
    const res = await authFetch(`${API_BASE}/blogs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(blog),
      signal: AbortSignal.timeout(18000),
    });
    if (res.ok) {
      const json = await res.json();
      created = json.data;
    }
  } catch (e) {}

  if (!created) return null;

  window.dispatchEvent(new CustomEvent("ckf_blog_updated", { detail: created }));

  return created;
}

export async function deleteBlogAPI(id) {
  try {
    const res = await authFetch(`${API_BASE}/blogs/${encodeURIComponent(id)}`, { method: 'DELETE', signal: AbortSignal.timeout(12000) });
    if (!res.ok) return { success: false };
  } catch (e) {
    return { success: false };
  }

  window.dispatchEvent(new CustomEvent("ckf_blog_updated", { detail: { deletedId: id } }));

  return { success: true };
}

/* ==================================================================
   Gallery API (Deduplication, Cloudinary CDN, MongoDB & Permanent Delete)
================================================================== */

/**
 * Strict deduplicator to prevent multiple duplicate visual cards
 */
export function deduplicateGalleryItems(items) {
  if (!Array.isArray(items)) return [];
  const seenIds = new Set();
  const seenSrcs = new Set();
  const seenTitles = new Set();
  const result = [];

  for (const item of items) {
    if (!item) continue;
    const id = item._id || item.id;
    const title = (item.title || "").toLowerCase().trim();
    const src = (item.image || item.src || "").trim();

    // Skip if ID already processed
    if (id && seenIds.has(id)) continue;
    // Skip if identical image source already present
    if (src && seenSrcs.has(src)) continue;
    // Skip if same normalized title already present
    if (title && seenTitles.has(title)) continue;

    if (id) seenIds.add(id);
    if (src) seenSrcs.add(src);
    if (title) seenTitles.add(title);

    result.push(item);
  }

  return result;
}

/**
 * Strict sort: ensures any dynamically uploaded photo or video from admin
 * is ALWAYS placed at the top of the rows, ordered newest upload first.
 */
export function sortGalleryItemsLatestFirst(items) {
  if (!Array.isArray(items)) return [];
  return [...items].sort((a, b) => {
    // Check if item is dynamic / uploaded by admin (has DB ObjectId, dynamic flag, public_id or created timestamp)
    const aIsAdmin = Boolean(
      a.isDynamic ||
      (a._id && a._id.length > 10) ||
      (a.id && a.id.length > 10) ||
      a.public_id ||
      a.storageProvider === 'cloudinary' ||
      a.storageProvider === 'database' ||
      (a.createdAt && !a._id?.startsWith('gal-'))
    );
    const bIsAdmin = Boolean(
      b.isDynamic ||
      (b._id && b._id.length > 10) ||
      (b.id && b.id.length > 10) ||
      b.public_id ||
      b.storageProvider === 'cloudinary' ||
      b.storageProvider === 'database' ||
      (b.createdAt && !b._id?.startsWith('gal-'))
    );

    if (aIsAdmin && !bIsAdmin) return -1; // Admin uploaded item comes first (top row)
    if (!aIsAdmin && bIsAdmin) return 1;

    // Between two admin uploads (or two baseline items), latest timestamp comes first
    const timeA = a.createdAt
      ? new Date(a.createdAt).getTime()
      : (a._id?.startsWith('gal-') ? parseInt(a._id.slice(4)) || 0 : 0);
    const timeB = b.createdAt
      ? new Date(b.createdAt).getTime()
      : (b._id?.startsWith('gal-') ? parseInt(b._id.slice(4)) || 0 : 0);

    return timeB - timeA;
  });
}

export async function getGalleryAPI() {
  // Read deleted tracking tombstone IDs so deleted items never resurrect
  const deletedSet = new Set(JSON.parse(localStorage.getItem("ckf_deleted_gallery_ids") || "[]"));

  let fetchedItems = null;

  try {
    const res = await fetch(`${API_BASE}/gallery`, { signal: AbortSignal.timeout(15000) });
    if (res.ok) {
      const json = await res.json();
      if (json.data && Array.isArray(json.data) && json.data.length > 0) {
        fetchedItems = json.data;
      }
    }
  } catch (e) {
    // Resilient fallback without client console pollution
  }

  // Combine server items with local storage
  const local = readCachedGalleryItems();
  const rawList = [...(fetchedItems || []), ...INITIAL_GALLERY, ...local];

  // Filter out any deleted items permanently
  const nonDeleted = rawList.filter((g) => {
    const id = g._id || g.id;
    const title = (g.title || "").toLowerCase().trim();
    const src = (g.image || g.src || "").trim();
    return !deletedSet.has(id) && !deletedSet.has(title) && !deletedSet.has(src);
  });

  const sorted = sortGalleryItemsLatestFirst(deduplicateGalleryItems(nonDeleted));
  localStorage.setItem("ckf_gallery", JSON.stringify(sorted));
  return sorted;
}

export async function createGalleryAPI(item) {
  let created = null;
  const deletedSet = new Set(JSON.parse(localStorage.getItem("ckf_deleted_gallery_ids") || "[]"));

  try {
    const res = await authFetch(`${API_BASE}/gallery`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(item),
      signal: AbortSignal.timeout(25000),
    });
    if (res.ok) {
      const json = await res.json();
      created = json.data;
    }
  } catch (e) {
    // Resilient fallback without client console pollution
  }

  if (!created) return null;
  created = { ...created, isDynamic: true, createdAt: created.createdAt || new Date().toISOString() };

  try {
    // If this item was previously in deletedSet, remove from deletedSet so new upload shows
    const id = created._id || created.id;
    const title = (created.title || "").toLowerCase().trim();
    const src = (created.image || created.src || "").trim();
    const newDeletedList = [...deletedSet].filter((d) => d !== id && d !== title && d !== src);
    localStorage.setItem("ckf_deleted_gallery_ids", JSON.stringify(newDeletedList));

    const existing = JSON.parse(localStorage.getItem("ckf_gallery") || "[]");
    const updated = sortGalleryItemsLatestFirst(deduplicateGalleryItems([created, ...existing]));
    localStorage.setItem("ckf_gallery", JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent("ckf_gallery_updated", { detail: created }));
  } catch (err) {}

  return created;
}

export async function deleteGalleryAPI(id, title = "", src = "") {
  try {
    const res = await authFetch(`${API_BASE}/gallery/${encodeURIComponent(id)}`, { method: 'DELETE', signal: AbortSignal.timeout(12000) });
    if (!res.ok) return { success: false };
  } catch (e) {
    return { success: false };
  }

  try {
    // Permanently remember deleted tombstone IDs & titles
    const deletedList = JSON.parse(localStorage.getItem("ckf_deleted_gallery_ids") || "[]");
    const normTitle = (title || "").toLowerCase().trim();
    const normSrc = (src || "").trim();

    if (id) deletedList.push(id);
    if (normTitle) deletedList.push(normTitle);
    if (normSrc) deletedList.push(normSrc);

    localStorage.setItem("ckf_deleted_gallery_ids", JSON.stringify(Array.from(new Set(deletedList))));

    // Remove from local active gallery
    const existing = JSON.parse(localStorage.getItem("ckf_gallery") || "[]");
    const updated = existing.filter((g) => {
      const gId = g._id || g.id;
      const gTitle = (g.title || "").toLowerCase().trim();
      const gSrc = (g.image || g.src || "").trim();
      return gId !== id && gTitle !== normTitle && (!normSrc || gSrc !== normSrc);
    });

    localStorage.setItem("ckf_gallery", JSON.stringify(updated));
    window.dispatchEvent(
      new CustomEvent("ckf_gallery_updated", { detail: { deletedId: id, deletedTitle: title } })
    );
  } catch (err) {}

  return { success: true };
}

/* ==================================================================
   Contact Inquiries API
================================================================== */
export async function getContactsAPI() {
  try {
    const res = await authFetch(`${API_BASE}/contact`, { signal: AbortSignal.timeout(15000) });
    if (res.ok) {
      const json = await res.json();
      return Array.isArray(json.data) ? json.data : null;
    }
  } catch (e) {}
  return null;
}

export async function updateContactStatusAPI(id, status, replyNotes) {
  try {
    const res = await authFetch(`${API_BASE}/contact/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, replyNotes }),
      signal: AbortSignal.timeout(12000),
    });
    if (res.ok) return await res.json();
  } catch (e) {}
  return { success: false };
}

/* ==================================================================
   Database Backup API
================================================================== */
export async function downloadDatabaseBackupAPI() {
  try {
    const res = await authFetch(`${API_BASE}/backup/download`);
    if (res.ok) {
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ckf-db-backup-${new Date().toISOString().slice(0, 10)}.enc.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      return { success: true };
    }
  } catch (e) {}
  return { success: false };
}

/* ==================================================================
   Razorpay Payment Gateway API (Backend-Controlled)
================================================================== */

/**
 * Fetch Razorpay public configuration from backend
 */
export async function getPaymentConfigAPI() {
  try {
    const res = await fetch(`${API_BASE}/payment/config`, {
      signal: AbortSignal.timeout(30000),
    });
    if (res.ok) {
      return await res.json();
    }
  } catch (e) {}
  return {
    success: false,
    enabled: false,
    keyId: import.meta.env.VITE_RAZORPAY_KEY_ID || '',
  };
}

/**
 * Securely create a Razorpay order on backend
 */
export async function createPaymentOrderAPI(payload) {
  const res = await authFetch(`${API_BASE}/payment/create-order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(35000),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || 'Failed to initialize payment order');
  }
  return data;
}

/**
 * Verify Razorpay payment signature & issue official receipt
 */
export async function verifyPaymentAPI(payload) {
  const res = await authFetch(`${API_BASE}/payment/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(35000),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || 'Payment verification failed');
  }
  return data;
}

/**
 * Check Razorpay's authoritative order payment state after Checkout closes
 */
export async function getPaymentStatusAPI(payload) {
  const res = await authFetch(`${API_BASE}/payment/status`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15000),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || 'Unable to check payment status');
  }
  return data;
}



