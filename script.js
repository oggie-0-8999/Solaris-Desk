import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  getDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// ==================== YOUR FIREBASE CONFIGURATION ====================
const firebaseConfig = {
  apiKey: "AIzaSyDw1ujqC-ZWZZPPBDzJBXj4WO2kC9kCF54",
  authDomain: "solaris-desk-4e596.firebaseapp.com",
  projectId: "solaris-desk-4e596",
  storageBucket: "solaris-desk-4e596.firebasestorage.app",
  messagingSenderId: "315935568539",
  appId: "1:315935568539:web:55e742b0b2072fdb7dcc3e"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// ==================== STATE & DEMO KEYS ====================
const DEMO_SESSION_KEY = 'solaris_it_demo_session_v1';
const DEMO_TICKETS_PREFIX = 'solaris_it_demo_tickets_';

let currentUser = null;
let liveTickets = [];
let unsubscribeTickets = null;

// ==================== SAMPLE DATA FOR DEMO MODE ====================
function createDefaultDemoTickets() {
  return [
    {
      id: 'TKT-4101',
      requester: 'Prof. Elena Cruz',
      location: 'Computer Lab 2 - Station 04',
      category: 'Hardware',
      urgency: 'Critical',
      problem: 'Workstation desktop will not start; power button unresponsive after power fluctuation.',
      status: 'In Progress',
      assignee: 'Marcus Vance',
      createdAt: 'Today, 08:45 AM'
    },
    {
      id: 'TKT-4102',
      requester: 'Devon Reyes',
      location: 'Admin Office - Desk 2',
      category: 'Network',
      urgency: 'High',
      problem: 'Ethernet port dropping packets intermittently; cannot connect to local file server.',
      status: 'Open',
      assignee: 'Unassigned',
      createdAt: 'Today, 09:20 AM'
    },
    {
      id: 'TKT-4103',
      requester: 'Hannah Lim',
      location: 'Faculty Room B',
      category: 'Software',
      urgency: 'Medium',
      problem: 'IDE compiler throws license validation error on startup.',
      status: 'Solved',
      assignee: 'Demo',
      createdAt: 'Yesterday, 04:15 PM'
    }
  ];
}

// ==================== INITIALIZATION & AUTH LISTENER ====================
document.addEventListener('DOMContentLoaded', () => {
  // 1. Check if an isolated Demo session is active in this tab
  const demoRaw = sessionStorage.getItem(DEMO_SESSION_KEY);
  if (demoRaw) {
    currentUser = JSON.parse(demoRaw);
    showDashboardUI(currentUser);
    loadDemoTickets();
    return;
  }

  // 2. Otherwise listen to real Firebase Auth state
  onAuthStateChanged(auth, async (fbUser) => {
    if (sessionStorage.getItem(DEMO_SESSION_KEY)) return;

    if (fbUser) {
      let role = 'IT Support Specialist';
      try {
        const userSnap = await getDoc(doc(db, 'users', fbUser.uid));
        if (userSnap.exists() && userSnap.data().role) {
          role = userSnap.data().role;
        }
      } catch (err) {
        console.warn('Could not fetch user profile role:', err);
      }

      currentUser = {
        uid: fbUser.uid,
        name: fbUser.displayName || fbUser.email.split('@')[0],
        role,
        email: fbUser.email,
        isDemo: false
      };

      showDashboardUI(currentUser);
      subscribeToFirestoreTickets();
    } else {
      currentUser = null;
      if (unsubscribeTickets) {
        unsubscribeTickets();
        unsubscribeTickets = null;
      }
      showAuthUI();
    }
  });
});

// ==================== UI VIEW SWITCHERS ====================
function showDashboardUI(user) {
  document.getElementById('user-display-name').textContent = user.name;
  document.getElementById('user-display-role').textContent = user.role;
  document.getElementById('user-avatar').textContent = user.name.charAt(0).toUpperCase();

  document.getElementById('auth-view').classList.add('hidden');
  document.getElementById('dashboard-view').classList.remove('hidden');
}

function showAuthUI() {
  document.getElementById('dashboard-view').classList.add('hidden');
  document.getElementById('auth-view').classList.remove('hidden');
}

function showToast(message) {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(20px)';
    toast.style.transition = '0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 3200);
}

// ==================== AUTH ACTIONS (FIREBASE + DEMO) ====================
window.switchAuthMode = function (mode) {
  const loginForm = document.getElementById('login-form');
  const signupForm = document.getElementById('signup-form');
  const tabLogin = document.getElementById('tab-login');
  const tabSignup = document.getElementById('tab-signup');
  const indicator = document.getElementById('tab-indicator');

  if (mode === 'login') {
    loginForm.classList.add('active');
    signupForm.classList.remove('active');
    tabLogin.classList.add('active');
    tabSignup.classList.remove('active');
    indicator.style.transform = 'translateX(0%)';
  } else {
    signupForm.classList.add('active');
    loginForm.classList.remove('active');
    tabSignup.classList.add('active');
    tabLogin.classList.remove('active');
    indicator.style.transform = 'translateX(100%)';
  }
};

window.handleSignup = async function (event) {
  event.preventDefault();
  const name = document.getElementById('signup-name').value.trim();
  const role = document.getElementById('signup-role').value;
  const email = document.getElementById('signup-email').value.trim();
  const password = document.getElementById('signup-password').value;

  try {
    sessionStorage.removeItem(DEMO_SESSION_KEY);
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    await updateProfile(cred.user, { displayName: name });
    await setDoc(doc(db, 'users', cred.user.uid), {
      name,
      role,
      email,
      createdAt: serverTimestamp()
    });
    showToast(`🔥 Welcome aboard, ${name}!`);
  } catch (error) {
    showToast(`❌ ${formatFirebaseError(error.code)}`);
  }
};

window.handleLogin = async function (event) {
  event.preventDefault();
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;

  try {
    sessionStorage.removeItem(DEMO_SESSION_KEY);
    await signInWithEmailAndPassword(auth, email, password);
    showToast('⚡ Signed in to Solaris Desk');
  } catch (error) {
    showToast(`❌ ${formatFirebaseError(error.code)}`);
  }
};

window.loginAsDemo = function () {
  const demoInstanceId = `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  const demoUser = {
    name: 'Demo',
    role: 'Demo Technician (Temporary)',
    email: 'demo@solaris-it.local',
    isDemo: true,
    demoInstanceId
  };

  sessionStorage.setItem(DEMO_SESSION_KEY, JSON.stringify(demoUser));
  sessionStorage.setItem(
    DEMO_TICKETS_PREFIX + demoInstanceId,
    JSON.stringify(createDefaultDemoTickets())
  );

  currentUser = demoUser;
  showDashboardUI(demoUser);
  loadDemoTickets();
  showToast('⚡ Isolated Demo Session Started (Resets on Logout)');
};

window.handleLogout = async function () {
  if (currentUser && currentUser.isDemo) {
    sessionStorage.removeItem(DEMO_TICKETS_PREFIX + currentUser.demoInstanceId);
    sessionStorage.removeItem(DEMO_SESSION_KEY);
    currentUser = null;
    liveTickets = [];
    showAuthUI();
    showToast('Logged out — Demo data cleared.');
  } else {
    await signOut(auth);
    showToast('Logged out safely.');
  }
};

function formatFirebaseError(code) {
  const map = {
    'auth/email-already-in-use': 'That email is already registered.',
    'auth/invalid-email': 'Please enter a valid email address.',
    'auth/weak-password': 'Password should be at least 6 characters.',
    'auth/invalid-credential': 'Incorrect email or password.',
    'auth/user-not-found': 'No account found with that email.',
    'auth/wrong-password': 'Incorrect password.'
  };
  return map[code] || code || 'Authentication error.';
}

// ==================== TICKET DATA SYNC (FIRESTORE vs DEMO) ====================
function loadDemoTickets() {
  const key = DEMO_TICKETS_PREFIX + currentUser.demoInstanceId;
  liveTickets = JSON.parse(sessionStorage.getItem(key) || '[]');
  renderTickets();
}

function saveDemoTickets(tickets) {
  const key = DEMO_TICKETS_PREFIX + currentUser.demoInstanceId;
  sessionStorage.setItem(key, JSON.stringify(tickets));
  liveTickets = tickets;
  renderTickets();
}

function subscribeToFirestoreTickets() {
  if (unsubscribeTickets) unsubscribeTickets();
  const q = query(collection(db, 'tickets'), orderBy('createdMs', 'desc'));
  unsubscribeTickets = onSnapshot(q, (snapshot) => {
    liveTickets = snapshot.docs.map((docSnap) => ({
      docId: docSnap.id,
      ...docSnap.data()
    }));
    renderTickets();
  });
}

// ==================== TICKET CRUD OPERATIONS ====================
window.handleCreateTicket = async function (event) {
  event.preventDefault();
  const requester = document.getElementById('req-name').value.trim();
  const location = document.getElementById('req-location').value.trim();
  const category = document.getElementById('req-category').value;
  const urgency = document.getElementById('req-urgency').value;
  const problem = document.getElementById('req-problem').value.trim();
  const assigneeInput = document.getElementById('req-assignee').value.trim();

  const randomNum = Math.floor(4104 + Math.random() * 890);
  const now = new Date();
  const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const newTicket = {
    id: `TKT-${randomNum}`,
    requester,
    location,
    category,
    urgency,
    problem,
    status: assigneeInput ? 'In Progress' : 'Open',
    assignee: assigneeInput || 'Unassigned',
    createdAt: `Today, ${timeStr}`,
    createdMs: Date.now()
  };

  if (currentUser && currentUser.isDemo) {
    saveDemoTickets([newTicket, ...liveTickets]);
    event.target.reset();
    showToast(`🎫 Ticket ${newTicket.id} logged (Demo)`);
    return;
  }

  try {
    await addDoc(collection(db, 'tickets'), newTicket);
    event.target.reset();
    showToast(`🎫 Ticket ${newTicket.id} synced to cloud`);
  } catch (err) {
    showToast('❌ Failed to save ticket. Check Firestore permissions.');
  }
};

window.claimTicket = async function (ticketKey) {
  const techName = currentUser?.name || 'IT Technician';

  if (currentUser && currentUser.isDemo) {
    const updated = liveTickets.map((t) =>
      t.id === ticketKey
        ? { ...t, assignee: techName, status: t.status === 'Open' ? 'In Progress' : t.status }
        : t
    );
    saveDemoTickets(updated);
    showToast(`🛠️ ${techName} is now working on ${ticketKey}`);
    return;
  }

  const target = liveTickets.find((t) => t.docId === ticketKey);
  if (!target) return;
  await updateDoc(doc(db, 'tickets', ticketKey), {
    assignee: techName,
    status: target.status === 'Open' ? 'In Progress' : target.status
  });
  showToast(`🛠️ ${techName} assigned to ${target.id}`);
};

window.updateTicketStatus = async function (ticketKey, newStatus) {
  if (currentUser && currentUser.isDemo) {
    const updated = liveTickets.map((t) => {
      if (t.id !== ticketKey) return t;
      const assignee =
        newStatus === 'Solved' && t.assignee === 'Unassigned' ? currentUser.name : t.assignee;
      return { ...t, status: newStatus, assignee };
    });
    saveDemoTickets(updated);
    showToast(`✅ ${ticketKey} marked as ${newStatus}`);
    return;
  }

  const target = liveTickets.find((t) => t.docId === ticketKey);
  if (!target) return;
  const assignee =
    newStatus === 'Solved' && target.assignee === 'Unassigned' ? currentUser.name : target.assignee;

  await updateDoc(doc(db, 'tickets', ticketKey), { status: newStatus, assignee });
  showToast(`✅ ${target.id} marked as ${newStatus}`);
};

window.deleteTicket = async function (ticketKey) {
  if (currentUser && currentUser.isDemo) {
    saveDemoTickets(liveTickets.filter((t) => t.id !== ticketKey));
    showToast(`🗑️ Ticket ${ticketKey} removed`);
    return;
  }

  await deleteDoc(doc(db, 'tickets', ticketKey));
  showToast('🗑️ Ticket deleted');
};

// ==================== RENDERING & ANALYTICS ====================
function updateStats(tickets) {
  const total = tickets.length;
  const open = tickets.filter((t) => t.status === 'Open').length;
  const progress = tickets.filter((t) => t.status === 'In Progress').length;
  const solved = tickets.filter((t) => t.status === 'Solved').length;

  document.getElementById('stat-total').textContent = total;
  document.getElementById('stat-open').textContent = open;
  document.getElementById('stat-progress').textContent = progress;
  document.getElementById('stat-solved').textContent = solved;

  const pct = (count) => (total === 0 ? 0 : Math.round((count / total) * 100));
  document.getElementById('bar-open').style.width = `${pct(open)}%`;
  document.getElementById('bar-progress').style.width = `${pct(progress)}%`;
  document.getElementById('bar-solved').style.width = `${pct(solved)}%`;
}

window.renderTickets = function () {
  updateStats(liveTickets);

  const queryText = document.getElementById('search-input').value.toLowerCase().trim();
  const statusFilter = document.getElementById('filter-status').value;
  const urgencyFilter = document.getElementById('filter-urgency').value;

  const filtered = liveTickets.filter((t) => {
    const matchesStatus = statusFilter === 'ALL' || t.status === statusFilter;
    const matchesUrgency = urgencyFilter === 'ALL' || t.urgency === urgencyFilter;
    const matchesQuery =
      t.id.toLowerCase().includes(queryText) ||
      t.problem.toLowerCase().includes(queryText) ||
      t.requester.toLowerCase().includes(queryText) ||
      t.location.toLowerCase().includes(queryText) ||
      t.assignee.toLowerCase().includes(queryText);
    return matchesStatus && matchesUrgency && matchesQuery;
  });

  const listEl = document.getElementById('ticket-list');
  if (filtered.length === 0) {
    listEl.innerHTML = `
      <div class="empty-state glass-panel">
        <h3>No matching tickets found</h3>
        <p>Adjust your search filters or log a new IT support request on the left.</p>
      </div>
    `;
    return;
  }

  listEl.innerHTML = filtered
    .map((t, index) => {
      const key = currentUser?.isDemo ? t.id : t.docId;
      return `
      <article class="ticket-card glass-panel urgency-${t.urgency}" style="animation-delay: ${index * 0.05}s">
        <div class="ticket-top">
          <div class="ticket-id-group">
            <span class="ticket-code">${escapeHtml(t.id)}</span>
            <span class="chip chip-category">${escapeHtml(t.category)}</span>
            <span class="chip chip-urgency-${t.urgency}">${escapeHtml(t.urgency)}</span>
          </div>
          <span class="status-badge status-${t.status}">${escapeHtml(t.status)}</span>
        </div>

        <p class="ticket-problem">${escapeHtml(t.problem)}</p>

        <div class="ticket-meta">
          <span><strong>Requester:</strong> ${escapeHtml(t.requester)}</span>
          <span><strong>Station:</strong> ${escapeHtml(t.location)}</span>
          <span><strong>Assigned:</strong> ${escapeHtml(t.assignee)}</span>
          <span><strong>Logged:</strong> ${escapeHtml(t.createdAt)}</span>
        </div>

        <div class="ticket-actions">
          <div class="action-btns">
            <button class="btn-mini" onclick="claimTicket('${key}')">Assign to Me</button>
            ${
              t.status !== 'In Progress'
                ? `<button class="btn-mini" onclick="updateTicketStatus('${key}', 'In Progress')">Mark In Progress</button>`
                : ''
            }
            ${
              t.status !== 'Solved'
                ? `<button class="btn-mini solve" onclick="updateTicketStatus('${key}', 'Solved')">✓ Mark Solved</button>`
                : `<button class="btn-mini" onclick="updateTicketStatus('${key}', 'Open')">Reopen</button>`
            }
          </div>
          <button class="btn-mini delete" onclick="deleteTicket('${key}')">Delete</button>
        </div>
      </article>
    `;
    })
    .join('');
};

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}
