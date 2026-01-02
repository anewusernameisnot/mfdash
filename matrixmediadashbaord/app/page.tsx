"use client";

import { createClient } from "@supabase/supabase-js";
import React, { useEffect, useMemo, useRef, useState } from "react";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

function usernameToEmail(username: string) {
  return `${username.toLowerCase()}@matrix.team`;
}

type Profile = { id: string; username: string; role: "user" | "admin" };
type Note = {
  id: string; owner: string; title: string; body: string; color: string;
  x: number; y: number; created_at: string; updated_at: string;
};
type Attachment = { id: string; note_id: string; path: string; file_name: string; size: number|null; content_type: string|null };
type Task = { id: string; owner: string; title: string; status: "backlog"|"doing"|"blocked"|"done"; tag: "build"|"code"|"media"|"general"; created_at: string };

const COLORS: Record<string, string> = {
  green: "rgba(25,255,122,.10)",
  blue: "rgba(80,180,255,.12)",
  amber: "rgba(255,190,70,.12)",
  red: "rgba(255,90,90,.12)",
};

function Boot({ onDone }: { onDone: () => void }) {
  const lines = useMemo(
    () => [
      "matrix_team_dashboard.exe",
      "Launching on secured field laptop…",
      "Loading: auth.dll … OK",
      "Loading: workspace.dll … OK",
      "Loading: tasks.dll … OK",
      "Loading: realtime.dll … OK",
      "Loading: drawing.dll … OK",
      "READY."
    ],
    []
  );
  const [i, setI] = useState(0);
  const [dots, setDots] = useState("");

  useEffect(() => {
    const t1 = setInterval(() => setDots((d) => (d.length >= 3 ? "" : d + ".")), 260);
    const t2 = setInterval(() => setI((x) => Math.min(lines.length, x + 1)), 420);
    const done = setTimeout(() => onDone(), 420 * (lines.length + 2));
    return () => { clearInterval(t1); clearInterval(t2); clearTimeout(done); };
  }, [lines.length, onDone]);

  return (
    <div className="scanlines">
      <div className="container glow" style={{ paddingTop: 34, maxWidth: 820 }}>
        <div style={{ border: "1px solid var(--line)", borderRadius: 16, padding: 16, background: "var(--panel)" }}>
          <div style={{ color: "var(--green)", marginBottom: 10 }}>MATRIX TEAM DASHBOARD</div>
          <pre style={{ margin: 0, whiteSpace: "pre-wrap", lineHeight: 1.35 }}>
            {lines.slice(0, i).join("\n")}
            {i < lines.length ? "\n" + "loading" + dots : ""}
          </pre>
        </div>
      </div>
    </div>
  );
}

function Login() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState("");

  async function ensureProfile(userId: string, username: string) {
    const { data: existing } = await supabase.from("profiles").select("id").eq("id", userId).maybeSingle();
    if (!existing) await supabase.from("profiles").insert({ id: userId, username, role: "user" });
  }

  async function doLogin() {
    setStatus("Authenticating…");
    const email = usernameToEmail(username.trim());
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return setStatus("Error: " + error.message);
    if (data.user?.id) await ensureProfile(data.user.id, username.trim().toLowerCase());
    setStatus("OK");
  }

  async function doSignup() {
    setStatus("Creating identity…");
    const u = username.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(u)) return setStatus("Username must be 3-20 chars: a-z 0-9 _");
    const email = usernameToEmail(u);
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) return setStatus("Error: " + error.message);
    if (data.user?.id) await ensureProfile(data.user.id, u);
    setStatus("Created. (If email confirmations are enabled in Supabase, disable them for this workflow.)");
  }

  return (
    <div className="scanlines">
      <div className="container glow" style={{ paddingTop: 26, maxWidth: 620 }}>
        <div className="topbar">
          <div>
            <div style={{ color: "var(--green)" }}>Matrix Team Dashboard</div>
            <div className="small" style={{ marginTop: 6 }}>Username + password (email hidden internally).</div>
          </div>
          <div className="badge">{mode === "login" ? "ACCESS" : "ENROLL"}</div>
        </div>

        <div style={{ marginTop: 12, padding: 14, border: "1px solid var(--line)", borderRadius: 14, background: "var(--panel)" }}>
          <div style={{ display: "grid", gap: 10 }}>
            <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="username" />
            <input value={password} onChange={(e) => setPassword(e.target.value)} placeholder="password" type="password" />
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              {mode === "login" ? <button onClick={doLogin}>Login</button> : <button onClick={doSignup}>Create account</button>}
              <button onClick={() => setMode(mode === "login" ? "signup" : "login")}>Switch to {mode === "login" ? "signup" : "login"}</button>
            </div>
            <div className="small">{status}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function DrawPanel({ teamKey }: { teamKey: string }) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tool, setTool] = useState<"pen"|"eraser">("pen");
  const [color, setColor] = useState("#19ff7a");
  const [size, setSize] = useState(4);
  const [drawing, setDrawing] = useState(false);
  const [status, setStatus] = useState("");

  const undoRef = useRef<string[]>([]);
  const redoRef = useRef<string[]>([]);

  function resizeToParent() {
    const c = canvasRef.current;
    const w = wrapRef.current;
    if (!c || !w) return;
    const prev = c.toDataURL("image/png");
    const rect = w.getBoundingClientRect();
    c.width = Math.max(300, Math.floor(rect.width));
    c.height = Math.max(300, Math.floor(rect.height));
    const img = new Image();
    img.onload = () => c.getContext("2d")?.drawImage(img, 0, 0);
    img.src = prev;
  }

  function saveState() {
    const c = canvasRef.current;
    if (!c) return;
    undoRef.current.push(c.toDataURL("image/png"));
    redoRef.current = [];
  }

  function restoreFrom(dataUrl?: string) {
    const c = canvasRef.current;
    if (!c || !dataUrl) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const img = new Image();
    img.onload = () => { ctx.clearRect(0,0,c.width,c.height); ctx.drawImage(img,0,0); };
    img.src = dataUrl;
  }

  function undo() {
    const c = canvasRef.current;
    if (!c) return;
    const cur = c.toDataURL("image/png");
    const prev = undoRef.current.pop();
    if (!prev) return;
    redoRef.current.push(cur);
    restoreFrom(prev);
  }

  function redo() {
    const c = canvasRef.current;
    if (!c) return;
    const cur = c.toDataURL("image/png");
    const next = redoRef.current.pop();
    if (!next) return;
    undoRef.current.push(cur);
    restoreFrom(next);
  }

  function clear() {
    const c = canvasRef.current;
    if (!c) return;
    saveState();
    c.getContext("2d")?.clearRect(0,0,c.width,c.height);
  }

  function getPos(e: PointerEvent) {
    const c = canvasRef.current!;
    const r = c.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function drawLine(from: {x:number;y:number}, to: {x:number;y:number}) {
    const c = canvasRef.current!;
    const ctx = c.getContext("2d")!;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = size;

    if (tool === "eraser") {
      ctx.globalCompositeOperation = "destination-out";
      ctx.strokeStyle = "rgba(0,0,0,1)";
    } else {
      ctx.globalCompositeOperation = "source-over";
      ctx.strokeStyle = color;
    }

    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
  }

  useEffect(() => {
    resizeToParent();
    const onResize = () => resizeToParent();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    let last = { x: 0, y: 0 };

    const down = (e: PointerEvent) => { c.setPointerCapture(e.pointerId); saveState(); setDrawing(true); last = getPos(e); };
    const move = (e: PointerEvent) => { if (!drawing) return; const p = getPos(e); drawLine(last, p); last = p; };
    const up = () => setDrawing(false);

    c.addEventListener("pointerdown", down);
    c.addEventListener("pointermove", move);
    c.addEventListener("pointerup", up);
    c.addEventListener("pointercancel", up);

    return () => {
      c.removeEventListener("pointerdown", down);
      c.removeEventListener("pointermove", move);
      c.removeEventListener("pointerup", up);
      c.removeEventListener("pointercancel", up);
    };
  }, [drawing, tool, color, size]);

  async function savePNG() {
    const c = canvasRef.current;
    if (!c) return;
    setStatus("Saving…");
    const blob: Blob | null = await new Promise((resolve) => c.toBlob(resolve, "image/png"));
    if (!blob) return setStatus("Failed to encode PNG.");

    const { data: s } = await supabase.auth.getSession();
    const uid = s.session?.user.id;
    if (!uid) return setStatus("Not logged in.");

    const path = `drawings/${teamKey}/${new Date().toISOString().slice(0,10)}/${Date.now()}.png`;
    const { error } = await supabase.storage.from("workspace").upload(path, blob, {
      contentType: "image/png",
      upsert: false,
    });
    if (error) return setStatus("Save error: " + error.message);
    setStatus("Saved PNG to Storage.");
  }

  async function loadLatest() {
    setStatus("Loading latest…");
    const { data, error } = await supabase.storage.from("workspace").list(`drawings/${teamKey}`, {
      limit: 100,
      sortBy: { column: "created_at", order: "desc" },
    });
    if (error) return setStatus("List error: " + error.message);
    if (!data || data.length === 0) return setStatus("No saved drawings yet.");

    // pick newest folder/file crudely: just take first item; Storage list is not always hierarchical
    // We'll attempt to find first .png recursively-ish by listing deeper if needed.
    const first = data.find((x) => x.name.endsWith(".png"));
    if (!first) return setStatus("No PNG found in top folder (save again once).");

    const fullPath = `drawings/${teamKey}/${first.name}`;
    const signed = await supabase.storage.from("workspace").createSignedUrl(fullPath, 60 * 10); // signed URLs [web:187]
    if (signed.error) return setStatus("Signed URL error: " + signed.error.message);

    const img = new Image();
    img.onload = () => {
      const c = canvasRef.current!;
      const ctx = c.getContext("2d")!;
      ctx.clearRect(0,0,c.width,c.height);
      ctx.drawImage(img, 0, 0);
      setStatus("Loaded.");
    };
    img.src = signed.data.signedUrl;
  }

  return (
    <div className="board" style={{ position: "relative" }} ref={wrapRef}>
      <div style={{
        position:"absolute", top:10, left:10, display:"flex", gap:8, flexWrap:"wrap",
        background:"var(--panel)", border:"1px solid var(--line)",
        borderRadius:12, padding:10, zIndex:20
      }}>
        <button onClick={() => setTool("pen")} style={{ borderColor: tool==="pen" ? "var(--green)" : undefined }}>Pen</button>
        <button onClick={() => setTool("eraser")} style={{ borderColor: tool==="eraser" ? "var(--green)" : undefined }}>Eraser</button>
        <input type="color" value={color} onChange={(e)=>setColor(e.target.value)} title="Color" />
        <input type="number" min={1} max={30} value={size} onChange={(e)=>setSize(Number(e.target.value))} style={{ width: 90 }} title="Size" />
        <button onClick={undo}>Undo</button>
        <button onClick={redo}>Redo</button>
        <button onClick={clear}>Clear</button>
        <button onClick={savePNG}>Save PNG</button>
        <button onClick={loadLatest}>Load latest</button>
        <span className="badge">{status || "—"}</span>
      </div>

      <canvas ref={canvasRef} style={{ position:"absolute", inset:0, width:"100%", height:"100%", zIndex:10 }} />
    </div>
  );
}

export default function Page() {
  const [bootDone, setBootDone] = useState(false);
  const [sessionReady, setSessionReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);

  const [profile, setProfile] = useState<Profile | null>(null);
  const [tab, setTab] = useState<"board"|"tasks"|"draw"|"wrap">("board");
  const [theme, setTheme] = useState<"dark"|"light">("dark");

  const [status, setStatus] = useState("");
  const [notes, setNotes] = useState<Note[]>([]);
  const [attachments, setAttachments] = useState<Record<string, Attachment[]>>({});
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null);

  const [tasks, setTasks] = useState<Task[]>([]);
  const [newTaskTitle, setNewTaskTitle] = useState("");

  const [onlineUsers, setOnlineUsers] = useState<string[]>([]);
  const presenceChannelRef = useRef<any>(null);

  const teamKey = "whole_team_board";

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("mtd_theme", theme);
  }, [theme]);

  useEffect(() => {
    const saved = localStorage.getItem("mtd_theme");
    if (saved === "light" || saved === "dark") setTheme(saved);
  }, []);

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSignedIn(!!data.session);
      setSessionReady(true);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setSignedIn(!!session);
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!signedIn) return;
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      const uid = s.session?.user.id;
      if (!uid) return;

      const { data: p } = await supabase.from("profiles").select("id,username,role").eq("id", uid).single();
      setProfile(p as Profile);

      await refreshAll();

      // Realtime presence: who’s online
      // Presence handlers: sync/join/leave and presenceState() [web:257]
      const channel = supabase.channel("team-online", {
        config: { presence: { key: (p as any)?.username || uid } },
      });

      channel
        .on("presence", { event: "sync" }, () => {
          const state = channel.presenceState();
          const keys = Object.keys(state);
          setOnlineUsers(keys);
        })
        .on("presence", { event: "join" }, () => {
          const state = channel.presenceState();
          setOnlineUsers(Object.keys(state));
        })
        .on("presence", { event: "leave" }, () => {
          const state = channel.presenceState();
          setOnlineUsers(Object.keys(state));
        });

      await channel.subscribe(async (st: any) => {
        if (st === "SUBSCRIBED") {
          await channel.track({ online_at: new Date().toISOString() });
        }
      });

      presenceChannelRef.current = channel;
    })();

    return () => {
      if (presenceChannelRef.current) {
        presenceChannelRef.current.unsubscribe();
        presenceChannelRef.current = null;
      }
    };
  }, [signedIn]);

  async function refreshAll() {
    setStatus("Syncing…");
    // Notes
    const { data: n, error: ne } = await supabase.from("notes").select("*").order("created_at", { ascending: false });
    if (ne) return setStatus("Error: " + ne.message);
    setNotes((n || []) as Note[]);

    // Attachments
    const ids = (n || []).map((x: any) => x.id);
    if (ids.length) {
      const { data: a } = await supabase.from("attachments").select("*").in("note_id", ids);
      const map: Record<string, Attachment[]> = {};
      (a || []).forEach((att: any) => {
        map[att.note_id] = map[att.note_id] || [];
        map[att.note_id].push(att as Attachment);
      });
      setAttachments(map);
    } else setAttachments({});

    // Tasks
    const { data: t, error: te } = await supabase.from("tasks").select("*").order("created_at", { ascending: false });
    if (te) return setStatus("Tasks error: " + te.message);
    setTasks((t || []) as Task[]);

    setStatus("OK");
  }

  async function signOut() {
    await supabase.auth.signOut();
    location.reload();
  }

  // ---- Sticky notes
  async function createNote() {
    const { data: s } = await supabase.auth.getSession();
    const uid = s.session?.user.id;
    if (!uid) return;

    const payload = {
      owner: uid,
      title: "New note",
      body: "Drop links, build notes, code notes…",
      color: "green",
      x: 80 + Math.floor(Math.random() * 240),
      y: 80 + Math.floor(Math.random() * 180),
    };

    const { error } = await supabase.from("notes").insert(payload);
    if (error) return setStatus("Error: " + error.message);
    await refreshAll();
  }

  async function updateNote(id: string, patch: Partial<Note>) {
    const { error } = await supabase.from("notes").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id);
    if (error) setStatus("Error: " + error.message);
  }

  async function deleteNote(id: string) {
    const ok = confirm("Delete this note?");
    if (!ok) return;
    const { error } = await supabase.from("notes").delete().eq("id", id);
    if (error) return setStatus("Error: " + error.message);
    await refreshAll();
  }

  function onMouseDown(e: React.MouseEvent, id: string) {
    const target = e.currentTarget as HTMLElement;
    const rect = target.getBoundingClientRect();
    drag.current = { id, dx: e.clientX - rect.left, dy: e.clientY - rect.top };
  }
  async function onMouseMove(e: React.MouseEvent) {
    if (!drag.current) return;
    const { id, dx, dy } = drag.current;
    const board = document.getElementById("board")!;
    const br = board.getBoundingClientRect();
    const x = Math.max(0, Math.min(Math.floor(e.clientX - br.left - dx), br.width - 280));
    const y = Math.max(0, Math.min(Math.floor(e.clientY - br.top - dy), br.height - 120));
    setNotes((prev) => prev.map((n) => (n.id === id ? { ...n, x, y } : n)));
  }
  async function onMouseUp() {
    if (!drag.current) return;
    const { id } = drag.current;
    drag.current = null;
    const n = notes.find((x) => x.id === id);
    if (n) await updateNote(id, { x: n.x, y: n.y });
  }

  async function uploadFiles(noteId: string, files: FileList | null) {
    if (!files || files.length === 0) return;
    setStatus("Uploading…");

    const { data: s } = await supabase.auth.getSession();
    const uid = s.session?.user.id;
    if (!uid) return;

    for (const f of Array.from(files)) {
      const safeName = f.name.replace(/[^\w.\-]+/g, "_");
      const path = `attachments/${uid}/${noteId}/${Date.now()}-${safeName}`;

      const { error: upErr } = await supabase.storage.from("workspace").upload(path, f, {
        contentType: f.type,
        upsert: false,
      });
      if (upErr) setStatus("Upload error: " + upErr.message);

      const { error: insErr } = await supabase.from("attachments").insert({
        note_id: noteId,
        owner: uid,
        bucket: "workspace",
        path,
        file_name: f.name,
        content_type: f.type || null,
        size: f.size,
      });
      if (insErr) setStatus("DB error: " + insErr.message);
    }

    await refreshAll();
    setStatus("Upload done.");
  }

  async function openAttachment(path: string) {
    // createSignedUrl API [web:187]
    const { data, error } = await supabase.storage.from("workspace").createSignedUrl(path, 60 * 10);
    if (error) return setStatus("Signed URL error: " + error.message);
    window.open(data.signedUrl, "_blank");
  }

  // ---- Tasks / Kanban
  async function createTask() {
    const title = newTaskTitle.trim();
    if (!title) return;

    const { data: s } = await supabase.auth.getSession();
    const uid = s.session?.user.id;
    if (!uid) return;

    const { error } = await supabase.from("tasks").insert({
      owner: uid,
      title,
      status: "backlog",
      tag: "general",
    });
    if (error) return setStatus("Task error: " + error.message);

    setNewTaskTitle("");
    await refreshAll();
  }

  async function setTaskStatus(id: string, status: Task["status"]) {
    const { error } = await supabase.from("tasks").update({ status }).eq("id", id);
    if (error) return setStatus("Task move error: " + error.message);
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, status } : t)));
  }

  // ---- Monthly wrap (simple, portfolio-friendly)
  const wrap = useMemo(() => {
    const now = new Date();
    const month = now.toISOString().slice(0, 7); // YYYY-MM
    const monthNotes = notes.filter(n => (n.created_at || "").startsWith(month));
    const monthTasks = tasks.filter(t => (t.created_at || "").startsWith(month));

    const done = monthTasks.filter(t => t.status === "done").length;
    const blocked = monthTasks.filter(t => t.status === "blocked").length;
    const uploaded = Object.values(attachments).reduce((acc, arr) => acc + arr.length, 0);

    return { month, notes: monthNotes.length, tasks: monthTasks.length, done, blocked, uploaded };
  }, [notes, tasks, attachments]);

  if (!bootDone) return <Boot onDone={() => setBootDone(true)} />;
  if (!sessionReady) return <div className="scanlines container glow">Loading session…</div>;
  if (!signedIn) return <Login />;

  return (
    <div className="scanlines">
      <div className="container glow">
        <div className="topbar">
          <div>
            <div style={{ color: "var(--green)" }}>Matrix Team Dashboard</div>
            <div className="small" style={{ marginTop: 6 }}>
              Status: {status || "—"} | Online: {onlineUsers.length} (Presence)
            </div>
          </div>

          <div style={{ display:"flex", gap:10, flexWrap:"wrap", alignItems:"center" }}>
            <span className="badge">@{profile?.username || "user"}</span>
            <span className="badge">{(profile?.role || "user").toUpperCase()}</span>
            <span className="badge">Online: {onlineUsers.slice(0,3).join(", ")}{onlineUsers.length>3 ? "…" : ""}</span>

            <button onClick={() => setTab("board")}>Board</button>
            <button onClick={() => setTab("tasks")}>Kanban</button>
            <button onClick={() => setTab("draw")}>Draw</button>
            <button onClick={() => setTab("wrap")}>Monthly Wrap</button>

            <button onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
              Theme: {theme}
            </button>

            <button onClick={refreshAll}>Sync</button>
            <button onClick={signOut}>Logout</button>
          </div>
        </div>

        {tab === "board" && (
          <>
            <div style={{ marginTop: 10, display:"flex", gap:10, flexWrap:"wrap" }}>
              <button onClick={createNote}>+ New sticky</button>
              <span className="badge">Upload files into notes for build/photos/code docs</span>
            </div>

            <div
              id="board"
              className="board"
              onMouseMove={onMouseMove}
              onMouseUp={onMouseUp}
              onMouseLeave={onMouseUp}
            >
              {notes.map((n) => (
                <div
                  key={n.id}
                  className="note"
                  style={{ left: n.x, top: n.y, background: `linear-gradient(180deg, ${COLORS[n.color] || COLORS.green}, var(--card))` }}
                >
                  <div className="noteHeader" onMouseDown={(e) => onMouseDown(e, n.id)} style={{ cursor: "grab" }}>
                    <input
                      className="noteTitle"
                      value={n.title}
                      onChange={(e) => setNotes((prev) => prev.map((x) => (x.id === n.id ? { ...x, title: e.target.value } : x)))}
                      onBlur={() => updateNote(n.id, { title: n.title })}
                    />
                    <select
                      value={n.color}
                      onChange={(e) => {
                        const color = e.target.value;
                        setNotes((prev) => prev.map((x) => (x.id === n.id ? { ...x, color } : x)));
                        updateNote(n.id, { color });
                      }}
                    >
                      <option value="green">green</option>
                      <option value="blue">blue</option>
                      <option value="amber">amber</option>
                      <option value="red">red</option>
                    </select>
                  </div>

                  <textarea
                    className="noteBody"
                    value={n.body}
                    onChange={(e) => setNotes((prev) => prev.map((x) => (x.id === n.id ? { ...x, body: e.target.value } : x)))}
                    onBlur={() => updateNote(n.id, { body: n.body })}
                  />

                  <div className="noteFooter">
                    <label className="tag" style={{ cursor: "pointer" }}>
                      Attach files
                      <input type="file" multiple style={{ display: "none" }} onChange={(e) => uploadFiles(n.id, e.target.files)} />
                    </label>

                    {(attachments[n.id] || []).slice(0, 3).map((a) => (
                      <button key={a.id + a.path} onClick={() => openAttachment(a.path)}>
                        {a.file_name.length > 14 ? a.file_name.slice(0, 14) + "…" : a.file_name}
                      </button>
                    ))}

                    <button onClick={() => deleteNote(n.id)}>Delete</button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {tab === "tasks" && (
          <div className="board" style={{ padding: 12, overflow: "auto" }}>
            <div style={{ display:"flex", gap:10, flexWrap:"wrap", alignItems:"center" }}>
              <input
                value={newTaskTitle}
                onChange={(e)=>setNewTaskTitle(e.target.value)}
                placeholder="New task (build/code/media/general)…"
                style={{ minWidth: 320, flex: 1 }}
              />
              <button onClick={createTask}>Add</button>
              <span className="badge">Tip: Use Blocked for “waiting on part / waiting on code review”.</span>
            </div>

            <div className="grid2" style={{ marginTop: 12 }}>
              {(["backlog","doing","blocked","done"] as const).map((col) => (
                <div className="col" key={col}>
                  <div className="colTitle">{col.toUpperCase()}</div>
                  {tasks.filter(t => t.status === col).map((t) => (
                    <div className="cardItem" key={t.id}>
                      <div style={{ display:"flex", justifyContent:"space-between", gap:10 }}>
                        <div>{t.title}</div>
                        <span className="badge">{t.tag}</span>
                      </div>
                      <div style={{ marginTop: 8, display:"flex", gap:8, flexWrap:"wrap" }}>
                        {col !== "backlog" && <button onClick={() => setTaskStatus(t.id, "backlog")}>Backlog</button>}
                        {col !== "doing" && <button onClick={() => setTaskStatus(t.id, "doing")}>Doing</button>}
                        {col !== "blocked" && <button onClick={() => setTaskStatus(t.id, "blocked")}>Blocked</button>}
                        {col !== "done" && <button onClick={() => setTaskStatus(t.id, "done")}>Done</button>}
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "draw" && <DrawPanel teamKey={teamKey} />}

        {tab === "wrap" && (
          <div className="board" style={{ padding: 12, overflow:"auto" }}>
            <div className="badge">Monthly Wrap (portfolio-friendly)</div>
            <div style={{ marginTop: 12, display:"grid", gap:10, maxWidth: 620 }}>
              <div className="cardItem">Month: <b>{wrap.month}</b></div>
              <div className="cardItem">Notes created: <b>{wrap.notes}</b></div>
              <div className="cardItem">Tasks created: <b>{wrap.tasks}</b> | Done: <b>{wrap.done}</b> | Blocked: <b>{wrap.blocked}</b></div>
              <div className="cardItem">Attachments uploaded (all time, currently loaded): <b>{wrap.uploaded}</b></div>
              <div className="small">
                Next upgrade: store a real “wrap report” row each month with highlights + top photos + outreach metrics.
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
