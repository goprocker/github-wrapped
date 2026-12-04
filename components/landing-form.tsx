import { redirect } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { isValidUsername, normalizeUsername } from "@/lib/username";

async function lookup(formData: FormData) {
  "use server";
  const name = normalizeUsername(String(formData.get("username") ?? ""));
  const range = formData.get("range") === "30d" ? "30d" : "year";
  if (!isValidUsername(name)) redirect("/?error=username");
  redirect(`/u/${name.toLowerCase()}${range === "30d" ? "?range=30d" : ""}`);
}

export function LandingForm({ invalid = false }: { invalid?: boolean }) {
  return (
    <form action={lookup} className="mx-auto flex w-full max-w-xl flex-col gap-4">
      <label className="sr-only" htmlFor="username">
        GitHub username
      </label>
      <Input
        id="username"
        name="username"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        placeholder="github username"
        aria-invalid={invalid || undefined}
        className="h-14 rounded-full border-white/15 bg-white/8 px-5 text-base text-white placeholder:text-white/40 md:text-base"
      />
      <fieldset className="flex rounded-full bg-white/8 p-1 text-sm">
        <legend className="sr-only">Time range</legend>
        <label className="flex-1">
          <input className="peer sr-only" type="radio" name="range" value="year" defaultChecked />
          <span className="flex h-10 items-center justify-center rounded-full text-white/70 peer-checked:bg-[#d6ff3f] peer-checked:text-[#10140a]">
            This year
          </span>
        </label>
        <label className="flex-1">
          <input className="peer sr-only" type="radio" name="range" value="30d" />
          <span className="flex h-10 items-center justify-center rounded-full text-white/70 peer-checked:bg-[#d6ff3f] peer-checked:text-[#10140a]">
            Last 30 days
          </span>
        </label>
      </fieldset>
      <Button
        type="submit"
        className="h-14 rounded-full bg-[#d6ff3f] px-6 text-base text-[#10140a] hover:bg-[#e7ff86]"
      >
        Get my Wrapped
      </Button>
      {invalid ? (
        <p className="text-center text-sm text-[#ffb4a8]" role="alert">
          Use a GitHub username, like torvalds.
        </p>
      ) : null}
    </form>
  );
}
