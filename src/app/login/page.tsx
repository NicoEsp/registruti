import { isLifetimeCheckoutNext } from "@/lib/postLogin";
import LoginForm from "./LoginForm";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const params = await searchParams;
  const next = Array.isArray(params.next) ? params.next[0] : params.next;
  return <LoginForm initialBuyingLifetime={isLifetimeCheckoutNext(next)} />;
}
