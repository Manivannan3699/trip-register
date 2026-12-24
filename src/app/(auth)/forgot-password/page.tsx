import { ForgotForm } from "@/components/auth-forms";
export const metadata = { title: "Reset password" };
export default async function Page({ searchParams }: { searchParams: Promise<{ expired?: string }> }) { return <ForgotForm expired={!!(await searchParams).expired} />; }
