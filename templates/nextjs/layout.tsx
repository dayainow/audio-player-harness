export default function HarnessLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="h-dvh w-full min-w-0 overflow-hidden bg-[#07070b] text-zinc-100">
      {children}
    </div>
  );
}
