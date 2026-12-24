"use client";
import { ExternalLink } from "lucide-react";
import { page } from "@/components/page";
import { PageHead } from "@/components/ui";
const url = process.env.NEXT_PUBLIC_INVOICE_URL ?? "";
/** The separate invoice tool, shown inside the portal (address in site.config.json). It is not sandboxed: its PDF maker cannot work in a sandboxed frame. */
export default page("Invoice", "trips.export", async () => <>
  <PageHead title="Invoice"><a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center gap-2 rounded-lg border bg-card px-3.5 text-sm font-medium hover:bg-hover"><ExternalLink className="size-4" aria-hidden />Open in a new tab</a></PageHead>
  <iframe src={url} title="Invoice tool" className="h-[calc(100dvh-10rem)] min-h-[480px] w-full rounded-xl border bg-white" />
</>);
