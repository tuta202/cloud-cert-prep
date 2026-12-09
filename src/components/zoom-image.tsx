"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { Dialog } from "@/components/ui/dialog";
import { IconClose } from "@/components/ui/icons";

/** Tapping opens a large view: screenshots are unreadable at phone width. */
export function ZoomImage({ src, alt }: { src: string; alt: string }) {
  const [open, setOpen] = useState(false);
  // Small screenshots would not look any bigger at their own size, so the viewer may scale them up to 3x.
  const [natural, setNatural] = useState<number | null>(null);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={alt ? `Enlarge image: ${alt}` : "Enlarge image"}
        className="block max-w-full cursor-zoom-in rounded-lg"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- Markdown images have no known width and height, which next/image needs */}
        <img
          src={src}
          alt={alt}
          loading="lazy"
          className="h-auto max-w-full rounded-lg border border-border"
        />
      </button>
      {/* Rendered in <body>: Markdown puts images inside <p>, which cannot contain a dialog. */}
      {open &&
        createPortal(
          <Dialog
            open={open}
            onClose={() => setOpen(false)}
            label={alt || "Image"}
            variant="wide"
          >
            <div className="relative bg-surface p-2 sm:p-3">
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close image"
                className="absolute right-3 top-3 z-10 flex size-9 items-center justify-center rounded-full bg-surface text-fg shadow ring-1 ring-border"
              >
                <IconClose className="size-5" />
              </button>
              {/* eslint-disable-next-line @next/next/no-img-element -- Markdown images have no known width and height, which next/image needs */}
              <img
                src={src}
                alt={alt}
                onLoad={(e) => setNatural(e.currentTarget.naturalWidth)}
                style={{ maxWidth: natural ? natural * 3 : undefined }}
                className="mx-auto h-auto max-h-[85dvh] w-full object-contain"
              />
            </div>
          </Dialog>,
          document.body,
        )}
    </>
  );
}
