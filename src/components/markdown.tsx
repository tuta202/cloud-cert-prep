import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/cn";
import { ZoomImage } from "@/components/zoom-image";

/** `zoom={false}` for places inside a button (an option), where a second button is not allowed. */
export function Markdown({ children, className = "", zoom = true }: { children: string; className?: string; zoom?: boolean }) {
  return (
    <div
      className={cn(
        "prose max-w-none break-words prose-p:my-2 prose-pre:overflow-x-auto prose-pre:rounded-lg prose-pre:border prose-pre:border-border",
        "prose-code:rounded prose-code:bg-surface-2 prose-code:px-1 prose-code:py-0.5 prose-code:font-medium prose-code:before:content-none prose-code:after:content-none",
        "prose-a:font-medium prose-a:underline-offset-2",
        className,
      )}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: (props) => <a {...props} target="_blank" rel="noopener noreferrer" />,
          img: ({ src, alt }) =>
            typeof src !== "string" ? null : zoom ? (
              <ZoomImage src={src} alt={alt ?? ""} />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element -- Markdown images have no known width and height, which next/image needs
              <img src={src} alt={alt ?? ""} loading="lazy" className="h-auto max-w-full rounded-lg border border-border" />
            ),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
