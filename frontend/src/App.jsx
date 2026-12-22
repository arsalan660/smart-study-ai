import { useEffect, useState } from "react";
import {
  LogOut,
  FileText,
  Upload,
  Loader2,
  BookOpen,
  ChevronRight,
} from "lucide-react";
import AuthPage from "./components/AuthPage";
import StudyWorkspace from "./components/StudyWorkspace";
import { authAPI, documentsAPI } from "./api/client";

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
      setSelectedDoc(res.data);
    } catch (err) {
      setUploadError(
        err.response?.data?.detail ||
          "Upload failed. Ensure your file(s) have selectable text."
      );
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
      <div className="min-h-screen bg-slate-950 text-slate-300 flex items-center justify-center">
        Loading Smart Study AI...
      </div>
    );
  }

  if (!user) {
    return <AuthPage onLoginSuccess={loadUserAndDocs} />;
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 px-6 py-4 flex items-center justify-between bg-slate-900/60 sticky top-0 backdrop-blur">
        <button
          onClick={() => setSelectedDoc(null)}
          className="flex items-center gap-2.5 text-lg font-bold text-indigo-400 cursor-pointer"
        >
          <BookOpen className="w-5 h-5" />
          Smart Study AI
        </button>
        <div className="flex items-center gap-4">
          <span className="text-sm text-slate-400 hidden sm:inline">
            {user.email}
          </span>
          <button
            onClick={handleLogout}
            className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 cursor-pointer"
          >
            <LogOut className="w-4 h-4" /> Logout
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-6">
        {selectedDoc ? (
          <StudyWorkspace
            doc={selectedDoc}
            onBack={() => setSelectedDoc(null)}
          />
        ) : (
          <div className="space-y-8">
            {/* Upload Lecture Files Card */}
            <section className="p-6 rounded-2xl bg-slate-900 border border-slate-800">
              <h2 className="text-lg font-semibold mb-1 flex items-center gap-2">
                <Upload className="w-5 h-5 text-indigo-400" />
                Upload Lecture Files
              </h2>
              <p className="text-xs text-slate-400 mb-4">
                Upload one or multiple PDF, PPTX, TXT, or MD files to generate a combined study guide and quiz.
              </p>

              {uploadError && (
                <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
                  {uploadError}
                </div>
              )}

              <form onSubmit={handleUpload} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 items-end">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Lecture Title
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Chapter 3 Notes or Lecture 5"
                      className="w-full px-3.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Language
                    </label>
                    <select
                      value={language}
                      onChange={(e) => setLanguage(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm focus:outline-none focus:border-indigo-500"
                    >
                      <option value="english">Simple English</option>
                      <option value="roman_urdu">Roman Urdu</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Files (.pdf, .pptx, .txt, .md)
                    </label>
                    <input
                      type="file"
                      multiple
                      accept=".pdf,.pptx,.txt,.md"
                      required
                      onChange={(e) =>
                        setFiles(Array.from(e.target.files || []))
                      }
                      className="w-full text-sm text-slate-300 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-slate-800 file:text-slate-200 hover:file:bg-slate-700 cursor-pointer"
                    />
                    {files.length > 1 && (
                      <p className="text-xs text-indigo-400 mt-1">
                        {files.length} files selected
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3 items-end">
                  <label className="text-sm">
                    Subject
                    <input
                      name="subject"
                      list="subjects"
                      maxLength={100}
                      placeholder="General"
                      className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
                    />
                    <datalist id="subjects">
                      {subjects.map((s) => (
                        <option key={s} value={s} />
                      ))}
                    </datalist>
                  </label>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Focus Topics / Page or Slide Range (Optional)
                    </label>
                    <input
                      type="text"
                      value={focusScope}
                      onChange={(e) => setFocusScope(e.target.value)}
                      placeholder="e.g. Pages 1-15, or specific topics only"
                      className="w-full px-3.5 py-2 rounded-lg bg-slate-950 border border-slate-700 text-sm focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={uploading}
                    className="py-2.5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 font-medium text-sm flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    {uploading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" /> Processing AI...
                      </>
                    ) : (
                      <>
                        <Upload className="w-4 h-4" /> Upload & Generate
                      </>
                    )}
                  </button>
                </div>
              </form>
            </section>

            {/* Saved Lectures Grid */}
            <section>
              <h2 className="text-xl font-semibold mb-4">
                Your Lectures ({visibleDocs.length})
              </h2>
              <select
                aria-label="Filter by subject"
                value={folder}
                onChange={(e) => setFolder(e.target.value)}
                className="mb-4 max-w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm"
              >
                <option value="">All subjects</option>
                {subjects.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>

              {visibleDocs.length === 0 ? (
                <div className="p-8 rounded-2xl bg-slate-900/50 border border-dashed border-slate-800 text-center text-slate-400 text-sm">
                  No lectures uploaded yet. Upload your first file above!
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {visibleDocs.map((doc) => (
                    <button
                      key={doc.id}
                      onClick={() => setSelectedDoc(doc)}
                      className="text-left p-5 rounded-2xl bg-slate-900 border border-slate-800 hover:border-indigo-500/60 transition group cursor-pointer flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="flex items-center gap-2 font-semibold text-indigo-300 group-hover:text-indigo-200">
                            <FileText className="w-4 h-4 shrink-0" />
                            {doc.title}
                          </span>
                          <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-indigo-400 shrink-0" />
                        </div>
                        <p className="text-sm text-slate-400 line-clamp-3">
                          {doc.study_guide?.summary_markdown}
                        </p>
                      </div>

                      <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-500">
                        <span>{getConceptCount(doc)} Key Concepts</span>
                        <span className="text-indigo-400 font-medium">
                          Open Study Guide & Quiz →
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}