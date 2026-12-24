import { RegisterForm } from "@/components/auth-forms";
import { rpc } from "@/lib/server";
export const metadata = { title: "Register" };
export default async function Page() { return <RegisterForm mode={(await rpc<{ registration_mode: string }>("public_settings")).registration_mode} />; }
