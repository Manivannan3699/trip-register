import { Empty, LinkButton } from "@/components/ui";
export default function NotFound() { return <main><Empty title="Page not found"><p>The link may be old, or the trip may have been deleted.</p><LinkButton href="/dashboard" className="mt-4">Go to the dashboard</LinkButton></Empty></main>; }
