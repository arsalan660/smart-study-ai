import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  FileText,
  FolderOpen,
  Loader2,
  LogOut,
  Plus,
  Upload,
  X,
} from "lucide-react";
import AuthPage from "./components/AuthPage";
import StudyWorkspace from "./components/StudyWorkspace";
import { authAPI, documentsAPI } from "./api/client";

const focusRing =
  "focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E3B341] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0A0A0B]";

const primaryButton = `inline-flex items-center justify-center gap-2 rounded-lg bg-[#E3B341] px-4 py-2.5 text-sm font-semibold text-[#0A0A0B] transition-colors hover:bg-[#EDC462] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer ${focusRing}`;

const secondaryButton = `inline-flex items-center justify-center gap-2 rounded-lg border border-[#2A2A2E] bg-[#141416] px-4 py-2.5 text-sm font-medium text-neutral-200 transition-colors hover:border-[#3F3F46] hover:bg-[#1C1C1F] cursor-pointer ${focusRing}`;

const fieldClass =
  "w-full rounded-lg border border-[#2A2A2E] bg-[#0A0A0B] px-3.5 py-2.5 text-base sm:text-sm text-neutral-100 placeholder:text-neutral-500 transition-colors hover:border-[#3F3F46] focus:border-[#E3B341] focus:outline-none focus:ring-1 focus:ring-[#E3B341]";

const labelClass = "mb-1.5 block text-sm font-medium text-neutral-300";

const getUploadErrorMessage = (err) => {
  const detail = err.response?.data?.detail;

  if (typeof detail === "string" && detail.trim()) return detail;

  // FastAPI validation errors (422) return detail as an array of objects.
  if (Array.isArray(detail)) {
    const messages = detail
      .map((item) => (typeof item === "string" ? item : item?.msg))
      .filter(Boolean);
    if (messages.length > 0) return messages.join(". ");
  }

  if (typeof detail?.message === "string") return detail.message;

  const status = err.response?.status;

  if (
    err.code === "ECONNABORTED" ||
    err.code === "ETIMEDOUT" ||
    status === 408 ||
    status === 504
  ) {
    return "The request timed out. The server may still be processing your lecture, so refresh the page to check before trying again.";
  }

  if (status === 413) {
    return "These files are too large for the server to accept. Try fewer or smaller files.";
  }

  if (status) {
    return `Upload failed: the server returned error ${status}. Please try again.`;
  }

  if (err.request || err.code === "ERR_NETWORK") {
    return "Could not reach the server. Check your connection and try again.";
  }

  return err.message || "Upload failed for an unknown reason. Please try again.";
};

const getSummaryPreview = (markdown) =>
  (markdown || "")
    .replace(/^\s*#{1,6}\s+.*$/gm, "")
    .replace(/^\s*(>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\*\*|__|`/g, "")
    .replace(/\s+/g, " ")
    .trim();

function SubjectChip({ label, count, active, onClick }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors cursor-pointer ${focusRing} ${
        active
          ? "border-[#E3B341]/60 bg-[#E3B341]/10 text-[#E3B341]"
          : "border-[#2A2A2E] bg-[#141416] text-neutral-300 hover:border-[#3F3F46] hover:text-neutral-100"
      }`}
    >
      <span className="max-w-[14rem] truncate">{label}</span>
      <span className={`tabular-nums ${active ? "" : "text-neutral-400"}`}>
        ({count})
      </span>
    </button>
  );
}

function LectureCard({ doc, conceptCount, onOpen }) {
  const preview = getSummaryPreview(doc.study_guide?.summary_markdown);

  return (
    <li className="group relative flex min-w-0 flex-col rounded-xl border border-[#232326] bg-[#141416] p-5 transition duration-200 hover:-translate-y-0.5 hover:border-[#E3B341]/50 motion-reduce:transform-none motion-reduce:transition-none">
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0 truncate rounded-full border border-[#2F2F34] bg-[#1C1C1F] px-2.5 py-1 text-xs font-medium text-neutral-300">
          {doc.subject || "General"}
        </span>
        <span className="shrink-0 rounded-md bg-[#1C1C1F] px-2 py-1 text-xs font-medium tabular-nums text-neutral-400">
          {conceptCount} {conceptCount === 1 ? "key concept" : "key concepts"}
        </span>
      </div>

      <h3 className="mt-4 text-base font-semibold leading-snug tracking-tight text-neutral-50">
        {/* The ::after overlay makes the whole card clickable. */}
        <button
          type="button"
          onClick={onOpen}
          className="line-clamp-2 break-words text-left cursor-pointer focus:outline-none after:absolute after:inset-0 after:rounded-xl after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-[#E3B341]"
        >
          {doc.title}
        </button>
      </h3>

      <p className="mb-5 mt-2 line-clamp-2 break-words text-sm leading-relaxed text-neutral-400">
        {preview || "No summary available for this lecture."}
      </p>

      <div className="mt-auto flex items-center justify-between border-t border-[#232326] pt-4 text-sm font-medium text-neutral-300 transition-colors group-hover:text-[#E3B341]">
        <span>Open study guide and quiz</span>
        <ArrowRight
          aria-hidden="true"
          className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none"
        />
      </div>
    </li>
  );
}

function EmptyState({ folder, onUpload, onShowAll }) {
  const Icon = folder ? FolderOpen : FileText;

  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed border-[#2F2F34] px-6 py-16 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#2A2A2E] bg-[#141416]">
        <Icon aria-hidden="true" className="h-5 w-5 text-neutral-300" />
      </div>
      <h2 className="mt-5 max-w-full break-words text-lg font-semibold tracking-tight text-neutral-50">
        {folder ? `No lectures in ${folder}` : "Add your first lecture"}
      </h2>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-neutral-400">
        {folder
          ? "Upload a lecture under this subject, or go back to your full library."
          : "Upload your slides or notes to get a study guide and a quiz made from them."}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <button type="button" onClick={onUpload} className={primaryButton}>
          <Plus aria-hidden="true" className="h-4 w-4" /> New Lecture
        </button>
        {folder && (
          <button type="button" onClick={onShowAll} className={secondaryButton}>
            Show all lectures
          </button>
        )}
      </div>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [docs, setDocs] = useState([]);
  const [folder, setFolder] = useState("");
  const subjects = [...new Set(docs.map((d) => d.subject || "General"))].sort();
  const visibleDocs = folder
    ? docs.filter((d) => (d.subject || "General") === folder)
    : docs;
  const [selectedDoc, setSelectedDoc] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  // Upload states
  const [title, setTitle] = useState("");
  const [files, setFiles] = useState([]);
  const [language, setLanguage] = useState("english");
  const [focusScope, setFocusScope] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");

  const uploadDialogRef = useRef(null);
  const titleInputRef = useRef(null);

  const openUpload = () => {
    const dialog = uploadDialogRef.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
    titleInputRef.current?.focus();
  };

  const closeUpload = () => uploadDialogRef.current?.close();

  const loadUserAndDocs = async () => {
    try {
      const meRes = await authAPI.me();
      setUser(meRes.data);
      const docsRes = await documentsAPI.list();
      setDocs(docsRes.data);
    } catch {
      localStorage.removeItem("token");
      setUser(null);
    } finally {
      setCheckingAuth(false);
    }
  };

  useEffect(() => {
    if (localStorage.getItem("token")) {
      loadUserAndDocs();
    } else {
      setCheckingAuth(false);
    }
  }, []);

  const handleUpload = async (e) => {
    e.preventDefault();
    if (files.length === 0 || !title.trim()) return;

    setUploadError("");
    setUploading(true);

    try {
      const res = await documentsAPI.upload(
        title.trim(),
        files,
        language,
        focusScope.trim(),
        e.currentTarget.elements.subject.value
      );
      setDocs((prev) => [res.data, ...prev.filter((d) => d.id !== res.data.id)]);
      setFolder("");
      setTitle("");
      setFiles([]);
      setLanguage("english");
      setFocusScope("");
      e.target.reset();
      closeUpload();
      setSelectedDoc(res.data);
    } catch (err) {
      setUploadError(getUploadErrorMessage(err));
      // Reopen in case the dialog was dismissed while the upload was running.
      openUpload();
      uploadDialogRef.current?.scrollTo({ top: 0 });
    } finally {
      setUploading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    setUser(null);
    setDocs([]);
    setFolder("");
    setSelectedDoc(null);
  };

  const getConceptCount = (doc) => {
    const kc = doc.study_guide?.key_concepts;
    if (Array.isArray(kc)) return kc.length;
    if (Array.isArray(kc?.concepts)) return kc.concepts.length;
    return 0;
  };

  if (checkingAuth) {
    return (
      <div
        role="status"
        className="flex min-h-screen items-center justify-center gap-3 bg-[#0A0A0B] text-sm text-neutral-300"
      >
        <Loader2
          aria-hidden="true"
          className="h-4 w-4 animate-spin text-[#E3B341]"
        />
        Loading Smart Study AI...
      </div>
    );
  }

  if (!user) {
    return <AuthPage onLoginSuccess={loadUserAndDocs} />;
  }

  return (
    <div className="min-h-screen bg-[#0A0A0B] text-neutral-100 antialiased">
      <header className="sticky top-0 z-20 border-b border-[#232326] bg-[#0A0A0B]">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => setSelectedDoc(null)}
            className={`flex items-center gap-2.5 rounded-md text-base font-semibold tracking-tight text-neutral-50 cursor-pointer ${focusRing}`}
          >
            <BookOpen aria-hidden="true" className="h-5 w-5 text-[#E3B341]" />
            Smart Study AI
          </button>
          <div className="flex min-w-0 items-center gap-4">
            <span className="hidden truncate text-sm text-neutral-400 sm:inline">
              {user.email}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-neutral-300 transition-colors hover:bg-[#1C1C1F] hover:text-neutral-50 cursor-pointer ${focusRing}`}
            >
              <LogOut aria-hidden="true" className="h-4 w-4" /> Logout
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        {selectedDoc ? (
          <StudyWorkspace
            doc={selectedDoc}
            onBack={() => setSelectedDoc(null)}
          />
        ) : (
          <>
            <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h1 className="text-2xl font-semibold tracking-tight text-neutral-50 sm:text-3xl">
                  Lecture Library
                </h1>
                <p className="mt-1.5 text-sm text-neutral-400">
                  Pick a lecture to review its study guide or take the quiz.
                </p>
              </div>
              <button
                type="button"
                onClick={openUpload}
                className={`${primaryButton} w-full shrink-0 sm:w-auto`}
              >
                {uploading ? (
                  <>
                    <Loader2
                      aria-hidden="true"
                      className="h-4 w-4 animate-spin"
                    />
                    Processing...
                  </>
                ) : (
                  <>
                    <Plus aria-hidden="true" className="h-4 w-4" /> New Lecture
                  </>
                )}
              </button>
            </div>

            {docs.length > 0 && (
              <div
                role="group"
                aria-label="Filter by subject"
                className="-mx-4 mt-7 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:px-0"
              >
                <SubjectChip
                  label="All"
                  count={docs.length}
                  active={folder === ""}
                  onClick={() => setFolder("")}
                />
                {subjects.map((s) => (
                  <SubjectChip
                    key={s}
                    label={s}
                    count={
                      docs.filter((d) => (d.subject || "General") === s).length
                    }
                    active={folder === s}
                    onClick={() => setFolder(s)}
                  />
                ))}
              </div>
            )}

            <section aria-label="Lectures" className="mt-6">
              {visibleDocs.length === 0 ? (
                <EmptyState
                  folder={folder}
                  onUpload={openUpload}
                  onShowAll={() => setFolder("")}
                />
              ) : (
                <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {visibleDocs.map((doc) => (
                    <LectureCard
                      key={doc.id}
                      doc={doc}
                      conceptCount={getConceptCount(doc)}
                      onOpen={() => setSelectedDoc(doc)}
                    />
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </main>

      {/* Stays mounted so closing it never discards the form or a running upload. */}
      <dialog
        ref={uploadDialogRef}
        aria-labelledby="upload-heading"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) closeUpload();
        }}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-xl border border-[#2A2A2E] bg-[#141416] p-0 text-neutral-100 backdrop:bg-black/70"
      >
        <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2
                id="upload-heading"
                className="text-lg font-semibold tracking-tight text-neutral-50"
              >
                New lecture
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-neutral-400">
                Multiple files are combined into one study guide and quiz.
              </p>
            </div>
            <button
              type="button"
              onClick={closeUpload}
              aria-label="Close"
              className={`-mr-2 -mt-1 shrink-0 rounded-lg p-2 text-neutral-400 transition-colors hover:bg-[#232326] hover:text-neutral-100 cursor-pointer ${focusRing}`}
            >
              <X aria-hidden="true" className="h-5 w-5" />
            </button>
          </div>

          {uploadError && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-3 rounded-lg border border-red-500/30 bg-red-500/10 p-3.5 text-sm leading-relaxed text-red-300"
            >
              <AlertCircle
                aria-hidden="true"
                className="mt-0.5 h-4 w-4 shrink-0"
              />
              <p className="min-w-0 break-words">{uploadError}</p>
            </div>
          )}

          <form onSubmit={handleUpload} className="mt-6 grid gap-5 sm:grid-cols-2">
            <div className="min-w-0 sm:col-span-2">
              <label htmlFor="lecture-title" className={labelClass}>
                Lecture title
              </label>
              <input
                ref={titleInputRef}
                id="lecture-title"
                type="text"
                required
                minLength={2}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Normalization and keys"
                className={fieldClass}
              />
            </div>

            <div className="min-w-0 sm:col-span-2">
              <label htmlFor="lecture-files" className={labelClass}>
                Files
              </label>
              <input
                id="lecture-files"
                type="file"
                multiple
                accept=".pdf,.docx,.pptx,.txt,.md"
                required
                aria-describedby="lecture-files-hint"
                onChange={(e) => setFiles(Array.from(e.target.files || []))}
                className={`w-full rounded-lg border border-dashed border-[#3F3F46] bg-[#0A0A0B] p-3 text-sm text-neutral-300 transition-colors hover:border-neutral-500 file:mr-3 file:rounded-md file:border-0 file:bg-[#232326] file:px-3 file:py-2 file:text-sm file:font-medium file:text-neutral-100 hover:file:bg-[#2F2F34] cursor-pointer ${focusRing}`}
              />
              <p
                id="lecture-files-hint"
                className="mt-1.5 text-xs text-neutral-400"
              >
                PDF, DOCX, PPTX, TXT or MD
              </p>
              {files.length > 1 && (
                <div className="mt-3">
                  <p className="text-xs font-medium text-[#E3B341]">
                    {files.length} files selected
                  </p>
                  <ul className="mt-1.5 max-h-24 overflow-y-auto text-xs leading-relaxed text-neutral-300">
                    {files.map((file, index) => (
                      <li key={`${file.name}-${index}`} className="truncate">
                        {file.name}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="min-w-0">
              <label htmlFor="lecture-subject" className={labelClass}>
                Subject
              </label>
              <input
                id="lecture-subject"
                name="subject"
                list="subjects"
                maxLength={100}
                placeholder="General"
                className={fieldClass}
              />
              <datalist id="subjects">
                {subjects.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>

            <div className="min-w-0">
              <label htmlFor="lecture-language" className={labelClass}>
                Language
              </label>
              <select
                id="lecture-language"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className={fieldClass}
              >
                <option value="english">Simple English</option>
                <option value="roman_urdu">Roman Urdu</option>
              </select>
            </div>

            <div className="min-w-0 sm:col-span-2">
              <label htmlFor="lecture-focus" className={labelClass}>
                Focus topics or page range{" "}
                <span className="font-normal text-neutral-400">(optional)</span>
              </label>
              <input
                id="lecture-focus"
                type="text"
                value={focusScope}
                onChange={(e) => setFocusScope(e.target.value)}
                placeholder="e.g. Pages 1-15, or specific topics only"
                className={fieldClass}
              />
            </div>

            <div className="flex flex-col-reverse gap-3 border-t border-[#232326] pt-5 sm:col-span-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={closeUpload}
                className={secondaryButton}
              >
                {uploading ? "Hide" : "Cancel"}
              </button>
              <button type="submit" disabled={uploading} className={primaryButton}>
                {uploading ? (
                  <>
                    <Loader2
                      aria-hidden="true"
                      className="h-4 w-4 animate-spin"
                    />
                    Processing...
                  </>
                ) : (
                  <>
                    <Upload aria-hidden="true" className="h-4 w-4" /> Upload and
                    generate
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </dialog>
    </div>
  );
}