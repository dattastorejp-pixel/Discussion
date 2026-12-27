import { useMemo } from 'react';
import type { ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ExternalLink } from 'lucide-react';

interface MarkdownViewProps {
  content: string;
  currentPath: string;
  availablePaths: Set<string>;
  onNavigateDoc: (docPath: string) => void;
}

export function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .replace(/[`*_~()[\]{}.,:;!?/\\'"&]+/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

function getNodeText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(getNodeText).join('');
  }
  if (node && typeof node === 'object' && 'props' in node) {
    const props = (node as { props?: { children?: ReactNode } }).props;
    return getNodeText(props?.children);
  }
  return '';
}

function resolveRelativeDocPath(currentPath: string, href: string): string | null {
  const withoutHash = href.split('#')[0].split('?')[0];
  if (!withoutHash || !withoutHash.toLowerCase().endsWith('.md')) {
    return null;
  }

  const parts = currentPath.split('/');
  parts.pop();

  for (const segment of withoutHash.split('/')) {
    if (!segment || segment === '.') continue;
    if (segment === '..') {
      if (parts.length === 0) return null;
      parts.pop();
    } else {
      parts.push(segment);
    }
  }

  return parts.join('/');
}

function isSafeExternalUrl(href: string): boolean {
  try {
    const parsed = new URL(href);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function MarkdownView({
  content,
  currentPath,
  availablePaths,
  onNavigateDoc,
}: MarkdownViewProps) {
  const remarkPlugins = useMemo(() => [remarkGfm], []);

  return (
    <article className="text-[15px] leading-7 text-slate-700">
      <ReactMarkdown
        remarkPlugins={remarkPlugins}
        components={{
          h1: ({ children }) => (
            <h1 className="mb-5 border-b border-slate-200 pb-4 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {children}
            </h1>
          ),
          h2: ({ children }) => {
            const id = slugifyHeading(getNodeText(children));
            return (
              <h2
                id={id}
                className="mt-10 mb-3 scroll-mt-20 border-b border-slate-100 pb-2 text-xl font-semibold tracking-tight text-slate-900"
              >
                {children}
              </h2>
            );
          },
          h3: ({ children }) => {
            const id = slugifyHeading(getNodeText(children));
            return (
              <h3
                id={id}
                className="mt-7 mb-2 scroll-mt-20 text-base font-semibold tracking-tight text-slate-900"
              >
                {children}
              </h3>
            );
          },
          p: ({ children }) => <p className="my-3.5">{children}</p>,
          strong: ({ children }) => (
            <strong className="font-semibold text-slate-900">{children}</strong>
          ),
          ul: ({ children }) => (
            <ul className="my-3.5 ml-5 list-disc space-y-1.5 marker:text-slate-400">
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="my-3.5 ml-5 list-decimal space-y-1.5 marker:font-medium marker:text-slate-500">
              {children}
            </ol>
          ),
          li: ({ children }) => <li className="pl-1">{children}</li>,
          blockquote: ({ children }) => (
            <blockquote className="my-5 border-l-4 border-indigo-400 bg-indigo-50/60 px-4 py-2 text-slate-700">
              {children}
            </blockquote>
          ),
          hr: () => <hr className="my-8 border-slate-200" />,
          table: ({ children }) => (
            <div className="my-6 overflow-x-auto rounded-lg border border-slate-200">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-slate-50 text-xs font-semibold tracking-wide text-slate-600 uppercase">
              {children}
            </thead>
          ),
          tbody: ({ children }) => (
            <tbody className="divide-y divide-slate-100 bg-white">{children}</tbody>
          ),
          tr: ({ children }) => <tr className="hover:bg-slate-50/70">{children}</tr>,
          th: ({ children }) => (
            <th className="px-4 py-3 font-semibold text-slate-800">{children}</th>
          ),
          td: ({ children }) => (
            <td className="px-4 py-3 align-top leading-6 text-slate-700">{children}</td>
          ),
          code: ({ className, children }) => {
            const isBlock = Boolean(className?.includes('language-'));
            if (isBlock) {
              return (
                <code className="block text-[13px] leading-6 text-slate-100">
                  {children}
                </code>
              );
            }
            return (
              <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[13px] font-medium text-slate-800">
                {children}
              </code>
            );
          },
          pre: ({ children }) => (
            <pre className="my-5 overflow-x-auto rounded-lg bg-slate-900 p-4 text-slate-100">
              {children}
            </pre>
          ),
          input: ({ type, checked }) => {
            if (type === 'checkbox') {
              return (
                <input
                  type="checkbox"
                  checked={Boolean(checked)}
                  readOnly
                  className="mr-2 h-4 w-4 rounded border-slate-300 align-middle accent-indigo-600"
                />
              );
            }
            return null;
          },
          a: ({ href = '', children }) => {
            if (href.startsWith('#')) {
              return (
                <a
                  href={href}
                  className="font-medium text-indigo-700 underline decoration-indigo-200 underline-offset-2 transition-colors hover:text-indigo-900 hover:decoration-indigo-500"
                >
                  {children}
                </a>
              );
            }

            const resolvedDoc = resolveRelativeDocPath(currentPath, href);
            if (resolvedDoc && availablePaths.has(resolvedDoc)) {
              return (
                <button
                  type="button"
                  onClick={() => onNavigateDoc(resolvedDoc)}
                  className="cursor-pointer font-medium text-indigo-700 underline decoration-indigo-200 underline-offset-2 transition-colors hover:text-indigo-900 hover:decoration-indigo-500"
                >
                  {children}
                </button>
              );
            }

            if (isSafeExternalUrl(href)) {
              return (
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-indigo-700 underline decoration-indigo-200 underline-offset-2 transition-colors hover:text-indigo-900 hover:decoration-indigo-500"
                >
                  <span>{children}</span>
                  <ExternalLink className="inline h-3.5 w-3.5 shrink-0 opacity-70" />
                </a>
              );
            }

            return <span className="text-slate-600">{children}</span>;
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </article>
  );
}
