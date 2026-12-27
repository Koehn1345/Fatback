import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { isSignedIn } from "@/lib/auth";

export default async function LoginPage() {
  if (await isSignedIn()) redirect("/");
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 p-6">
      <h1 className="text-3xl font-bold">Fattrack</h1>
      <LoginForm />
    </main>
  );
}
