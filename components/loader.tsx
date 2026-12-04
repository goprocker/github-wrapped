export function Loader({ label = "Counting green squares" }: { label?: string }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-[#07080a] px-6 text-center text-[#f4efe6]">
      <div className="grid grid-cols-5 gap-1.5" aria-hidden="true">
        {Array.from({ length: 15 }, (_, index) => (
          <span
            key={index}
            className="size-3 rounded-[3px]"
            style={{
              background: index % 4 === 0 ? "#d6ff3f" : "rgba(214,255,63,0.18)",
              animation: "rise 1s ease-in-out infinite",
              animationDelay: `${(index % 5) * 0.08}s`,
            }}
          />
        ))}
      </div>
      <p className="text-lg">{label}</p>
      <p className="max-w-xs text-sm text-white/50">
        Asking GitHub for the public year. This usually takes a few seconds.
      </p>
    </div>
  );
}
