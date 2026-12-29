export default function Loading() {
  return (
    <div className="min-h-screen bg-light-surface flex flex-col lg:flex-row animate-pulse">
      <aside className="hidden lg:flex lg:w-64 lg:flex-col border-r border-light-outline-variant bg-light-surface-container-low p-gutter-md gap-gutter-md shrink-0">
        <div className="h-14 rounded-md bg-light-surface-container" />
        <div className="flex flex-col gap-2">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="h-9 rounded-md bg-light-surface-container" />
          ))}
        </div>
      </aside>
      <main className="flex-1 p-gutter-lg flex flex-col gap-gutter-lg">
        <div className="h-12 w-64 rounded-md bg-light-surface-container" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="h-24 rounded-md bg-light-surface-container" />
          ))}
        </div>
        <div className="h-72 rounded-md bg-light-surface-container" />
      </main>
    </div>
  );
}
