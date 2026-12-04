export function Footer({ light = false }: { light?: boolean }) {
  return (
    <footer
      className={`text-center text-sm ${light ? "text-[#1c140c]/70" : "text-white/55"}`}
    >
      Built by{" "}
      <a
        href="https://loopfound.in"
        className="underline decoration-current/40 underline-offset-4 hover:decoration-current"
      >
        Loop Found
      </a>
    </footer>
  );
}
