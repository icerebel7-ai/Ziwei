import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

export default function InterpretationMarkdown({ content }: { content: string }) {
  return (
    <article className="max-w-none font-display text-base text-gray-200">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => <h1 className="mb-5 mt-2 text-2xl font-bold leading-tight text-[#F5ECC8]">{children}</h1>,
          h2: ({ children }) => <h2 className="mb-4 mt-8 border-b border-[#D4AF37]/20 pb-2 text-xl font-bold leading-snug text-[#F5ECC8] first:mt-0">{children}</h2>,
          h3: ({ children }) => <h3 className="mb-3 mt-7 text-lg font-semibold leading-snug text-[#E8D5A0] first:mt-0">{children}</h3>,
          h4: ({ children }) => <h4 className="mb-2 mt-5 font-semibold text-[#E8D5A0]">{children}</h4>,
          p: ({ children }) => <p className="mb-4 leading-8 text-gray-200 last:mb-0">{children}</p>,
          strong: ({ children }) => <strong className="font-semibold text-[#F5ECC8]">{children}</strong>,
          em: ({ children }) => <em className="italic text-gray-300">{children}</em>,
          ul: ({ children }) => <ul className="mb-5 ml-6 list-disc space-y-2 marker:text-[#D4AF37]">{children}</ul>,
          ol: ({ children }) => <ol className="mb-5 ml-6 list-decimal space-y-3 marker:font-semibold marker:text-[#D4AF37]">{children}</ol>,
          li: ({ children }) => <li className="pl-1 leading-8 text-gray-200">{children}</li>,
          hr: () => <hr className="my-8 border-[#D4AF37]/20" />,
          blockquote: ({ children }) => <blockquote className="my-5 border-l-2 border-[#D4AF37]/50 bg-[#D4AF37]/5 py-2 pl-4 pr-3 text-gray-300">{children}</blockquote>,
          code: ({ children }) => <code className="rounded bg-black/25 px-1.5 py-0.5 font-mono text-sm text-[#F5ECC8]">{children}</code>,
        }}
      >
        {content}
      </ReactMarkdown>
    </article>
  )
}
