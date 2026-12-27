import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  FileText,
  FolderOpen,
  Menu,
  Search,
  X,
} from 'lucide-react';
import { MarkdownView, slugifyHeading } from './components/MarkdownView.tsx';
import type { DocDetail, DocSummary, HeadingItem } from './types.ts';

function extractHeadings(content: string): HeadingItem[] {
  const headings: HeadingItem[] = [];
  let inCodeFence = false;

  for (const rawLine of content.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith('```')) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence) continue;

    const match = trimmed.match(/^(#{2,3})\s+(.+?)\s*$/);
    if (match) {
      const level = match[1].length as 2 | 3;
      const text = match[2].replace(/[`*_~]/g, '').trim();
      headings.push({ id: slugifyHeading(text), text, level });
    }
  }

  return headings;
}

function getInitialDocFromUrl(): string | null {
  const params = new URLSearchParams(window.location.search);
  return params.get('doc');
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export default function App() {
  const [docs, setDocs] = useState<DocSummary[]>([]);
  const [selectedPath, setSelectedPath] = useState<string>('');
  const [activeDoc, setActiveDoc] = useState<DocDetail | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const availablePaths = useMemo(
    () => new Set(docs.map((doc) => doc.path)),
    [docs]
  );

  const selectDoc = useCallback((docPath: string) => {
    setSelectedPath(docPath);
    setMobileNavOpen(false);
    const url = new URL(window.location.href);
    url.searchParams.set('doc', docPath);
    window.history.replaceState({}, '', url.toString());
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadList() {
      try {
        setLoadingList(true);
        const res = await fetch('/api/docs');
        if (!res.ok) {
          throw new Error('Could not load repository documents');
        }
        const data = (await res.json()) as { docs: DocSummary[] };
        if (cancelled) return;
        setDocs(data.docs);

        const requested = getInitialDocFromUrl();
        const fallback =
          data.docs.find((d) => d.path === 'README.md')?.path ??
          data.docs[0]?.path ??
          '';
        const initial =
          requested && data.docs.some((d) => d.path === requested)
            ? requested
            : fallback;
        setSelectedPath(initial);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : 'Unable to load documents'
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingList(false);
        }
      }
    }
    loadList();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedPath) return;
    let cancelled = false;
    async function loadDetail() {
      try {
        setLoadingDoc(true);
        setError(null);
        const res = await fetch(
          `/api/doc?path=${encodeURIComponent(selectedPath)}`
        );
        if (!res.ok) {
          throw new Error(`Could not read ${selectedPath}`);
        }
        const data = (await res.json()) as DocDetail;
        if (!cancelled) {
          setActiveDoc(data);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : 'Unable to load document'
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingDoc(false);
        }
      }
    }
    loadDetail();
    return () => {
      cancelled = true;
    };
  }, [selectedPath]);

  const filteredDocs = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return docs;
    return docs.filter(
      (doc) =>
        doc.title.toLowerCase().includes(query) ||
        doc.path.toLowerCase().includes(query) ||
        doc.excerpt.toLowerCase().includes(query)
    );
  }, [docs, searchQuery]);

  const groupedDocs = useMemo(() => {
    const groups = new Map<string, DocSummary[]>();
    for (const doc of filteredDocs) {
      const existing = groups.get(doc.folder);
      if (existing) {
        existing.push(doc);
      } else {
        groups.set(doc.folder, [doc]);
      }
    }
    return Array.from(groups.entries());
  }, [filteredDocs]);

  const headings = useMemo(
    () => (activeDoc ? extractHeadings(activeDoc.content) : []),
    [activeDoc]
  );

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white">
            <BookOpen className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold text-slate-900">
              Ultron Research
            </h1>
            <p className="truncate text-xs text-slate-500">
              Android Automation Notes
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="border-b border-slate-200 px-4 py-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter documents..."
            className="w-full rounded-md border border-slate-200 bg-white py-1.5 pr-3 pl-9 text-sm text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none"
          />
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Documents">
        {loadingList ? (
          <p className="px-3 text-sm text-slate-500">Loading documents...</p>
        ) : groupedDocs.length === 0 ? (
          <p className="px-3 text-sm text-slate-500">No matching documents.</p>
        ) : (
          <div className="space-y-6">
            {groupedDocs.map(([folder, items]) => (
              <div key={folder}>
                <div className="mb-1.5 flex items-center gap-1.5 px-2.5 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                  {folder !== 'Overview' && (
                    <FolderOpen className="h-3.5 w-3.5 text-slate-400" />
                  )}
                  <span className="truncate">{folder}</span>
                </div>
                <ul className="space-y-0.5">
                  {items.map((doc) => {
                    const isActive = doc.path === selectedPath;
                    return (
                      <li key={doc.path}>
                        <button
                          type="button"
                          onClick={() => selectDoc(doc.path)}
                          className={`flex w-full cursor-pointer items-start gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors ${
                            isActive
                              ? 'bg-indigo-50 font-medium text-indigo-800'
                              : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                          }`}
                        >
                          <FileText
                            className={`mt-0.5 h-4 w-4 shrink-0 ${
                              isActive ? 'text-indigo-600' : 'text-slate-400'
                            }`}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="truncate leading-snug">
                              {doc.title}
                            </div>
                            <div className="mt-0.5 truncate font-mono text-[11px] text-slate-400">
                              {doc.path}
                            </div>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </nav>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Mobile header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
        <button
          type="button"
          onClick={() => setMobileNavOpen(true)}
          className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <Menu className="h-4 w-4" />
          <span>Docs</span>
        </button>
        <span className="truncate pl-3 text-sm font-medium text-slate-600">
          {activeDoc?.path ?? 'Ultron Research'}
        </span>
      </header>

      {/* Mobile drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-50 h-full w-80 max-w-[85vw] border-r border-slate-200 bg-white shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex min-h-screen">
        {/* Desktop sidebar */}
        <aside className="sticky top-0 hidden h-screen w-72 shrink-0 border-r border-slate-200 bg-white lg:block xl:w-80">
          {sidebarContent}
        </aside>

        {/* Main reading area */}
        <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-10 lg:px-12">
          <div className="mx-auto flex max-w-5xl items-start gap-10">
            <div className="min-w-0 flex-1">
              {error ? (
                <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
                  {error}
                </div>
              ) : loadingDoc && !activeDoc ? (
                <div className="rounded-xl border border-slate-200 bg-white p-10 text-sm text-slate-500">
                  Loading document...
                </div>
              ) : activeDoc ? (
                <div className="rounded-xl border border-slate-200 bg-white px-6 py-7 shadow-xs sm:px-10 sm:py-9">
                  <div className="mb-6 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4 text-xs text-slate-500">
                    <span className="font-mono text-slate-600">
                      {activeDoc.path}
                    </span>
                    <span>{formatFileSize(activeDoc.sizeBytes)}</span>
                  </div>

                  <div className={loadingDoc ? 'opacity-60 transition-opacity' : ''}>
                    <MarkdownView
                      content={activeDoc.content}
                      currentPath={activeDoc.path}
                      availablePaths={availablePaths}
                      onNavigateDoc={selectDoc}
                    />
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 bg-white p-10 text-sm text-slate-500">
                  Select a document from the sidebar.
                </div>
              )}
            </div>

            {/* On-this-page outline */}
            {headings.length > 0 && (
              <aside className="sticky top-10 hidden w-56 shrink-0 xl:block">
                <div className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                  On this page
                </div>
                <ul className="mt-3 space-y-1.5 border-l border-slate-200 pl-3.5 text-xs">
                  {headings.map((heading) => (
                    <li
                      key={`${heading.level}-${heading.id}`}
                      className={heading.level === 3 ? 'pl-3' : ''}
                    >
                      <a
                        href={`#${heading.id}`}
                        className="block leading-5 text-slate-600 transition-colors hover:text-indigo-700"
                      >
                        {heading.text}
                      </a>
                    </li>
                  ))}
                </ul>
              </aside>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
