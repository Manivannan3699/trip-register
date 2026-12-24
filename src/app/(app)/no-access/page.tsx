import { Empty, LinkButton } from "@/components/ui";
export default function Page() { return <Empty title="Your role does not include this page"><p>Ask an admin if you need it.</p><LinkButton href="/dashboard" className="mt-4">Go to the dashboard</LinkButton></Empty>; }
