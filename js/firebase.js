import { FIREBASE_CONFIG } from "./config.js";
import { getState } from "./store.js";

let sdk = null;
let app = null;
let auth = null;
let db = null;
let currentUid = null;
let activeRoom = "";
let unsubs = [];

const crewState = {
  connected: false,
  room: "",
  members: [],
  feed: [],
  chat: [],
  error: null,
};

const listeners = new Set();

function notify() {
  listeners.forEach((fn) => fn({ ...crewState }));
}

export function subscribeCrew(fn) {
  listeners.add(fn);
  fn({ ...crewState });
  return () => listeners.delete(fn);
}

export function getCrewState() {
  return { ...crewState };
}

async function ensureSdk() {
  if (sdk) return sdk;
  const [appMod, authMod, fsMod] = await Promise.all([
    import("https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js"),
    import("https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js"),
    import("https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js"),
  ]);
  sdk = { appMod, authMod, fsMod };
  app = appMod.initializeApp(FIREBASE_CONFIG);
  auth = authMod.getAuth(app);
  db = fsMod.getFirestore(app);
  return sdk;
}

export async function ensureAuth() {
  const { authMod } = await ensureSdk();
  if (auth.currentUser) {
    currentUid = auth.currentUser.uid;
    return currentUid;
  }
  const cred = await authMod.signInAnonymously(auth);
  currentUid = cred.user.uid;
  return currentUid;
}

export function disconnectCrew() {
  unsubs.forEach((u) => {
    try { u(); } catch {}
  });
  unsubs = [];
  activeRoom = "";
  crewState.connected = false;
  crewState.room = "";
  crewState.members = [];
  crewState.feed = [];
  crewState.chat = [];
  crewState.error = null;
  notify();
}

export async function connectCrew(roomCode) {
  const cleanRoom = String(roomCode || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
  if (!cleanRoom) {
    disconnectCrew();
    return null;
  }
  if (activeRoom === cleanRoom && crewState.connected) {
    return crewState;
  }

  disconnectCrew();
  try {
    const uid = await ensureAuth();
    const { fsMod } = await ensureSdk();
    activeRoom = cleanRoom;
    crewState.room = cleanRoom;
    crewState.connected = true;
    crewState.error = null;

    await syncMyPresence();

    const membersCol = fsMod.collection(db, "crews", cleanRoom, "members");
    const feedQ = fsMod.query(
      fsMod.collection(db, "crews", cleanRoom, "feed"),
      fsMod.orderBy("createdAt", "desc"),
      fsMod.limit(20)
    );
    const chatQ = fsMod.query(
      fsMod.collection(db, "crews", cleanRoom, "chat"),
      fsMod.orderBy("createdAt", "desc"),
      fsMod.limit(35)
    );

    unsubs.push(
      fsMod.onSnapshot(membersCol, (snap) => {
        crewState.members = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        notify();
      }),
      fsMod.onSnapshot(feedQ, (snap) => {
        crewState.feed = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        notify();
      }),
      fsMod.onSnapshot(chatQ, (snap) => {
        crewState.chat = snap.docs.map((d) => ({ id: d.id, ...d.data() })).reverse();
        notify();
      })
    );

    notify();
    return { uid, room: cleanRoom };
  } catch (err) {
    crewState.connected = false;
    crewState.error = err.message;
    notify();
    throw err;
  }
}

export async function syncMyPresence() {
  if (!activeRoom || !db) return;
  const uid = await ensureAuth();
  const { fsMod } = await ensureSdk();
  const st = getState();
  const ref = fsMod.doc(db, "crews", activeRoom, "members", uid);
  await fsMod.setDoc(
    ref,
    {
      name: st.profile.name || "Athlète",
      gym: st.profile.gym || "Salle",
      inGym: Boolean(st.crew.inGym),
      schedule: st.crew.schedule || {},
      updatedAt: Date.now(),
    },
    { merge: true }
  );
}

export async function postToCrewFeed(entry) {
  if (!activeRoom || !db) throw new Error("Rejoins un Crew pour publier.");
  const uid = await ensureAuth();
  const { fsMod } = await ensureSdk();
  const st = getState();
  await fsMod.addDoc(fsMod.collection(db, "crews", activeRoom, "feed"), {
    uid,
    author: st.profile.name || "Athlète",
    gym: st.profile.gym || "",
    ...entry,
    reactions: { fire: 0, muscle: 0 },
    createdAt: Date.now(),
  });
}

export async function sendCrewChat(text) {
  const clean = String(text || "").trim();
  if (!clean) return;
  if (!activeRoom || !db) throw new Error("Rejoins un Crew pour discuter.");
  const uid = await ensureAuth();
  const { fsMod } = await ensureSdk();
  const st = getState();
  await fsMod.addDoc(fsMod.collection(db, "crews", activeRoom, "chat"), {
    uid,
    author: st.profile.name || "Athlète",
    text: clean.slice(0, 500),
    createdAt: Date.now(),
  });
}

export async function testFirebaseConnection() {
  const uid = await ensureAuth();
  const room = (getState().crew?.code || "").trim().toUpperCase();
  if (room) {
    await connectCrew(room);
    return {
      ok: true,
      uid: uid.slice(0, 8) + "...",
      mode: `Crew connecté (${room})`,
      membersCount: crewState.members.length,
    };
  }
  return {
    ok: true,
    uid: uid.slice(0, 8) + "...",
    mode: "Auth prête (Mode Solo actif)",
    membersCount: 0,
  };
}

export function getCurrentUid() {
  return currentUid;
}
